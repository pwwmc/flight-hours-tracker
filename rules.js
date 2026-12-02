/* Flight Hours Tracker - calculation engine.
 * Pure functions only: no screen or storage code here.
 * Instants are stored as milliseconds since epoch (UTC).
 * Calendar days for the log are local-date strings "YYYY-MM-DD".
 */
(function (root) {
  'use strict';

  var HOUR = 3600000;
  var DAY = 24 * HOUR;

  var DEFAULT_SETTINGS = {
    gmtOffsetHours: 0,          // local = Zulu + offset
    alertLeadMin: 225,          // 3h45m before takeoff
    showLeadMin: 60,
    stationsLeadMin: 45,
    crewRestHours: 16.5,        // measured from last arrival
    warningBufferHours: 10,
    maxLegs: 4,
    limits: [
      { days: 7, maxHours: 56 },
      { days: 30, maxHours: 125 },
      { days: 90, maxHours: 330 }
    ],
    limitsSource: 'CAO 18 Feb 2026'
  };

  function pad(n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }

  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysInYear(y) { return isLeap(y) ? 366 : 365; }

  /* ---------- Julian (day-of-year) Zulu conversion ---------- */

  // Build a UTC instant from year, day of year (1-366) and "HHMM".
  function julianToUtc(year, doy, hhmm) {
    doy = Number(doy);
    if (!Number.isInteger(doy) || doy < 1 || doy > daysInYear(year)) throw new Error('Day of year out of range');
    var s = String(hhmm).replace(/[^0-9]/g, '');
    if (s.length !== 4) throw new Error('Time must be HHMM');
    var h = Number(s.slice(0, 2)), m = Number(s.slice(2));
    if (h > 23 || m > 59) throw new Error('Time out of range');
    return Date.UTC(year, 0, 1) + (doy - 1) * DAY + h * HOUR + m * 60000;
  }

  // Parse the workbook's text format "DDD HHMMZ". The year is explicit
  // (fixes the workbook's assumption that every entry is in the current year).
  function parseZulu(text, year) {
    var m = /^\s*(\d{3})\s+(\d{4})\s*[zZ]\s*$/.exec(String(text || ''));
    if (!m) throw new Error('Use format DDD HHMMZ');
    return julianToUtc(year, Number(m[1]), m[2]);
  }

  function utcParts(ms) {
    var d = new Date(ms);
    var y = d.getUTCFullYear();
    var doy = Math.floor((Date.UTC(y, d.getUTCMonth(), d.getUTCDate()) - Date.UTC(y, 0, 1)) / DAY) + 1;
    return { year: y, doy: doy, hh: d.getUTCHours(), mm: d.getUTCMinutes(),
             month: d.getUTCMonth() + 1, day: d.getUTCDate() };
  }

  function formatZulu(ms) {
    if (ms == null) return '';
    var p = utcParts(ms);
    return pad(p.doy, 3) + ' ' + pad(p.hh, 2) + pad(p.mm, 2) + 'Z';
  }

  // Shift a UTC instant by the GMT offset. The result is read with UTC getters
  // to show local wall-clock time (fixes the workbook never applying the offset).
  function toLocal(ms, offsetHours) { return ms + (Number(offsetHours) || 0) * HOUR; }

  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function formatLocal(ms, offsetHours) {
    if (ms == null) return '';
    var p = utcParts(toLocal(ms, offsetHours));
    return pad(p.day, 2) + ' ' + MON[p.month - 1] + ' ' + pad(p.hh, 2) + pad(p.mm, 2) + 'L';
  }

  // Local calendar date "YYYY-MM-DD" for an instant.
  function localDateOf(ms, offsetHours) {
    var p = utcParts(toLocal(ms, offsetHours));
    return p.year + '-' + pad(p.month, 2) + '-' + pad(p.day, 2);
  }

  function dateToDayNum(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) throw new Error('Bad date ' + iso);
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY;
  }
  function dayNumToDate(n) {
    var d = new Date(n * DAY);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1, 2) + '-' + pad(d.getUTCDate(), 2);
  }
  function addDays(iso, n) { return dayNumToDate(dateToDayNum(iso) + n); }

  /* ---------- Mission timeline and crew rest ---------- */

  // mission: { takeoff: ms, legs: [{ dep: ms|null, arr: ms|null }] }
  // legs[0].dep is the takeoff. Returns computed times plus a list of errors.
  function computeMission(mission, settings) {
    settings = settings || DEFAULT_SETTINGS;
    var out = { errors: [], legs: [], alert: null, show: null, stations: null,
                totalFlightHours: 0, lastArrival: null, restEnd: null };
    var legs = (mission.legs || []).slice(0, settings.maxLegs);
    var takeoff = legs.length ? legs[0].dep : mission.takeoff;
    if (takeoff == null) { out.errors.push('Enter a takeoff time'); return out; }

    out.alert = takeoff - settings.alertLeadMin * 60000;
    out.show = takeoff - settings.showLeadMin * 60000;
    out.stations = takeoff - settings.stationsLeadMin * 60000;

    var prevArr = null;
    legs.forEach(function (leg, i) {
      var r = { n: i + 1, dep: leg.dep, arr: leg.arr, flightHours: null, groundHoursBefore: null };
      if (leg.dep != null && prevArr != null) {
        if (leg.dep <= prevArr) out.errors.push('Leg ' + (i + 1) + ' departs before leg ' + i + ' arrives');
        else r.groundHoursBefore = round1((leg.dep - prevArr) / HOUR);
      }
      if (leg.dep != null && leg.arr != null) {
        if (leg.arr <= leg.dep) out.errors.push('Leg ' + (i + 1) + ' arrives before it departs');
        else {
          r.flightHours = round1((leg.arr - leg.dep) / HOUR);
          out.totalFlightHours += (leg.arr - leg.dep) / HOUR;
        }
      }
      if (leg.arr != null) { prevArr = leg.arr; out.lastArrival = leg.arr; }
      out.legs.push(r);
    });
    out.totalFlightHours = round1(out.totalFlightHours);
    if (out.lastArrival != null && out.errors.length === 0) {
      out.restEnd = out.lastArrival + settings.crewRestHours * HOUR;
    }
    return out;
  }

  function round1(x) { return Math.round(x * 10) / 10; }

  /* ---------- Rolling 7/30/90-day totals ---------- */

  // A window of N days ending on asOf includes asOf and the N-1 days before it.
  // (The workbook used N+1 days on the Tracker and N on Availability; this
  // single rule is used everywhere.)
  function inWindow(dateIso, asOfIso, days) {
    var d = dateToDayNum(dateIso), a = dateToDayNum(asOfIso);
    return d <= a && d > a - days;
  }

  // entries: [{ date: 'YYYY-MM-DD', hours: Number, crew: [crewId, ...] }]
  // baselines (optional, from totals-only imports):
  //   [{ crewId, asOf: 'YYYY-MM-DD', totals: { 7: h, 30: h, 90: h } }]
  //   A baseline counts in full while its asOf date is inside the window, as
  //   in the workbook. It cannot roll off day by day; daily history is better.
  function windowTotal(entries, baselines, crewId, asOfIso, days) {
    var t = 0;
    (entries || []).forEach(function (e) {
      if (e.crew.indexOf(crewId) !== -1 && inWindow(e.date, asOfIso, days)) t += Number(e.hours) || 0;
    });
    (baselines || []).forEach(function (b) {
      if (b.crewId === crewId && inWindow(b.asOf, asOfIso, days)) t += Number(b.totals[days]) || 0;
    });
    return round1(t);
  }

  // Status for one crew member on a date. level: ok | warn | over.
  // Warn at or above (max - buffer). Over when above max; exactly at max is
  // legal but flagged as warn (see open item on "meet or exceed").
  function crewStatus(entries, baselines, crewId, asOfIso, settings) {
    settings = settings || DEFAULT_SETTINGS;
    var worst = 'ok';
    var windows = settings.limits.map(function (lim) {
      var total = windowTotal(entries, baselines, crewId, asOfIso, lim.days);
      var warnAt = lim.maxHours - settings.warningBufferHours;
      var level = total > lim.maxHours ? 'over' : (total >= warnAt ? 'warn' : 'ok');
      if (level === 'over' || (level === 'warn' && worst === 'ok')) worst = level;
      return { days: lim.days, total: total, max: lim.maxHours, warnAt: warnAt,
               remaining: round1(lim.maxHours - total), level: level };
    });
    return { crewId: crewId, asOf: asOfIso, windows: windows, level: worst };
  }

  // Would flying planHours on planDate break a warning or limit?
  function planCheck(entries, baselines, crewId, planDateIso, planHours, settings) {
    settings = settings || DEFAULT_SETTINGS;
    var plan = { date: planDateIso, hours: planHours, crew: [crewId] };
    var st = crewStatus((entries || []).concat([plan]), baselines, crewId, planDateIso, settings);
    var msgs = [];
    st.windows.forEach(function (w) {
      if (w.level === 'over') msgs.push('Exceeds ' + w.days + '-day max (' + w.total + ' of ' + w.max + ' h)');
      else if (w.level === 'warn') msgs.push('Within warning on ' + w.days + '-day (' + w.total + ' of ' + w.max + ' h)');
    });
    return { level: st.level, messages: msgs, status: st };
  }

  // Earliest date on or after planDate when flying planHours keeps every window
  // at or under its max, checked on the flight date and on each later date
  // the new hours stay in the longest window (so already-logged future-dated
  // entries are respected). Returns null if none within horizonDays.
  function firstAvailableDate(entries, baselines, crewId, planDateIso, planHours, settings, horizonDays) {
    settings = settings || DEFAULT_SETTINGS;
    horizonDays = horizonDays || 180;
    var longest = Math.max.apply(null, settings.limits.map(function (l) { return l.days; }));
    // Only this crew member's records matter; filtering first keeps the 180-day search fast on a phone.
    entries = (entries || []).filter(function (e) { return e.crew.indexOf(crewId) !== -1; });
    baselines = (baselines || []).filter(function (b) { return b.crewId === crewId; });
    for (var i = 0; i <= horizonDays; i++) {
      var d = addDays(planDateIso, i);
      var withPlan = (entries || []).concat([{ date: d, hours: planHours, crew: [crewId] }]);
      var ok = true;
      for (var k = 0; k < longest && ok; k++) {
        var check = addDays(d, k);
        ok = settings.limits.every(function (lim) {
          return windowTotal(withPlan, baselines, crewId, check, lim.days) <= lim.maxHours;
        });
      }
      if (ok) return d;
    }
    return null;
  }

  var api = {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    julianToUtc: julianToUtc, parseZulu: parseZulu, formatZulu: formatZulu,
    formatLocal: formatLocal, toLocal: toLocal, localDateOf: localDateOf, utcParts: utcParts,
    addDays: addDays, daysInYear: daysInYear, inWindow: inWindow,
    computeMission: computeMission, windowTotal: windowTotal, crewStatus: crewStatus,
    planCheck: planCheck, firstAvailableDate: firstAvailableDate, round1: round1
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FHRules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
