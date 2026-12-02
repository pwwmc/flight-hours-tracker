/* Worked examples. Cases marked [workbook] reproduce values from
 * Draft_FlyingHoursTracker v3.xlsx; [fix] cases check a corrected behavior. */
(function (root) {
  'use strict';
  var R = root.FHRules || (typeof require !== 'undefined' && require('./rules.js'));
  var S = JSON.parse(JSON.stringify(R.DEFAULT_SETTINGS));
  var results = [];
  function check(name, actual, expected) {
    var pass = JSON.stringify(actual) === JSON.stringify(expected);
    results.push({ name: name, pass: pass, actual: actual, expected: expected });
  }
  function z(t, y) { return R.parseZulu(t, y || 2026); }

  // --- Schedule sheet ---
  var m = R.computeMission({ legs: [{ dep: z('023 1300Z'), arr: null }] }, S);
  check('[workbook] Alert = takeoff - 3:45', R.formatZulu(m.alert), '023 0915Z');
  check('[workbook] Show = takeoff - 1:00', R.formatZulu(m.show), '023 1200Z');
  check('[workbook] Stations = takeoff - 0:45', R.formatZulu(m.stations), '023 1215Z');
  check('[fix] No rest end until an arrival is entered', m.restEnd, null);

  var m2 = R.computeMission({ legs: [
    { dep: z('023 1300Z'), arr: z('023 1730Z') },
    { dep: z('023 1915Z'), arr: z('024 0040Z') }] }, S);
  check('Leg 1 flight hours', m2.legs[0].flightHours, 4.5);
  check('Ground time before leg 2', m2.legs[1].groundHoursBefore, 1.8);
  check('Total flight hours (crosses midnight Z)', m2.totalFlightHours, 9.9);
  check('[fix] Crew rest end = last arrival + 16.5 h', R.formatZulu(m2.restEnd), '024 1710Z');

  var bad = R.computeMission({ legs: [
    { dep: z('023 1300Z'), arr: z('023 1730Z') },
    { dep: z('023 1700Z'), arr: z('023 1900Z') }] }, S);
  check('Overlapping legs are flagged', bad.errors, ['Leg 2 departs before leg 1 arrives']);

  // --- GMT offset and year rollover ---
  check('[fix] Local time applies GMT offset (+9)', R.formatLocal(z('023 1300Z'), 9), '23 Jan 2200L');
  check('[fix] Local date can differ from Zulu date', R.localDateOf(z('023 2000Z'), 9), '2026-01-24');
  check('[fix] Negative offset (-5)', R.formatLocal(z('001 0300Z'), -5), '31 Dec 2200L');
  check('[fix] Day 365 in 2025 stays in 2025', R.formatZulu(R.parseZulu('365 2300Z', 2025)) + ' ' + R.utcParts(R.parseZulu('365 2300Z', 2025)).year, '365 2300Z 2025');
  check('Leap year day 366 (2028)', R.utcParts(R.julianToUtc(2028, 366, '0000')).month, 12);
  var threw = false; try { R.julianToUtc(2026, 366, '0000'); } catch (e) { threw = true; }
  check('Day 366 rejected in a non-leap year', threw, true);

  // --- Tracker sheet: log 037-049 (6-18 Feb 2026) plus history snapshots of 6 Feb ---
  var crew = ['Wright', 'Wallace', 'Seo', 'Flores', 'Lim'];
  var log = [[37,0],[38,0],[39,0],[40,5],[41,7.3],[42,8.3],[43,0],[44,13.9],[45,10.1],[46,0],[47,4.9],[48,5.1],[49,10.4]]
    .map(function (r) { return { date: R.localDateOf(R.julianToUtc(2026, r[0], '0000'), 0), hours: r[1], crew: crew.slice() }; });
  var hist = [['Wright',0,54.8,160.3],['Wallace',0,0,4.6],['Seo',0,37.8,64],['Flores',0,35.1,81.4],['Lim',0,5.9,5.9]]
    .map(function (h) { return { crewId: h[0], asOf: '2026-02-06', totals: { 7: h[1], 30: h[2], 90: h[3] } }; });
  var asOf = '2026-02-18';
  var expected = { Wright: [44.4,119.8,225.3], Wallace: [44.4,65,69.6], Seo: [44.4,102.8,129], Flores: [44.4,100.1,146.4], Lim: [44.4,70.9,70.9] };
  crew.forEach(function (c) {
    var st = R.crewStatus(log, hist, c, asOf, S);
    check('[workbook] ' + c + ' 7/30/90 totals on 18 Feb', st.windows.map(function (w) { return w.total; }), expected[c]);
  });
  check('[workbook] Wright 30-day is in warning (>= 115)', R.crewStatus(log, hist, 'Wright', asOf, S).windows[1].level, 'warn');
  check('[fix] 7-day window on 17 Feb covers 11-17 Feb only', R.windowTotal(log, [], 'Wright', '2026-02-17', 7), 42.3);

  // --- Planning and availability ---
  var pc = R.planCheck(log, hist, 'Wright', '2026-02-19', 12, S);
  check('Plan 12 h on 19 Feb: Wright exceeds 7-day max', pc.messages[0], 'Exceeds 7-day max (56.4 of 56 h)');
  check('Plan 12 h: Wright blocked by 30-day until 6 Feb history ages out', R.firstAvailableDate(log, hist, 'Wright', '2026-02-19', 12, S), '2026-03-08');
  check('Plan 5 h on 19 Feb: Lim enters 7-day warning (49.4 h)', R.planCheck(log, hist, 'Lim', '2026-02-19', 5, S).level, 'warn');
  check('Plan 5 h on 19 Feb: Lim first legal date is 19 Feb', R.firstAvailableDate(log, hist, 'Lim', '2026-02-19', 5, S), '2026-02-19');
  var heavy = [{ date: '2026-03-01', hours: 56, crew: ['X'] }];
  check('Exactly at max is legal', R.firstAvailableDate([], [], 'X', '2026-03-01', 56, S), '2026-03-01');
  check('56 h flown 1 Mar: next 1 h available 8 Mar', R.firstAvailableDate(heavy, [], 'X', '2026-03-01', 1, S), '2026-03-08');

  // --- Edge cases added in quality check ---
  var yr = [{ date: '2025-12-28', hours: 6, crew: ['Y'] }, { date: '2025-12-31', hours: 5, crew: ['Y'] }, { date: '2026-01-02', hours: 4, crew: ['Y'] }];
  check('[edge] 7-day window spans New Year (4 Jan 2026: 29 Dec to 4 Jan)', R.windowTotal(yr, [], 'Y', '2026-01-04', 7), 9);
  check('[edge] 30-day window spans New Year', R.windowTotal(yr, [], 'Y', '2026-01-03', 30), 15);
  var ny = R.computeMission({ legs: [{ dep: R.parseZulu('365 2200Z', 2025), arr: R.parseZulu('001 0330Z', 2026) }] }, S);
  check('[edge] Leg across New Year Zulu midnight: 5.5 h', ny.totalFlightHours, 5.5);
  check('[edge] Crew rest end lands in new year', R.formatZulu(ny.restEnd) + ' ' + R.utcParts(ny.restEnd).year, '001 2000Z 2026');
  check('[edge] Hours count on Zulu takeoff day (31 Dec)', R.localDateOf(ny.legs[0].dep, 0), '2025-12-31');
  check('[edge] Date line: UTC+12 local is next calendar day', R.formatLocal(R.parseZulu('336 1500Z', 2026), 12), '03 Dec 0300L');
  check('[edge] Date line: UTC-11 local is previous day', R.formatLocal(R.parseZulu('336 0500Z', 2026), -11), '01 Dec 1800L');
  check('[edge] Half-hour offset UTC+5:30', R.formatLocal(R.parseZulu('336 0000Z', 2026), 5.5), '02 Dec 0530L');
  check('[edge] Offsets never change flight hours', R.computeMission({ legs: [{ dep: z('336 0100Z'), arr: z('336 1700Z') }] }, S).totalFlightHours, 16);
  check('[edge] Leap day 29 Feb 2028 is day 060', R.formatZulu(Date.UTC(2028, 1, 29, 12)), '060 1200Z');
  function lvl(h) { return R.crewStatus([{ date: '2026-03-10', hours: h, crew: ['L'] }], [], 'L', '2026-03-10', S).windows[0].level; }
  check('[edge] 45.9 h in 7 days is clear', lvl(45.9), 'ok');
  check('[edge] 46.0 h (max minus 10) is caution', lvl(46), 'warn');
  check('[edge] 56.0 h exactly at max is caution, not over', lvl(56), 'warn');
  check('[edge] 56.1 h is over max', lvl(56.1), 'over');
  check('[edge] Future-dated entry not counted today', R.windowTotal([{ date: '2026-03-11', hours: 5, crew: ['L'] }], [], 'L', '2026-03-10', 7), 0);
  check('[edge] Other crew hours not counted', R.windowTotal([{ date: '2026-03-10', hours: 5, crew: ['M'] }], [], 'L', '2026-03-10', 7), 0);
  var big = []; for (var bi = 0; bi < 120; bi++) big.push({ date: R.addDays('2026-01-01', bi), hours: 3.5, crew: ['B'] });
  var t0 = Date.now(), fa = R.firstAvailableDate(big, [], 'B', '2026-04-30', 8, S, 180);
  check('[edge] Heavy flyer (3.5 h daily for 120 days): 8 h on 30 Apr is legal (323 of 330 h)', fa, '2026-04-30');
  check('[edge] Availability search under 1 s', (Date.now() - t0) < 1000, true);

  root.FHTestResults = results;
  if (typeof module !== 'undefined' && module.exports) module.exports = results;
})(typeof globalThis !== 'undefined' ? globalThis : this);
