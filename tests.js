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

  root.FHTestResults = results;
  if (typeof module !== 'undefined' && module.exports) module.exports = results;
})(typeof globalThis !== 'undefined' ? globalThis : this);
