// End-to-end check of every screen. Run: python3 -m http.server 8771 (in the app folder), then node qa/e2e.js (needs Playwright).
const { chromium, devices } = require('playwright'); const fs = require('fs');
const res = []; const ok = (name, cond, info) => res.push([cond ? 'PASS' : 'FAIL', name, cond ? '' : (info || '')]);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['Galaxy S9+'], serviceWorkers: 'block', acceptDownloads: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const go = async t => { await p.click(`[data-tab=${t}]`); await p.waitForTimeout(120); };
  const main = () => p.innerText('main');
  const dl = async sel => { const w = p.waitForEvent('download'); await p.click(sel); const d = await w; return { name: d.suggestedFilename(), text: fs.readFileSync(await d.path(), 'utf8'), path: await d.path() }; };
  const today = await p.evaluate(() => 0); // placeholder
  await p.goto('http://localhost:8771/'); await p.waitForTimeout(500);
  ok('First run shows Set up', (await main()).includes('Set up'));
  await p.click('[data-act=start]'); await p.waitForTimeout(150);
  await p.selectOption('#gmtOffsetHours', '-5'); await p.waitForTimeout(100);
  ok('Negative default offset selectable', (await p.textContent('#clock')).includes('UTC-5'));
  for (const n of ['Ace', 'Bolt', 'Cash']) { await p.fill('#newcrew', n); await p.click('#addcrew button'); await p.waitForTimeout(80); }
  await p.uncheck('[data-cact]:nth-of-type(1) >> nth=2'); await p.waitForTimeout(100);
  // limits validation
  await p.fill('[data-lim="0"][data-k="days"]', '0'); await p.locator('#newcrew').click(); await p.waitForTimeout(150);
  ok('Limit days of 0 rejected', await p.$eval('[data-lim="0"][data-k="days"]', e => e.value) === '7');
  await go('status');
  const st = await main();
  ok('Status shows crew and backup line after start', st.includes('Crew status') && st.includes('Backup:'));
  ok('Inactive crew hidden from Status', !st.includes('Cash'));
  // Log
  const zd = await p.evaluate(() => { const d = new Date(); return String(Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1).padStart(3, '0'); });
  const dm = n => String(Number(zd) - n).padStart(3, '0');
  await go('log'); await p.fill('#logd-d', dm(2)); await p.fill('#loghrs', '3.5'); await p.click('#logform button[type=submit]'); await p.waitForTimeout(120);
  ok('Log add entry', (await main()).includes('1 entries'));
  await p.fill('#logd-d', dm(2)); await p.fill('#loghrs', '3.5'); await p.click('#logform button[type=submit]'); await p.waitForTimeout(120);
  ok('Duplicate warning on log', (await p.textContent('#logerr')).includes('Possible duplicate'));
  await p.click('#logform button[type=submit]'); await p.waitForTimeout(120);
  ok('Keep both after second tap', (await main()).includes('2 entries'));
  await p.click('[data-del] >> nth=0'); await p.click('[data-del] >> nth=0'); await p.waitForTimeout(120);
  ok('Delete needs two taps and works', (await main()).includes('1 entries'));
  await p.click('[data-edit] >> nth=0'); await p.fill('#loghrs', '4'); await p.click('#logform button[type=submit]'); await p.waitForTimeout(120);
  ok('Edit entry saves', (await main()).includes('4.0'));
  await p.fill('#loghrs', '30'); await p.click('#logform button[type=submit]'); await p.waitForTimeout(80);
  ok('Hours over 24 rejected (not saved)', (await main()).includes('1 entries'));
  await p.fill('#loghrs', '');
  // Mission with offsets: took off 10h ago, landed 2h ago -> rest banner
  const now = Date.now(); const z = ms => { const d = new Date(ms); return [String(Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1).padStart(3, '0'), String(d.getUTCHours()).padStart(2, '0') + String(d.getUTCMinutes()).padStart(2, '0'), d.getUTCFullYear()]; };
  const dep = z(now - 10 * 3600e3), arr = z(now - 2 * 3600e3);
  await go('mission'); await p.check('[data-mcrew] >> nth=0'); await p.check('[data-mcrew] >> nth=1');
  await p.selectOption('#dep0-y', String(dep[2])); await p.fill('#dep0-d', dep[0]); await p.fill('#dep0-t', dep[1]);
  await p.selectOption('[data-legoff="0|arr"]', '10');
  await p.selectOption('#arr0-y', String(arr[2])); await p.fill('#arr0-d', arr[0]); await p.fill('#arr0-t', arr[1]); await p.waitForTimeout(150);
  let mo = await p.innerText('#mission-out');
  ok('Mission flight time 8.0 h', mo.includes('Total flight time: 8.0 h'), mo.slice(0, 300));
  ok('Arrival shown in UTC+10', /Arrival 1/.test(mo) && mo.includes('UTC+10'));
  ok('Show shown in UTC-5', mo.includes('UTC-5'));
  await p.click('[data-act=post]'); await p.waitForTimeout(150);
  ok('Mission posted', (await p.innerText('#mission-out')).includes('Posted to the log'));
  await p.fill('#arr0-t', String(Number(arr[1]) - 100).padStart(4, '0')); await p.waitForTimeout(150);
  ok('Edited posted mission offers Update', (await p.textContent('[data-act=post]')).includes('Update log entry'));
  await p.click('[data-act=post]'); await p.waitForTimeout(150);
  await go('log'); const lg = await main();
  ok('Update did not add a second mission entry', lg.includes('2 entries'), lg.slice(0, 400));
  await go('status'); const st2 = await main();
  ok('Crew rest banner shows with arrival offset', st2.includes('Crew rest') && st2.includes('UTC+10'));
  ok('Ace 7-day = 4 + 7 = 11.0', /Ace[\s\S]*?7-day\s+11\.0/.test(st2), st2.slice(0, 600));
  // Availability
  await go('avail'); const av = await main();
  ok('Availability lists crew', av.includes('Ace') && av.includes('Bolt'));
  // Reports
  await go('reports');
  for (const t of ['summary', 'history', 'missions']) { await p.click(`[data-rep=${t}]`); await p.waitForTimeout(120); }
  ok('Mission record report lists posted mission', (await p.innerText('#rep-out')).includes('7.0'));
  const rc = await dl('[data-act=repcsv]'); ok('Report CSV downloads', rc.text.includes('Takeoff,Show'));
  // Backup round trip
  await go('status'); const bk = await dl('.backup-line [data-act=backupsave], .banner [data-act=backupsave]');
  ok('Backup file name dated', /flight-hours-backup-\d{4}-\d{2}-\d{2}-\d{4}Z\.json/.test(bk.name), bk.name);
  ok('Backup line updated', (await main()).includes('Last backup today'));
  await go('settings'); const csv = await dl('[data-act=exportcsv]');
  ok('Log CSV export has one row per crew per entry', csv.text.trim().split('\n').length === 5, csv.text);
  await p.click('[data-act=erase]'); await p.click('[data-act=erase]'); await p.waitForTimeout(200);
  ok('Erase returns to Set up', (await main()).includes('Set up'));
  await go('settings'); await p.setInputFiles('#importfile', bk.path); await p.waitForTimeout(200);
  await p.click('[data-act=impreplace]'); await p.waitForTimeout(200);
  await go('log'); ok('JSON restore brings back log', (await main()).includes('2 entries'));
  await go('status'); ok('JSON restore brings back totals', /Ace[\s\S]*?7-day\s+11\.0/.test(await main()));
  // CSV re-import of own export: all duplicates skipped
  await go('settings'); fs.writeFileSync('/tmp/own.csv', csv.text); await p.setInputFiles('#importfile', '/tmp/own.csv'); await p.waitForTimeout(200);
  await p.click('[data-act=imadd]'); await p.waitForTimeout(200);
  await go('status'); ok('Re-importing own CSV does not double hours', /Ace[\s\S]*?7-day\s+11\.0/.test(await main()));
  // bad files
  await go('settings'); fs.writeFileSync('/tmp/bad.json', '{"hello":1}'); await p.setInputFiles('#importfile', '/tmp/bad.json'); await p.waitForTimeout(200);
  ok('Non-backup JSON rejected', (await main()).includes('not a Flight Hours Tracker backup'));
  fs.writeFileSync('/tmp/badrows.csv', 'date,crew,hours\n2026-02-30,Ace,2\n2026-11-01,,2\n2026-11-02,Ace,2\n'); await p.setInputFiles('#importfile', '/tmp/badrows.csv'); await p.waitForTimeout(200);
  const pv = await main(); ok('Invalid date and blank crew rows skipped', pv.includes('1 log rows ready') && pv.includes('Skipped 2'), pv.slice(-500));
  await p.click('[data-act=imcancel]');
  // Guide
  await p.click('#guidebtn'); await p.waitForTimeout(150); await p.click('[data-guide=g-data]'); await p.waitForTimeout(300);
  const gy = await p.evaluate(() => document.getElementById('g-data').getBoundingClientRect().top);
  ok('Guide TOC jumps to section', gy >= 0 && gy < 60, gy);
  // Layout at 320 px on every tab
  for (const t of ['status', 'mission', 'log', 'avail', 'reports', 'settings']) { await go(t); const w = await p.evaluate(() => document.documentElement.scrollWidth); ok('No sideways scroll at 320px: ' + t, w <= 320, w); }
  await p.click('#guidebtn'); ok('No sideways scroll at 320px: guide', await p.evaluate(() => document.documentElement.scrollWidth) <= 320);
  ok('No JavaScript errors', errs.length === 0, errs.join(' | '));
  res.forEach(r => console.log(r.join('  '))); console.log(res.filter(r => r[0] === 'PASS').length + '/' + res.length);
  await b.close();
})().catch(e => { res.forEach(r => console.log(r.join('  '))); console.log('CRASH', e.message); process.exit(1); });
