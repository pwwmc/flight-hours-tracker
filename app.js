/* Flight Hours Tracker - screens, storage, import/export. */
(function () {
  'use strict';
  var R = window.FHRules;
  var APP_VERSION = '1.8';
  var HOUR = 3600000, DAY = 24 * HOUR;
  var view = document.getElementById('view');
  var state = null;
  var ui = { tab: 'status', logFilter: '', logEdit: null, logDraft: null, availDate: null, availHours: 12, importPreview: null, exportText: '', rep: { type: 'summary', asOf: null, from: null, to: null, crew: '' } };

  /* ---------- helpers ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function S() { return state.settings; }
  function off() { return Number(S().gmtOffsetHours) || 0; }
  function todayZ() { return R.localDateOf(Date.now(), 0); }
  function crewById(id) { for (var i = 0; i < state.crew.length; i++) if (state.crew[i].id === id) return state.crew[i]; return null; }
  function crewName(id) { var c = crewById(id); return c ? c.name : '(removed)'; }
  function activeCrew() { return state.crew.filter(function (c) { return c.active; }); }
  function isoToMs(iso) { var p = iso.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function julOfIso(iso) { return R.formatZulu(isoToMs(iso)).slice(0, 3); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function prettyIso(iso) { var d = new Date(isoToMs(iso)); return WD[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function fmtOff(o) { var a = Math.abs(o), h = Math.floor(a), m = Math.round((a - h) * 60); return 'UTC' + (o < 0 ? '-' : '+') + h + (m ? ':' + String(m).padStart(2, '0') : ''); }
  function offLabel() { return fmtOff(off()); }
  // Per-leg station offsets (display only). Missing values fall back to the Settings offset.
  function legOff(leg, k) { var v = leg && leg[k + 'Off']; return (v === undefined || v === null || v === '') ? off() : Number(v); }
  function locTxt(ms, o) { return R.formatLocal(ms, o) + ' ' + fmtOff(o); }
  var OFFSETS = (function () { var a = []; for (var x = -12; x <= 14; x += 0.5) a.push(x); return a.concat([5.75, 8.75, 12.75]).sort(function (p, q) { return p - q; }); })();
  function lastArrOff(legs) { var o = off(); (legs || []).forEach(function (l) { if (l.arr != null) o = legOff(l, 'arr'); }); return o; }
  function fmtBoth(ms, o) { if (o == null) o = off(); return '<span class="num">' + esc(R.formatZulu(ms)) + '</span> <small>' + esc(locTxt(ms, o)) + '</small>'; }
  function toast(msg) {
    document.querySelectorAll('.toast').forEach(function (x) { x.remove(); });
    var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600);
  }
  function fmtDur(ms) { var m = Math.max(0, Math.round(ms / 60000)); return Math.floor(m / 60) + 'h ' + (m % 60 < 10 ? '0' : '') + (m % 60) + 'm'; }

  /* ---------- storage (IndexedDB, with localStorage fallback) ---------- */
  var DBN = 'fht', STORE = 'kv', KEY = 'state';
  function idb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('no idb'));
      var r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function load() {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var q = db.transaction(STORE).objectStore(STORE).get(KEY);
        q.onsuccess = function () { res(q.result || null); };
        q.onerror = function () { res(null); };
      });
    }).catch(function () {
      try { return JSON.parse(localStorage.getItem('fht-state') || 'null'); } catch (e) { return null; }
    });
  }
  var saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      var data = JSON.parse(JSON.stringify(state));
      idb().then(function (db) { db.transaction(STORE, 'readwrite').objectStore(STORE).put(data, KEY); })
        .catch(function () { try { localStorage.setItem('fht-state', JSON.stringify(data)); } catch (e) { /* memory only */ } });
    }, 150);
  }
  function flushSave() {
    if (!saveTimer || !state) return;
    clearTimeout(saveTimer); saveTimer = null;
    var data = JSON.parse(JSON.stringify(state));
    idb().then(function (db) { db.transaction(STORE, 'readwrite').objectStore(STORE).put(data, KEY); })
      .catch(function () { try { localStorage.setItem('fht-state', JSON.stringify(data)); } catch (e) { /* memory only */ } });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushSave(); });
  window.addEventListener('pagehide', flushSave);
  function blank() {
    return { v: 1, settings: JSON.parse(JSON.stringify(R.DEFAULT_SETTINGS)), crew: [], log: [], baselines: [],
             mission: { legs: [{ dep: null, arr: null }], crew: [] }, missions: [], lastExport: null, sample: false, started: false };
  }
  function normalize(s) {
    var b = blank();
    if (!s || typeof s !== 'object') return b;
    var out = Object.assign(b, s);
    out.settings = Object.assign(JSON.parse(JSON.stringify(R.DEFAULT_SETTINGS)), s.settings || {});
    ['crew', 'log', 'baselines', 'missions'].forEach(function (k) { if (!Array.isArray(out[k])) out[k] = []; });
    if (!out.mission || !Array.isArray(out.mission.legs) || !out.mission.legs.length) out.mission = b.mission;
    if (!Array.isArray(out.mission.crew)) out.mission.crew = [];
    if (!Array.isArray(out.settings.limits) || !out.settings.limits.length) out.settings.limits = JSON.parse(JSON.stringify(R.DEFAULT_SETTINGS.limits));
    var isDate = function (d) { return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d); };
    out.crew = out.crew.filter(function (c) { return c && c.id && typeof c.name === 'string'; });
    out.log = out.log.filter(function (e) { return e && isDate(e.date) && isFinite(Number(e.hours)) && Array.isArray(e.crew); });
    out.baselines = out.baselines.filter(function (x) { return x && x.crewId && isDate(x.asOf) && x.totals && typeof x.totals === 'object'; });
    out.missions = out.missions.filter(function (x) { return x && isFinite(Number(x.takeoff)) && Array.isArray(x.legs) && Array.isArray(x.crew); });
    return out;
  }

  /* ---------- sample data (mirrors the workbook, shifted to end yesterday) ---------- */
  function sampleState() {
    var s = blank(); s.sample = true; s.started = true; s.settings.gmtOffsetHours = 1;
    ['Wright', 'Wallace', 'Seo', 'Flores', 'Lim'].forEach(function (n) { s.crew.push({ id: uid(), name: n, active: true }); });
    var ids = s.crew.map(function (c) { return c.id; });
    var hrs = [0, 0, 0, 5, 7.3, 8.3, 0, 13.9, 10.1, 0, 4.9, 5.1, 10.4];
    var end = R.addDays(todayZ(), -1);
    hrs.forEach(function (h, i) { if (h > 0) s.log.push({ id: uid(), date: R.addDays(end, i - hrs.length + 1), hours: h, crew: ids.slice(), note: '', source: 'sample' }); });
    var start = R.addDays(end, -12);
    [[0, 54.8, 160.3], [0, 0, 4.6], [0, 37.8, 64], [0, 35.1, 81.4], [0, 5.9, 5.9]].forEach(function (t, i) {
      s.baselines.push({ id: uid(), crewId: ids[i], asOf: start, totals: { 7: t[0], 30: t[1], 90: t[2] } });
    });
    var yday = isoToMs(end), lastLog = s.log[s.log.length - 1];
    var pl = [{ dep: yday + 8 * HOUR, arr: yday + 13.5 * HOUR }, { dep: yday + 15 * HOUR, arr: yday + 19 * HOUR + 54 * 60000 }];
    var pm = R.computeMission({ legs: pl }, s.settings);
    lastLog.source = 'mission'; lastLog.note = 'Mission ' + R.formatZulu(pl[0].dep);
    s.missions.push({ id: uid(), logId: lastLog.id, postedAt: Date.now(), takeoff: pl[0].dep, show: pm.show, legs: pl, crew: ids.slice(), totalFlightHours: pm.totalFlightHours, lastArrival: pm.lastArrival, restEnd: pm.restEnd });
    var tko = isoToMs(R.addDays(todayZ(), 1)) + 13 * HOUR;
    s.mission = { crew: ids.slice(0, 3), legs: [{ dep: tko, arr: tko + 4.5 * HOUR }, { dep: tko + 6.25 * HOUR, arr: tko + 11.67 * HOUR }] };
    s.mission.legs[1].arr = tko + 11 * HOUR + 40 * 60000;
    return s;
  }

  /* ---------- Julian date/time field ---------- */
  // Renders year + day-of-year (+ HHMM Z) inputs with a live readout.
  var julSetters = {};
  function jul(key, ms, withTime, onSet, offFn) {
    julSetters[key] = { set: onSet, time: withTime, last: ms == null ? null : ms, offFn: offFn };
    var nowYear = new Date().getUTCFullYear();
    var p = ms != null ? R.utcParts(ms) : null;
    var yr = p ? p.year : nowYear;
    var years = [nowYear - 1, nowYear, nowYear + 1];
    if (years.indexOf(yr) < 0) years.push(yr);
    var opts = years.map(function (y) { return '<option' + (y === yr ? ' selected' : '') + '>' + y + '</option>'; }).join('');
    var doy = p ? String(p.doy).padStart(3, '0') : '';
    var hm = p ? String(p.hh).padStart(2, '0') + String(p.mm).padStart(2, '0') : '';
    return '<div class="jul" data-jul="' + key + '">' +
      '<select class="yr" aria-label="Year" id="' + key + '-y">' + opts + '</select>' +
      '<input class="doy" id="' + key + '-d" inputmode="numeric" maxlength="3" placeholder="DDD" aria-label="Day of year" value="' + doy + '">' +
      (withTime ? '<input class="hm" id="' + key + '-t" inputmode="numeric" maxlength="4" placeholder="HHMM" aria-label="Zulu time" value="' + hm + '"><span class="z">Z</span>' : '') +
      '<button type="button" class="ghost" data-jul-now="' + key + '">Now</button>' +
      '<div class="read" id="' + key + '-r">' + julReadout(ms, withTime, offFn) + '</div></div>';
  }
  function julReadout(ms, withTime, offFn) {
    if (ms == null) return withTime ? 'Enter day of year and time' : 'Enter day of year';
    var d = new Date(ms), o = offFn ? offFn() : off();
    var z = WD[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
    var ahead = Math.round((ms - Date.now()) / DAY);
    if (ahead > 60) z += ' (' + ahead + ' days ahead: check the year)';
    else if (ahead < -300) z += ' (' + (-ahead) + ' days ago: check the year)';
    return withTime ? esc(z + ' · ' + R.formatZulu(ms) + ' = ' + R.formatLocal(ms, o) + ' (' + fmtOff(o) + ')') : esc(z);
  }
  function readJul(box) {
    var key = box.getAttribute('data-jul'), cfg = julSetters[key];
    var fire = function (v) { if (cfg.hasOwnProperty('last') && cfg.last === v) return; cfg.last = v; cfg.set(v); };
    var y = Number(box.querySelector('.yr').value);
    var d = box.querySelector('.doy').value.trim();
    var t = cfg.time ? box.querySelector('.hm').value.trim() : '0000';
    var out = box.querySelector('.read');
    if (!d && (!cfg.time || !t)) { out.className = 'read'; out.textContent = cfg.time ? 'Enter day of year and time' : 'Enter day of year'; fire(null); return; }
    try {
      if (!/^\d{1,3}$/.test(d)) throw new Error('Day of year is 1 to ' + R.daysInYear(y));
      if (cfg.time && !/^\d{4}$/.test(t)) throw new Error('Time is 4 digits, e.g. 1300');
      var ms = R.julianToUtc(y, Number(d), t);
      out.className = 'read'; out.innerHTML = julReadout(ms, cfg.time, cfg.offFn);
      fire(ms);
    } catch (e) { out.className = 'read err'; out.textContent = e.message; fire(null); }
  }
  document.addEventListener('input', function (e) { var b = e.target.closest && e.target.closest('.jul'); if (b) readJul(b); });
  document.addEventListener('change', function (e) { var b = e.target.closest && e.target.closest('.jul'); if (b) readJul(b); });

  /* ---------- two-tap confirm ---------- */
  function armed(btn) {
    if (btn.dataset.armed) return true;
    btn.dataset.armed = '1'; btn.dataset.label = btn.textContent; btn.textContent = btn.dataset.dup ? 'Tap again to keep both' : 'Tap again to confirm';
    setTimeout(function () { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = btn.dataset.label; } }, 4000);
    return false;
  }

  /* ---------- backup ---------- */
  var BACKUP_DAYS = 7;
  function backupDue() { return state.log.length > 0 && (!state.lastExport || Date.now() - state.lastExport > BACKUP_DAYS * DAY); }
  function backupAgeTxt() {
    if (!state.lastExport) return 'No backup yet.';
    var d = Math.floor((Date.now() - state.lastExport) / DAY);
    return 'Last backup ' + (d === 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago') + '.';
  }
  function backupButtons() {
    return '<div class="row" style="margin-top:10px"><button data-act="backupsave">Back up now</button><button class="ghost" data-act="backupshare">Share backup</button></div>';
  }
  function backupFile() {
    var stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, function (c) { return c === 'T' ? '-' : c === ':' ? '' : '-'; });
    return { name: 'flight-hours-backup-' + stamp + 'Z.json', text: JSON.stringify(state, null, 1) };
  }
  function backupSave() {
    var f = backupFile(); state.lastExport = Date.now(); save();
    download(f.name, f.text, 'application/json'); toast('Backup saved to Downloads'); render();
  }
  function backupShare() {
    var f = backupFile(), file;
    // Android Chrome only shares certain file types, so the shared copy is plain text (.txt); import reads it the same way.
    try { file = new File([f.text], f.name.replace(/\.json$/, '.txt'), { type: 'text/plain' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Flight hours backup' }).then(function () {
        state.lastExport = Date.now(); save(); toast('Backup shared'); render();
      }).catch(function (err) { if (!err || err.name !== 'AbortError') { toast('Sharing failed; saved to Downloads instead'); backupSave(); } });
    } else { toast('Sharing not available here; saved to Downloads'); backupSave(); }
  }

  /* ---------- Status ---------- */
  function gauge(w) {
    var pct = Math.min(100, w.total / w.max * 100), warnPct = Math.max(0, Math.min(100, w.warnAt / w.max * 100));
    var col = w.level === 'over' ? 'var(--red)' : w.level === 'warn' ? 'var(--amber)' : 'var(--green)';
    return '<div class="gauge"><span>' + w.days + '-day</span>' +
      '<div class="bar" role="img" aria-label="' + w.total + ' of ' + w.max + ' hours"><i style="width:' + pct + '%;background:' + col + '"></i><u style="left:' + warnPct + '%"></u></div>' +
      '<span class="num"><b>' + w.total.toFixed(1) + '</b> <small>/ ' + w.max + ' · ' + (w.remaining >= 0 ? w.remaining.toFixed(1) + ' left' : (-w.remaining).toFixed(1) + ' over') + '</small></span></div>';
  }
  var LEVEL = { ok: 'Clear', warn: 'Caution', over: 'Over max' };
  function renderStatus() {
    // Anyone with crew or log data is past setup, however they got there.
    if (!state.started && (state.crew.length || state.log.length)) { state.started = true; save(); }
    if (!state.started) return renderWelcome();
    var h = '';
    if (state.sample) h += '<div class="banner">Sample data from the workbook is loaded. Erase it in Settings before real use.</div>';
    if (backupDue()) h += '<div class="banner">' + esc(backupAgeTxt()) + ' Your data lives only on this phone. Back up weekly, and share a copy off the phone.' + backupButtons() + '</div>';
    else h += '<div class="panel backup-line"><span><b>Backup:</b> ' + esc(backupAgeTxt()) + (state.lastExport ? ' Next reminder in ' + Math.max(1, Math.ceil((state.lastExport + BACKUP_DAYS * DAY - Date.now()) / DAY)) + ' days.' : '') + '</span>' + backupButtons() + '</div>';
    var m = R.computeMission(state.mission, S());
    if (m.restEnd && m.lastArrival <= Date.now() && m.restEnd > Date.now()) {
      h += '<div class="banner red"><b>Crew rest</b> ends ' + fmtBoth(m.restEnd, lastArrOff(state.mission.legs)) + ' · ' + fmtDur(m.restEnd - Date.now()) + ' remaining · ' + esc(state.mission.crew.map(crewName).join(', ') || 'no crew assigned') + '</div>';
    }
    h += '<h2>Crew status</h2><p class="sub">Rolling totals as of ' + esc(julOfIso(todayZ())) + 'Z (' + esc(prettyIso(todayZ())) + '). Limits: ' + esc(S().limitsSource || 'not set') + '; caution ' + S().warningBufferHours + ' h before max.</p>';
    var future = state.log.filter(function (e) { return e.date > todayZ(); });
    if (future.length) {
      var fh = future.reduce(function (t, e) { return t + Number(e.hours); }, 0);
      h += '<div class="banner">' + future.length + ' log entr' + (future.length === 1 ? 'y' : 'ies') + ' (' + fh.toFixed(1) + ' h) dated after today ' + (future.length === 1 ? 'is' : 'are') + ' not in these totals yet. ' + (future.length === 1 ? 'It counts' : 'They count') + ' from ' + (future.length === 1 ? 'its' : 'their') + ' own Zulu day. Use Reports or Availability to see their effect.</div>';
    }
    var crew = activeCrew();
    if (!crew.length) return h + '<div class="panel empty"><p>No active crew. Add crew in Settings.</p><button data-go="settings">Go to Settings</button></div>';
    var cards = crew.map(function (c) {
      var st = R.crewStatus(state.log, state.baselines, c.id, todayZ(), S());
      return { c: c, st: st, rank: { over: 0, warn: 1, ok: 2 }[st.level] };
    }).sort(function (a, b) { return a.rank - b.rank || a.c.name.localeCompare(b.c.name); });
    h += '<div class="grid two">' + cards.map(function (x) {
      return '<section class="panel"><div class="crew-head"><h3>' + esc(x.c.name) + '</h3><span class="badge ' + x.st.level + '">' + LEVEL[x.st.level] + '</span></div>' +
        x.st.windows.map(gauge).join('') + '</section>';
    }).join('') + '</div>';
    if (state.baselines.length) h += '<p class="sub">Includes imported history totals. Totals count in full until their as-of date leaves each window, so they can overstate hours. Daily history is more accurate.</p>';
    return h;
  }
  function renderWelcome() {
    return '<h2>Set up</h2><p class="sub">Data stays on this device. Nothing is sent anywhere.</p>' +
      '<div class="panel"><h3>New here?</h3><p>Read the short guide first.</p><button class="ghost" data-go="guide">Open the Guide</button></div>' +
      '<div class="panel"><h3>Start empty</h3><p>Add crew nicknames, set your GMT offset and limits, then log hours or import history.</p><button data-act="start">Start and open Settings</button></div>' +
      '<div class="panel"><h3>Try with sample data</h3><p>Loads the five crew and hours from the draft workbook so you can explore. Erase it before real use.</p><button class="ghost" data-act="sample">Load sample data</button></div>' +
      '<div class="panel"><h3>Restore a backup</h3><p>Import a JSON backup exported from this app.</p><button class="ghost" data-go="settings">Go to Import</button></div>';
  }

  /* ---------- Mission planner ---------- */
  function renderMission() {
    var ms = state.mission, max = S().maxLegs;
    var h = '<h2>Mission planner</h2><p class="sub">Enter Zulu times by day of year. Set each station\'s offset so local times are right; calculations always use Zulu.</p>';
    h += '<div class="panel"><h3>Crew on this mission</h3><div class="chips">' + (activeCrew().map(function (c) {
      return '<label><input type="checkbox" data-mcrew="' + esc(c.id) + '"' + (ms.crew.indexOf(c.id) >= 0 ? ' checked' : '') + '>' + esc(c.name) + '</label>';
    }).join('') || '<span class="muted">Add crew in Settings.</span>') + '</div></div>';
    h += '<div class="panel"><h3>Legs</h3>';
    ms.legs.forEach(function (leg, i) {
      h += '<div class="leg"><h4>Leg ' + (i + 1) + (i === 0 ? ' (takeoff)' : '') + ' · ' + esc(fmtOff(legOff(leg, 'dep'))) + ' to ' + esc(fmtOff(legOff(leg, 'arr'))) + '</h4>' +
        '<div class="row lbl"><label for="dep' + i + '-d">Departure</label>' + offSel(i, 'dep', leg) + '</div>' + jul('dep' + i, leg.dep, true, setLeg(i, 'dep'), function () { return legOff(state.mission.legs[i], 'dep'); }) +
        '<div class="row lbl"><label for="arr' + i + '-d">Arrival</label>' + offSel(i, 'arr', leg) + '</div>' + jul('arr' + i, leg.arr, true, setLeg(i, 'arr'), function () { return legOff(state.mission.legs[i], 'arr'); }) + '</div>';
    });
    h += '<div class="row">' + (ms.legs.length < max ? '<button class="ghost" data-act="addleg">Add leg</button>' : '') +
      (ms.legs.length > 1 ? '<button class="ghost" data-act="rmleg">Remove last leg</button>' : '') +
      '<button class="danger" data-act="clearmission">Clear mission</button></div></div>';
    h += '<div id="mission-out">' + missionOut() + '</div>';
    return h;
  }
  function offSel(i, k, leg) {
    var cur = legOff(leg, k);
    return '<select class="offsel" data-legoff="' + i + '|' + k + '" aria-label="Leg ' + (i + 1) + ' ' + (k === 'dep' ? 'departure' : 'arrival') + ' station offset">' +
      OFFSETS.map(function (o) { return '<option value="' + o + '"' + (o === cur ? ' selected' : '') + '>' + fmtOff(o) + '</option>'; }).join('') + '</select>';
  }
  function setLeg(i, k) { return function (v) { if (state.mission.legs[i][k] === v) return; state.mission.legs[i][k] = v; state.mission.posted = false; save(); var o = document.getElementById('mission-out'); if (o) o.innerHTML = missionOut(); }; }
  function missionOut() {
    var ms = state.mission, m = R.computeMission(ms, S());
    if (m.errors.length && m.alert == null) return '<div class="panel muted">Enter a takeoff time to see the timeline.</div>';
    var o0 = legOff(ms.legs[0], 'dep');
    var rows = [['Alert', m.alert, '', o0], ['Show', m.show, 'Duty starts', o0], ['Stations', m.stations, '', o0], ['Takeoff', ms.legs[0].dep, 'Leg 1', o0]];
    m.legs.forEach(function (l, i) {
      if (i > 0 && l.dep != null) rows.push(['Departure ' + (i + 1), l.dep, l.groundHoursBefore != null ? l.groundHoursBefore.toFixed(1) + ' h on the ground' : '', legOff(ms.legs[i], 'dep')]);
      if (l.arr != null) rows.push(['Arrival ' + (i + 1), l.arr, l.flightHours != null ? l.flightHours.toFixed(1) + ' h flight' : '', legOff(ms.legs[i], 'arr')]);
    });
    var h = '<div class="panel"><h3>Timeline</h3><ul class="timeline">' + rows.map(function (r) {
      return '<li><div class="t">' + esc(R.formatZulu(r[1])) + '<small>' + esc(locTxt(r[1], r[3])) + '</small></div><div class="what"><b>' + esc(r[0]) + '</b><small>' + esc(r[2]) + '</small></div></li>';
    }).join('');
    if (m.restEnd) h += '<li class="rest"><div class="t">' + esc(R.formatZulu(m.restEnd)) + '<small>' + esc(locTxt(m.restEnd, lastArrOff(ms.legs))) + '</small></div><div class="what"><b>Crew rest ends</b><small>' + S().crewRestHours + ' h after last arrival, local time at last arrival station</small></div></li>';
    h += '</ul>';
    if (m.errors.length) h += '<p class="err">' + m.errors.map(esc).join('<br>') + '</p>';
    h += '<p><b>Total flight time: ' + m.totalFlightHours.toFixed(1) + ' h</b></p></div>';
    if (m.totalFlightHours > 0 && !m.errors.length) {
      var day = R.localDateOf(ms.legs[0].dep, 0);
      h += '<div class="panel"><h3>Limit check for ' + esc(julOfIso(day)) + 'Z</h3>';
      if (!ms.crew.length) h += '<p class="muted">Select crew above to check their limits.</p>';
      else h += '<div class="scroll"><table><thead><tr><th>Crew</th><th>Result</th></tr></thead><tbody>' + ms.crew.map(function (id) {
        var pc = ms.posted ? (function () { var st = R.crewStatus(state.log, state.baselines, id, day, S()); return { level: st.level, messages: st.windows.filter(function (w) { return w.level !== 'ok'; }).map(function (w) { return (w.level === 'over' ? 'Over ' : 'Caution on ') + w.days + '-day (' + w.total + ' of ' + w.max + ' h)'; }) }; })()
          : R.planCheck(state.log, state.baselines, id, day, m.totalFlightHours, S());
        return '<tr><td>' + esc(crewName(id)) + '</td><td><span class="badge ' + pc.level + '">' + LEVEL[pc.level] + '</span> ' + esc(pc.messages.join('; ')) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      var prior = ms.postedLogId && state.log.some(function (x) { return x.id === ms.postedLogId; });
      if (ms.posted) h += '<p class="muted">Posted to the log.</p>' + (backupDue() ? '<div class="banner">' + esc(backupAgeTxt()) + ' Back up now?' + backupButtons() + '</div>' : '');
      else if (ms.crew.length) {
        var pd = findDupes(day, ms.crew, prior ? ms.postedLogId : null);
        if (pd.length) h += '<p class="warn-t" id="postwarn">' + esc(dupMsg(pd, day)) + '</p>';
        h += '<button data-act="post"' + (pd.length ? ' data-dup="1"' : '') + '>' + (prior ? 'Update log entry to ' : 'Post ') + m.totalFlightHours.toFixed(1) + ' h' + (prior ? '' : ' to log') + '</button>';
        if (prior) h += '<p class="muted" style="font-size:14px">This mission was already posted. Updating replaces that entry instead of adding a second one.</p>';
      }
      h += '</div>';
    }
    return h;
  }

  /* ---------- duplicate check ---------- */
  // Existing log hours on the same Zulu day for any of these crew (ignoring excludeId).
  function findDupes(date, crewIds, excludeId) {
    var out = [];
    state.log.forEach(function (e) {
      if (e.id === excludeId || e.date !== date) return;
      e.crew.forEach(function (id) { if (crewIds.indexOf(id) >= 0) out.push(crewName(id) + ' already has ' + Number(e.hours).toFixed(1) + ' h'); });
    });
    return out;
  }
  function dupMsg(list, date) {
    return 'Possible duplicate on ' + julOfIso(date) + 'Z: ' + list.slice(0, 4).join('; ') + (list.length > 4 ? '; and ' + (list.length - 4) + ' more' : '') + '. Check the Log. Tap again to keep both.';
  }

  /* ---------- Flight log ---------- */
  function renderLog() {
    var d = ui.logDraft || { date: todayZ(), hours: '', crew: activeCrew().map(function (c) { return c.id; }), note: '' };
    ui.logDraft = d;
    var h = '<h2>Flight log</h2><p class="sub">Flying hours by Zulu day. Use this for missed entries; missions post here automatically.</p>';
    h += '<form class="panel" id="logform"><h3>' + (ui.logEdit ? 'Edit entry' : 'Add entry') + '</h3>' +
      '<label for="logd-d">Zulu day</label>' + jul('logd', d.date ? isoToMs(d.date) : null, false, function (v) { ui.logDraft.date = v == null ? null : R.localDateOf(v, 0); }) +
      '<div class="row"><div><label for="loghrs">Hours</label><input id="loghrs" type="number" step="0.1" min="0" max="24" inputmode="decimal" value="' + esc(d.hours) + '"></div>' +
      '<div style="flex:1"><label for="lognote">Note</label><input id="lognote" maxlength="80" value="' + esc(d.note) + '" placeholder="Optional"></div></div>' +
      '<label>Crew</label><div class="chips">' + state.crew.filter(function (c) { return c.active || d.crew.indexOf(c.id) >= 0; }).map(function (c) {
        return '<label><input type="checkbox" data-lcrew="' + esc(c.id) + '"' + (d.crew.indexOf(c.id) >= 0 ? ' checked' : '') + '>' + esc(c.name) + '</label>';
      }).join('') + '</div><p class="err" id="logerr"></p><div class="row"><button type="submit">' + (ui.logEdit ? 'Save changes' : 'Add entry') + '</button>' +
      (ui.logEdit ? '<button type="button" class="ghost" data-act="logcancel">Cancel</button>' : '') + '</div></form>';
    var rows = state.log.filter(function (e) { return !ui.logFilter || e.crew.indexOf(ui.logFilter) >= 0; })
      .sort(function (a, b) { return b.date < a.date ? -1 : b.date > a.date ? 1 : 0; });
    h += '<div class="panel"><div class="row" style="justify-content:space-between"><h3>' + rows.length + ' entries</h3><div><select id="logfilter" aria-label="Filter by crew"><option value="">All crew</option>' +
      state.crew.map(function (c) { return '<option value="' + esc(c.id) + '"' + (ui.logFilter === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></div></div>';
    if (!rows.length) h += '<p class="muted">No entries yet.</p>';
    else h += '<div class="scroll"><table><thead><tr><th>Day</th><th>Date</th><th class="n">Hours</th><th>Crew</th><th></th></tr></thead><tbody>' + rows.map(function (e) {
      return '<tr><td class="num">' + esc(julOfIso(e.date)) + 'Z</td><td>' + esc(prettyIso(e.date).slice(4)) + (e.note ? '<br><small class="muted">' + esc(e.note) + '</small>' : '') + '</td><td class="n">' + Number(e.hours).toFixed(1) + '</td><td>' +
        esc(e.crew.length === state.crew.length && state.crew.length > 2 ? 'All crew' : e.crew.map(crewName).join(', ')) + '</td><td class="n"><button class="ghost" data-edit="' + esc(e.id) + '">Edit</button> <button class="danger" data-del="' + esc(e.id) + '">Delete</button></td></tr>';
    }).join('') + '</tbody></table></div>';
    return h + '</div>';
  }

  /* ---------- Availability ---------- */
  function renderAvail() {
    if (!ui.availDate) ui.availDate = todayZ();
    var h = '<h2>Availability</h2><p class="sub">Who can fly a planned sortie, and the first legal date for each crew member (searches 180 days).</p>';
    h += '<div class="panel"><label for="avd-d">Planned Zulu day</label>' + jul('avd', isoToMs(ui.availDate), false, function (v) { if (v != null) { ui.availDate = R.localDateOf(v, 0); var o = document.getElementById('avail-out'); if (o) o.innerHTML = availOut(); } }) +
      '<label for="avh">Planned flight hours</label><input id="avh" type="number" step="0.1" min="0" max="24" inputmode="decimal" value="' + esc(ui.availHours) + '"></div>';
    return h + '<div id="avail-out">' + availOut() + '</div>';
  }
  function availOut() {
    var crew = activeCrew(), hrs = Number(ui.availHours) || 0;
    if (!crew.length) return '<div class="panel muted">Add crew in Settings.</div>';
    return '<div class="panel scroll"><table><thead><tr><th>Crew</th><th>On ' + esc(julOfIso(ui.availDate)) + 'Z</th><th>First legal date</th></tr></thead><tbody>' + crew.map(function (c) {
      var pc = R.planCheck(state.log, state.baselines, c.id, ui.availDate, hrs, S());
      var first = R.firstAvailableDate(state.log, state.baselines, c.id, ui.availDate, hrs, S(), 180);
      var firstTxt = first == null ? '<span class="err">None within 180 days</span>' : first === ui.availDate ? 'Available' : esc(julOfIso(first)) + 'Z · ' + esc(prettyIso(first));
      return '<tr><td><b>' + esc(c.name) + '</b></td><td><span class="badge ' + pc.level + '">' + LEVEL[pc.level] + '</span><br><small class="muted">' + esc(pc.messages.join('; ')) + '</small></td><td>' + firstTxt + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  }

  /* ---------- Settings and data ---------- */
  function num(id, label, val, step, unit) {
    return '<div><label for="' + id + '">' + label + '</label><span><input id="' + id + '" data-set="' + id + '" type="number" step="' + step + '" inputmode="decimal" value="' + esc(val) + '"> ' + (unit || '') + '</span></div>';
  }
  function renderSettings() {
    var s = S();
    var h = '<h2>Settings</h2><p class="sub">Changes save automatically on this device.</p>';
    h += '<div class="panel"><h3>Time</h3><div class="row">' + '<div><label for="gmtOffsetHours">Default GMT offset (clock and new missions)</label><select id="gmtOffsetHours" class="offsel">' + OFFSETS.map(function (o) { return '<option value="' + o + '"' + (o === Number(s.gmtOffsetHours) ? ' selected' : '') + '>' + fmtOff(o) + '</option>'; }).join('') + '</select></div>' + '</div>' +
      '<p class="muted" style="font-size:14px">Local = Zulu + offset. Each mission leg has its own station offsets on the Mission screen. Update this default when you change time zones or for daylight saving.</p></div>';
    h += '<div class="panel"><h3>Mission timing</h3><div class="row">' + num('alertLeadMin', 'Alert before takeoff', s.alertLeadMin, '5', 'min') + num('showLeadMin', 'Show before takeoff', s.showLeadMin, '5', 'min') +
      num('stationsLeadMin', 'Stations before takeoff', s.stationsLeadMin, '5', 'min') + num('crewRestHours', 'Crew rest after last arrival', s.crewRestHours, '0.5', 'h') + num('maxLegs', 'Max legs', s.maxLegs, '1', '') + '</div></div>';
    h += '<div class="panel"><h3>Flying hour limits</h3><div class="scroll"><table><thead><tr><th>Window (days)</th><th>Max hours</th><th>Caution at</th></tr></thead><tbody>' + s.limits.map(function (l, i) {
      return '<tr><td><input type="number" min="1" step="1" data-lim="' + i + '" data-k="days" value="' + l.days + '"></td><td><input type="number" min="0" step="0.5" data-lim="' + i + '" data-k="maxHours" value="' + l.maxHours + '"></td><td class="n">' + (l.maxHours - s.warningBufferHours) + ' h</td></tr>';
    }).join('') + '</tbody></table></div><div class="row">' + num('warningBufferHours', 'Caution buffer below max', s.warningBufferHours, '0.5', 'h') +
      '<div style="flex:1"><label for="limitsSource">Source of limits</label><input id="limitsSource" data-set="limitsSource" value="' + esc(s.limitsSource) + '"></div></div></div>';
    h += '<div class="panel"><h3>Crew</h3><p class="muted" style="font-size:14px">Use nicknames only.</p><div class="scroll"><table><thead><tr><th>Nickname</th><th>Active</th><th></th></tr></thead><tbody>' + state.crew.map(function (c) {
      return '<tr><td><input data-cname="' + esc(c.id) + '" value="' + esc(c.name) + '" maxlength="24"></td><td><input type="checkbox" style="min-height:0;width:22px;height:22px" data-cact="' + esc(c.id) + '"' + (c.active ? ' checked' : '') + '></td><td class="n"><button class="danger" data-cdel="' + esc(c.id) + '">Remove</button></td></tr>';
    }).join('') + '</tbody></table></div><form class="row" id="addcrew"><div style="flex:1"><label for="newcrew">Add crew member</label><input id="newcrew" maxlength="24" placeholder="Nickname"></div><button type="submit">Add</button></form></div>';
    h += '<div class="panel"><h3>Backup and import</h3><p>' + (state.lastExport ? 'Last backup: ' + esc(new Date(state.lastExport).toISOString().slice(0, 16).replace('T', ' ')) + 'Z' : 'No backup yet.') + '</p>' +
      '<div class="row"><button data-act="backupsave">Back up now (JSON)</button><button class="ghost" data-act="backupshare">Share backup</button><button class="ghost" data-act="exportcsv">Export log (CSV for Excel)</button></div>' +
      '<p class="muted" style="font-size:14px">Back up now saves to the phone\'s Downloads folder. Share backup sends a copy to Google Drive, OneDrive or email, which survives losing the phone. You are reminded weekly.</p>' +
      '<label for="importfile">Import a backup (.json or shared .txt) or a CSV file</label><input type="file" id="importfile" accept=".json,.txt,.csv,application/json,text/plain,text/csv">' +
      '<p class="muted" style="font-size:14px">CSV log: <code>date,crew,hours,note</code> (date as YYYY-MM-DD or YYYY-DDD). CSV history totals: <code>asof,crew,7day,30day,90day</code>. New nicknames are added to the crew list.</p>' +
      (ui.importPreview ? importPreviewHtml() : '') +
      (ui.exportText ? '<details><summary>Backup text (if the download did not start, copy this into a file)</summary><textarea readonly>' + esc(ui.exportText) + '</textarea></details>' : '') + '</div>';
    h += '<div class="panel"><h3>Reset</h3><div class="row"><button class="ghost" data-act="sample">Load sample data</button><button class="danger" data-act="erase">Erase all data</button></div></div>';
    h += '<p class="muted" style="font-size:14px">App version ' + APP_VERSION + '.</p>';
    h += '<p class="muted" style="font-size:14px">Planning aid only. The official flight records and AFMAN 11-202 guidance govern.</p>';
    return h;
  }
  function importPreviewHtml() {
    var p = ui.importPreview;
    if (p.error) return '<p class="err">' + esc(p.error) + '</p>';
    if (p.kind === 'json') return '<div class="banner">Backup with ' + p.data.crew.length + ' crew and ' + p.data.log.length + ' log entries. Replacing removes everything currently on this device.<div class="row" style="margin-top:8px"><button data-act="impreplace">Replace all data</button><button class="ghost" data-act="imcancel">Cancel</button></div></div>';
    return '<div class="banner">' + esc(p.summary) + '<div class="row" style="margin-top:8px"><button data-act="imadd">Add to my data</button><button class="ghost" data-act="imcancel">Cancel</button></div></div>';
  }

  /* ---------- import / export ---------- */
  function download(name, text, type) {
    ui.exportText = text;
    try {
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    } catch (e) { /* text fallback shown */ }
  }
  function csvCell(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function exportCsv() {
    var lines = ['date,zulu_day,crew,hours,note,source'];
    state.log.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (e) {
      e.crew.forEach(function (id) { lines.push([e.date, julOfIso(e.date), crewName(id), e.hours, e.note, e.source].map(csvCell).join(',')); });
    });
    download('flight-log-' + todayZ() + '.csv', lines.join('\r\n'), 'text/csv');
  }
  function parseCsv(text) {
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return c.trim(); }); });
  }
  function validIso(iso) {
    var p = iso.split('-').map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    if (d.getUTCFullYear() !== p[0] || d.getUTCMonth() !== p[1] - 1 || d.getUTCDate() !== p[2]) throw new Error('Invalid date "' + iso + '"');
    return iso;
  }
  function parseDateCell(v) {
    v = (v || '').trim();
    v = v.trim();
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); if (m) return validIso(v);
    m = /^(\d{4})-(\d{3})$/.exec(v); if (m) return R.localDateOf(R.julianToUtc(+m[1], +m[2], '0000'), 0);
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v); if (m) return validIso(m[3] + '-' + String(m[1]).padStart(2, '0') + '-' + String(m[2]).padStart(2, '0'));
    throw new Error('Unrecognized date "' + v + '"');
  }
  function previewImport(name, text) {
    try {
      if (/\.json$/i.test(name) || /^\s*\{/.test(text)) {
        var raw = JSON.parse(text); if (!raw || !Array.isArray(raw.crew) || !Array.isArray(raw.log)) throw new Error('not a Flight Hours Tracker backup');
        var d = normalize(raw); ui.importPreview = { kind: 'json', data: d }; return;
      }
      var rows = parseCsv(text), head = rows.shift().map(function (h) { return h.trim().toLowerCase().replace(/[^a-z0-9]/g, ''); });
      var idx = function (n) { return head.indexOf(n); };
      var add = { log: [], baselines: [], newCrew: {} }, errors = [];
      var isBase = idx('7day') >= 0;
      rows.forEach(function (r, i) {
        try {
          if (isBase && !(r[idx('crew')] || '').trim()) throw new Error('crew is blank');
          if (isBase) add.baselines.push({ asOf: parseDateCell(r[idx('asof')]), crew: r[idx('crew')].trim(), totals: { 7: +r[idx('7day')] || 0, 30: +r[idx('30day')] || 0, 90: +r[idx('90day')] || 0 } });
          else {
            var hrs = Number(r[idx('hours')]); if (!(hrs >= 0 && hrs <= 24)) throw new Error('hours must be 0 to 24');
            if (!(r[idx('crew')] || '').trim()) throw new Error('crew is blank');
            add.log.push({ date: parseDateCell(r[idx('date')]), crew: r[idx('crew')].trim(), hours: hrs, note: idx('note') >= 0 ? (r[idx('note')] || '').trim() : '' });
          }
        } catch (e) { errors.push('Row ' + (i + 2) + ': ' + e.message); }
      });
      if (idx('crew') < 0 || (!isBase && (idx('date') < 0 || idx('hours') < 0))) throw new Error('Missing columns. See the formats listed above.');
      var names = state.crew.map(function (c) { return c.name.toLowerCase(); });
      (add.log.concat(add.baselines)).forEach(function (x) { if (names.indexOf(x.crew.toLowerCase()) < 0) add.newCrew[x.crew] = 1; });
      var nc = Object.keys(add.newCrew);
      ui.importPreview = { kind: 'csv', data: add, summary: (isBase ? add.baselines.length + ' history totals' : add.log.length + ' log rows') + ' ready to add' +
        (nc.length ? '; new crew: ' + nc.join(', ') : '') + (errors.length ? '. Skipped ' + errors.length + ': ' + errors.slice(0, 3).join('; ') : '') + '. Exact duplicates are skipped.' };
    } catch (e) { ui.importPreview = { error: 'Could not read file: ' + e.message }; }
  }
  function applyCsvImport(add) {
    function idFor(name) {
      var c = state.crew.filter(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })[0];
      if (!c) { c = { id: uid(), name: name, active: true }; state.crew.push(c); }
      return c.id;
    }
    var added = 0;
    add.log.forEach(function (r) {
      var id = idFor(r.crew);
      // Skip if this crew member already has an entry with the same day and hours (also covers re-importing the app's own CSV export).
      var dup = state.log.some(function (e) { return e.date === r.date && Number(e.hours) === r.hours && e.crew.indexOf(id) >= 0; });
      if (!dup) { state.log.push({ id: uid(), date: r.date, hours: r.hours, crew: [id], note: r.note, source: 'import' }); added++; }
    });
    add.baselines.forEach(function (b) {
      var cid = idFor(b.crew);
      var dup = state.baselines.some(function (x) { return x.crewId === cid && x.asOf === b.asOf && JSON.stringify(x.totals) === JSON.stringify(b.totals); });
      if (!dup) { state.baselines.push({ id: uid(), crewId: cid, asOf: b.asOf, totals: b.totals }); added++; }
    });
    state.started = true;
    return added;
  }

  /* ---------- Reports ---------- */
  var REP_TYPES = [['summary', 'Crew summary'], ['history', 'Flight history'], ['missions', 'Mission record']];
  function repDefaults() {
    var r = ui.rep;
    if (!r.asOf) r.asOf = todayZ();
    if (!r.to) r.to = todayZ();
    if (!r.from) r.from = R.addDays(r.to, -29);
  }
  function refreshRep() { var o = document.getElementById('rep-out'); if (o) o.innerHTML = repHtml(); }
  function renderReports() {
    repDefaults();
    var r = ui.rep;
    var h = '<h2 class="noprint">Reports</h2><p class="sub noprint">Crew at caution or over a limit are highlighted. Export to CSV, or print and choose Save as PDF.</p>';
    h += '<div class="panel noprint"><div class="seg" role="tablist">' + REP_TYPES.map(function (t) {
      return '<button type="button" class="' + (r.type === t[0] ? '' : 'ghost') + '" data-rep="' + t[0] + '" aria-pressed="' + (r.type === t[0]) + '">' + t[1] + '</button>';
    }).join('') + '</div>';
    if (r.type === 'summary') {
      h += '<label for="rasof-d">As of Zulu day</label>' + jul('rasof', isoToMs(r.asOf), false, function (v) { if (v != null) { ui.rep.asOf = R.localDateOf(v, 0); refreshRep(); } });
    } else {
      h += '<label for="rfrom-d">From Zulu day</label>' + jul('rfrom', isoToMs(r.from), false, function (v) { if (v != null) { ui.rep.from = R.localDateOf(v, 0); refreshRep(); } }) +
        '<label for="rto-d">To Zulu day</label>' + jul('rto', isoToMs(r.to), false, function (v) { if (v != null) { ui.rep.to = R.localDateOf(v, 0); refreshRep(); } }) +
        '<label for="repcrew">Crew</label><select id="repcrew"><option value="">All crew</option>' + state.crew.map(function (c) {
          return '<option value="' + esc(c.id) + '"' + (r.crew === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
        }).join('') + '</select>';
    }
    h += '<div class="row" style="margin-top:14px"><button data-act="repcsv">Export CSV</button><button class="ghost" data-act="repprint">Print / Save PDF</button></div></div>';
    return h + '<div id="rep-out">' + repHtml() + '</div>';
  }
  function lvlWord(l) { return l === 'over' ? 'Over max' : l === 'warn' ? 'Caution' : 'Clear'; }
  function winTxt(w) { return w.total.toFixed(1) + ' / ' + w.max; }
  function repData() {
    var r = ui.rep, s = S(), d = { attention: [], head: [], rows: [], foot: null, note: '' };
    var crewFilter = function (id) { return !r.crew || r.crew === id; };
    var dayLbl = function (iso) { return julOfIso(iso) + 'Z'; };
    if (r.type === 'summary') {
      d.title = 'Crew hours summary as of ' + dayLbl(r.asOf) + ' (' + prettyIso(r.asOf) + ')';
      d.head = ['Crew'].concat(s.limits.map(function (l) { return l.days + '-day (h)'; })).concat(['Least remaining (h)', 'Status']);
      activeCrew().map(function (c) { return { c: c, st: R.crewStatus(state.log, state.baselines, c.id, r.asOf, s) }; })
        .sort(function (a, b) { return ({ over: 0, warn: 1, ok: 2 })[a.st.level] - ({ over: 0, warn: 1, ok: 2 })[b.st.level] || a.c.name.localeCompare(b.c.name); })
        .forEach(function (x) {
          var least = Math.min.apply(null, x.st.windows.map(function (w) { return w.remaining; }));
          d.rows.push({ level: x.st.level, cells: [x.c.name].concat(x.st.windows.map(winTxt)).concat([least.toFixed(1), lvlWord(x.st.level)]) });
          x.st.windows.forEach(function (w) {
            if (w.level !== 'ok') d.attention.push({ level: w.level, text: x.c.name + ': ' + w.days + '-day ' + w.total.toFixed(1) + ' of ' + w.max + ' h (' + (w.level === 'over' ? (-w.remaining).toFixed(1) + ' h over max' : w.remaining.toFixed(1) + ' h left') + ')' });
          });
        });
      return d;
    }
    var from = r.from <= r.to ? r.from : r.to, to = r.from <= r.to ? r.to : r.from;
    var inRange = function (iso) { return iso >= from && iso <= to; };
    var flag = {};
    function noteFlag(id, level, iso) {
      if (level === 'ok') return;
      var f = flag[id] || (flag[id] = { over: [], warn: [] });
      if (f[level].indexOf(iso) < 0) f[level].push(iso);
    }
    function flagsToAttention() {
      Object.keys(flag).forEach(function (id) {
        var f = flag[id], parts = [];
        if (f.over.length) parts.push('over max on ' + f.over.length + ' day' + (f.over.length > 1 ? 's' : '') + ' (first ' + dayLbl(f.over.sort()[0]) + ')');
        if (f.warn.length) parts.push('caution on ' + f.warn.length + ' day' + (f.warn.length > 1 ? 's' : '') + ' (first ' + dayLbl(f.warn.sort()[0]) + ')');
        d.attention.push({ level: f.over.length ? 'over' : 'warn', text: crewName(id) + ': ' + parts.join('; ') });
      });
      d.attention.sort(function (a, b) { return a.level === b.level ? 0 : a.level === 'over' ? -1 : 1; });
    }
    var period = dayLbl(from) + ' to ' + dayLbl(to) + ' (' + prettyIso(from).slice(4) + ' to ' + prettyIso(to).slice(4) + ')' + (r.crew ? ', ' + crewName(r.crew) : '');
    if (r.type === 'history') {
      d.title = 'Flight history ' + period;
      d.head = ['Zulu day', 'Date', 'Crew', 'Hours'].concat(s.limits.map(function (l) { return l.days + '-day after (h)'; })).concat(['Status']);
      var totals = {};
      state.log.filter(function (e) { return inRange(e.date); }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).forEach(function (e) {
        e.crew.filter(crewFilter).forEach(function (id) {
          var st = R.crewStatus(state.log, state.baselines, id, e.date, s);
          noteFlag(id, st.level, e.date);
          totals[id] = (totals[id] || 0) + Number(e.hours);
          d.rows.push({ level: st.level, cells: [dayLbl(e.date), prettyIso(e.date).slice(4), crewName(id), Number(e.hours).toFixed(1)].concat(st.windows.map(winTxt)).concat([lvlWord(st.level)]) });
        });
      });
      d.foot = 'Total hours in period: ' + (Object.keys(totals).map(function (id) { return crewName(id) + ' ' + totals[id].toFixed(1); }).join(' · ') || 'none');
      flagsToAttention();
      return d;
    }
    d.title = 'Mission record ' + period;
    d.head = ['Takeoff', 'Show', 'Legs', 'Flight (h)', 'Last arrival', 'Crew rest ends', 'Crew', 'Status'];
    var list = state.missions.filter(function (m) {
      return inRange(R.localDateOf(m.takeoff, 0)) && (!r.crew || m.crew.indexOf(r.crew) >= 0);
    }).sort(function (a, b) { return a.takeoff - b.takeoff; });
    list.forEach(function (m) {
      var day = R.localDateOf(m.takeoff, 0), worst = 'ok';
      var crewTxt = m.crew.filter(crewFilter).map(function (id) {
        var st = R.crewStatus(state.log, state.baselines, id, day, s);
        noteFlag(id, st.level, day);
        if (st.level === 'over' || (st.level === 'warn' && worst === 'ok')) worst = st.level;
        return crewName(id) + (st.level === 'ok' ? '' : ' (' + lvlWord(st.level).toLowerCase() + ')');
      }).join(', ');
      d.rows.push({ level: worst, cells: [R.formatZulu(m.takeoff), R.formatZulu(m.show), String(m.legs.length), m.totalFlightHours.toFixed(1), m.lastArrival ? R.formatZulu(m.lastArrival) : '', m.restEnd ? R.formatZulu(m.restEnd) + ' (' + locTxt(m.restEnd, lastArrOff(m.legs)) + ')' : '', crewTxt, lvlWord(worst)] });
    });
    d.foot = list.length + ' mission' + (list.length === 1 ? '' : 's') + ', ' + list.reduce(function (t, m) { return t + m.totalFlightHours; }, 0).toFixed(1) + ' flight hours. Times are Zulu; crew rest end also shows local time at the last arrival station.';
    d.note = 'Only missions posted from the Mission screen are recorded here. Hours entered on the Log screen appear in Flight history.';
    flagsToAttention();
    return d;
  }
  function repHtml() {
    var d = repData();
    var h = '<div class="panel report"><h3 class="rep-title">' + esc(d.title) + '</h3><p class="muted rep-meta">Limits: ' + esc(S().limitsSource || 'not set') + '. Caution ' + S().warningBufferHours + ' h before max. Generated ' + esc(R.formatZulu(Date.now())) + '.</p>';
    if (d.attention.length) h += '<div class="attn' + (d.attention.some(function (x) { return x.level === 'over'; }) ? ' has-over' : '') + '"><b>Needs attention</b><ul>' + d.attention.map(function (a) { return '<li class="' + a.level + '-t">' + esc(a.text) + '</li>'; }).join('') + '</ul></div>';
    else if (d.rows.length) h += '<p class="attn ok-attn"><b>No crew at caution or over a limit.</b></p>';
    if (!d.rows.length) h += '<p class="muted">Nothing to report for this selection.</p>';
    else h += '<div class="scroll"><table class="rep"><thead><tr>' + d.head.map(function (x, i) { return '<th' + (i > 0 && /\(h\)/.test(x) ? ' class="n"' : '') + '>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      d.rows.map(function (row) {
        return '<tr class="hl-' + row.level + '">' + row.cells.map(function (c, i) { return '<td' + (/\(h\)/.test(d.head[i]) ? ' class="n"' : '') + '>' + (i === row.cells.length - 1 && d.head[i] === 'Status' ? '<span class="badge ' + row.level + '">' + esc(c) + '</span>' : esc(c)) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
    if (d.foot) h += '<p><b>' + esc(d.foot) + '</b></p>';
    if (d.note) h += '<p class="muted" style="font-size:14px">' + esc(d.note) + '</p>';
    return h + '</div>';
  }
  function repCsv() {
    var d = repData();
    var lines = [csvCell(d.title), ''];
    if (d.attention.length) { lines.push('Needs attention'); d.attention.forEach(function (a) { lines.push(csvCell(a.text)); }); lines.push(''); }
    lines.push(d.head.map(csvCell).join(','));
    d.rows.forEach(function (r) { lines.push(r.cells.map(csvCell).join(',')); });
    if (d.foot) { lines.push(''); lines.push(csvCell(d.foot)); }
    download('report-' + ui.rep.type + '-' + todayZ() + '.csv', lines.join('\r\n'), 'text/csv');
  }

  /* ---------- Guide ---------- */
  function renderGuide() {
    return (window.FHGuide || '<p>Guide not available.</p>').replace(/<\/section>/g, '<a href="#" class="totop" data-guide="top">Back to contents</a></section>');
  }

  /* ---------- rendering and events ---------- */
  function render() {
    julSetters = {};
    var fn = { status: renderStatus, mission: renderMission, log: renderLog, avail: renderAvail, reports: renderReports, settings: renderSettings, guide: renderGuide }[ui.tab];
    view.innerHTML = fn();
    document.querySelectorAll('#tabs button').forEach(function (b) { if (b.dataset.tab === ui.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    var gb = document.getElementById('guidebtn'); if (ui.tab === 'guide') gb.setAttribute('aria-current', 'page'); else gb.removeAttribute('aria-current');
    tick();
  }
  function go(tab) { ui.tab = tab; render(); window.scrollTo(0, 0); }
  function tick() {
    var now = Date.now();
    document.getElementById('clock').innerHTML = '<b>' + esc(R.formatZulu(now)) + '</b><br>' + esc(state ? R.formatLocal(now, off()) + ' ' + offLabel() : '');
  }
  setInterval(tick, 15000);

  document.getElementById('guidebtn').addEventListener('click', function () { go('guide'); });
  document.getElementById('tabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) go(b.dataset.tab); });

  view.addEventListener('click', function (e) {
    var t = e.target.closest('[data-go],[data-act],[data-edit],[data-del],[data-cdel],[data-jul-now],[data-rep],[data-guide]');
    if (!t) return;
    if (t.dataset.guide) {
      e.preventDefault();
      var target = t.dataset.guide === 'top' ? document.querySelector('.toc') : document.getElementById(t.dataset.guide);
      if (target) target.scrollIntoView({ block: 'start' });
      return;
    }
    if (t.dataset.rep) { ui.rep.type = t.dataset.rep; return render(); }
    if (t.dataset.go) { e.preventDefault(); return go(t.dataset.go); }
    if (t.dataset.julNow) {
      var box = t.closest('.jul'), p = R.utcParts(Date.now());
      box.querySelector('.yr').value = p.year; box.querySelector('.doy').value = String(p.doy).padStart(3, '0');
      var hm = box.querySelector('.hm'); if (hm) hm.value = String(p.hh).padStart(2, '0') + String(p.mm).padStart(2, '0');
      return readJul(box);
    }
    if (t.dataset.edit) {
      var en = state.log.filter(function (x) { return x.id === t.dataset.edit; })[0];
      ui.logEdit = en.id; ui.logDraft = { date: en.date, hours: en.hours, crew: en.crew.slice(), note: en.note || '' };
      render(); return window.scrollTo(0, 0);
    }
    if (t.dataset.del) { if (!armed(t)) return; state.log = state.log.filter(function (x) { return x.id !== t.dataset.del; }); state.missions = state.missions.filter(function (x) { return x.logId !== t.dataset.del; }); save(); toast('Entry deleted'); return render(); }
    if (t.dataset.cdel) {
      if (!armed(t)) return;
      var cid = t.dataset.cdel;
      state.crew = state.crew.filter(function (c) { return c.id !== cid; });
      state.log.forEach(function (x) { x.crew = x.crew.filter(function (i) { return i !== cid; }); });
      state.log = state.log.filter(function (x) { return x.crew.length; });
      state.baselines = state.baselines.filter(function (b) { return b.crewId !== cid; });
      state.mission.crew = state.mission.crew.filter(function (i) { return i !== cid; });
      state.missions.forEach(function (x) { x.crew = x.crew.filter(function (i) { return i !== cid; }); });
      save(); toast('Crew member and their hours removed'); return render();
    }
    var a = t.dataset.act;
    if (a === 'start') { state.started = true; save(); return go('settings'); }
    if (a === 'sample') { if (state.started && !armed(t)) { t.textContent = 'Tap again: replaces all your data'; return; } state = sampleState(); save(); toast('Sample data loaded'); return go('status'); }
    if (a === 'erase') { if (!armed(t)) return; state = blank(); save(); toast('All data erased'); return go('status'); }
    if (a === 'addleg') { var pl = state.mission.legs[state.mission.legs.length - 1], po = legOff(pl, 'arr'); state.mission.legs.push({ dep: null, arr: null, depOff: po, arrOff: po }); state.mission.posted = false; save(); return render(); }
    if (a === 'rmleg') { state.mission.legs.pop(); state.mission.posted = false; save(); return render(); }
    if (a === 'clearmission') { if (!armed(t)) return; state.mission = { legs: [{ dep: null, arr: null, depOff: off(), arrOff: off() }], crew: [] }; save(); return render(); }
    if (a === 'post') {
      if (t.dataset.dup && !armed(t)) return;
      var m = R.computeMission(state.mission, S()), ms = state.mission;
      var entry = { date: R.localDateOf(ms.legs[0].dep, 0), hours: m.totalFlightHours, crew: ms.crew.slice(), note: 'Mission ' + R.formatZulu(ms.legs[0].dep), source: 'mission' };
      var rec = { postedAt: Date.now(), takeoff: ms.legs[0].dep, show: m.show, legs: JSON.parse(JSON.stringify(ms.legs)), crew: ms.crew.slice(), totalFlightHours: m.totalFlightHours, lastArrival: m.lastArrival, restEnd: m.restEnd };
      var old = ms.postedLogId ? state.log.filter(function (x) { return x.id === ms.postedLogId; })[0] : null;
      if (old) {
        Object.assign(old, entry);
        var mr = state.missions.filter(function (x) { return x.logId === old.id; })[0];
        if (mr) Object.assign(mr, rec); else state.missions.push(Object.assign({ id: uid(), logId: old.id }, rec));
        toast('Log entry updated to ' + m.totalFlightHours.toFixed(1) + ' h');
      } else {
        var logId = uid();
        state.log.push(Object.assign({ id: logId }, entry));
        state.missions.push(Object.assign({ id: uid(), logId: logId }, rec));
        ms.postedLogId = logId;
        toast(m.totalFlightHours.toFixed(1) + ' h added to the log');
      }
      ms.posted = true; save(); return render();
    }
    if (a === 'repcsv') { repCsv(); toast('Report exported'); return; }
    if (a === 'repprint') { try { window.print(); } catch (err) { toast('Printing is not available here'); } return; }
    if (a === 'logcancel') { ui.logEdit = null; ui.logDraft = null; return render(); }
    if (a === 'exportjson' || a === 'backupsave') { backupSave(); return; }
    if (a === 'backupshare') { backupShare(); return; }
    if (a === 'exportcsv') { exportCsv(); return render(); }
    if (a === 'imcancel') { ui.importPreview = null; return render(); }
    if (a === 'impreplace') { state = ui.importPreview.data; state.started = true; ui.importPreview = null; save(); toast('Backup restored'); return render(); }
    if (a === 'imadd') { var tot = ui.importPreview.data.log.length + ui.importPreview.data.baselines.length, n = applyCsvImport(ui.importPreview.data); ui.importPreview = null; save(); toast(n + ' records added' + (tot - n ? ', ' + (tot - n) + ' duplicates skipped' : '')); return render(); }
  });

  view.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset.mcrew) {
      var c = state.mission.crew, i = c.indexOf(t.dataset.mcrew);
      if (t.checked && i < 0) c.push(t.dataset.mcrew); if (!t.checked && i >= 0) c.splice(i, 1);
      state.mission.posted = false; save(); var o = document.getElementById('mission-out'); if (o) o.innerHTML = missionOut(); return;
    }
    if (t.dataset.lcrew) {
      var lc = ui.logDraft.crew, j = lc.indexOf(t.dataset.lcrew);
      if (t.checked && j < 0) lc.push(t.dataset.lcrew); if (!t.checked && j >= 0) lc.splice(j, 1); return;
    }
    if (t.id === 'gmtOffsetHours') { S().gmtOffsetHours = Number(t.value); save(); tick(); toast('Default offset set to ' + fmtOff(Number(t.value))); return; }
    if (t.dataset.legoff) {
      var pr = t.dataset.legoff.split('|'), li = +pr[0], lk = pr[1], legs = state.mission.legs, nv = Number(t.value), old = legOff(legs[li], lk);
      legs[li][lk + 'Off'] = nv;
      // Carry forward: a new arrival station is the next leg's departure station.
      if (lk === 'arr' && legs[li + 1] && legOff(legs[li + 1], 'dep') === old) legs[li + 1].depOff = nv;
      if (lk === 'dep' && legs[li].arr == null && legOff(legs[li], 'arr') === old) legs[li].arrOff = nv;
      state.mission.posted = false; save(); return render();
    }
    if (t.id === 'logfilter') { ui.logFilter = t.value; return render(); }
    if (t.id === 'repcrew') { ui.rep.crew = t.value; return refreshRep(); }
    if (t.id === 'importfile' && t.files && t.files[0]) {
      var f = t.files[0], rd = new FileReader();
      rd.onload = function () { previewImport(f.name, String(rd.result)); render(); };
      rd.readAsText(f); return;
    }
    if (t.dataset.cact) { var cr = crewById(t.dataset.cact); cr.active = t.checked; save(); return; }
  });

  view.addEventListener('input', function (e) {
    var t = e.target;
    if (t.dataset.set) {
      var k = t.dataset.set;
      if (k === 'limitsSource') S()[k] = t.value;
      else if (t.value !== '' && isFinite(t.value) && Number(t.value) >= 0) S()[k] = Number(t.value);
      if (k === 'maxLegs') S().maxLegs = Math.max(1, Math.min(8, Math.round(S().maxLegs)));
      save(); if (k === 'gmtOffsetHours') tick(); return;
    }
    if (t.dataset.lim) { var lv = Number(t.value); if (t.value !== '' && isFinite(lv) && (t.dataset.k === 'days' ? (lv >= 1 && lv <= 365 && lv === Math.round(lv)) : lv > 0)) { S().limits[+t.dataset.lim][t.dataset.k] = lv; save(); } return; }
    if (t.dataset.cname) { var c = crewById(t.dataset.cname); c.name = t.value.trim() || c.name; save(); return; }
    if (t.id === 'loghrs') { ui.logDraft.hours = t.value; ui.logDupSig = null; }
    if (t.id === 'lognote') ui.logDraft.note = t.value;
    if (t.id === 'avh') { ui.availHours = t.value; var o = document.getElementById('avail-out'); if (o) o.innerHTML = availOut(); }
  });
  // Re-render settings on blur so derived values (caution at) refresh without stealing focus while typing.
  view.addEventListener('focusout', function (e) { if (ui.tab === 'settings' && (e.target.dataset.lim || e.target.id === 'warningBufferHours')) setTimeout(render, 0); });

  view.addEventListener('submit', function (e) {
    e.preventDefault();
    if (e.target.id === 'addcrew') {
      var inp = document.getElementById('newcrew'), n = inp.value.trim(); if (!n) return;
      state.crew.push({ id: uid(), name: n, active: true }); state.started = true; save(); return render();
    }
    if (e.target.id === 'logform') {
      var d = ui.logDraft, err = document.getElementById('logerr'), hrs = Number(d.hours);
      if (!d.date) return (err.textContent = 'Enter a valid Zulu day.');
      if (!(d.hours !== '' && hrs > 0 && hrs <= 24)) return (err.textContent = 'Hours must be more than 0 and at most 24.');
      if (!d.crew.length) return (err.textContent = 'Select at least one crew member.');
      var dupes = findDupes(d.date, d.crew, ui.logEdit), sig = [d.date, hrs, d.crew.slice().sort().join('+')].join('|');
      if (dupes.length && ui.logDupSig !== sig) {
        ui.logDupSig = sig; err.className = 'warn-t'; err.textContent = dupMsg(dupes, d.date);
        e.target.querySelector('button[type=submit]').textContent = ui.logEdit ? 'Save anyway' : 'Add anyway';
        return;
      }
      ui.logDupSig = null;
      if (ui.logEdit) {
        var en = state.log.filter(function (x) { return x.id === ui.logEdit; })[0];
        en.date = d.date; en.hours = Math.round(hrs * 10) / 10; en.crew = d.crew.slice(); en.note = d.note; toast('Entry updated');
      } else {
        state.log.push({ id: uid(), date: d.date, hours: Math.round(hrs * 10) / 10, crew: d.crew.slice(), note: d.note, source: 'manual' }); toast('Entry added');
      }
      ui.logEdit = null; ui.logDraft = null; save(); render();
    }
  });

  /* ---------- start ---------- */
  load().then(function (s) {
    state = s ? normalize(s) : (window.FHT_PREVIEW ? sampleState() : blank());
    render();
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* optional */ }
  });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !window.FHT_PREVIEW) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
        reg.update();
        document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') reg.update(); });
      }).catch(function () {});
    });
    // When a new version takes over, reload once so the new screens appear.
    var hadController = !!navigator.serviceWorker.controller, reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController && !reloaded) { reloaded = true; window.location.reload(); }
      hadController = true;
    });
  }
})();
