/* In-app user guide. Plain HTML so it can be edited on GitHub. */
window.FHGuide = `
<h2>Guide</h2>
<p class="sub">How to set up and use the Flight Hours Tracker. Tap a topic to jump to it.</p>

<nav class="panel toc" aria-label="Guide contents">
  <h3>Contents</h3>
  <ol>
    <li><a href="#" data-guide="g-start">Getting started</a></li>
    <li><a href="#" data-guide="g-concepts">Key ideas: Zulu, Julian days and rolling windows</a></li>
    <li><a href="#" data-guide="g-status">Status: crew limits at a glance</a></li>
    <li><a href="#" data-guide="g-mission">Mission: plan a sortie and crew rest</a></li>
    <li><a href="#" data-guide="g-log">Log: add or fix flight hours</a></li>
    <li><a href="#" data-guide="g-avail">Availability: who can fly, and when</a></li>
    <li><a href="#" data-guide="g-reports">Reports</a></li>
    <li><a href="#" data-guide="g-settings">Settings: time, limits and crew</a></li>
    <li><a href="#" data-guide="g-data">Backup, import and export</a></li>
    <li><a href="#" data-guide="g-share">Sharing data with your crew lead</a></li>
    <li><a href="#" data-guide="g-updates">Updates and troubleshooting</a></li>
    <li><a href="#" data-guide="g-limits">Limits of this app</a></li>
  </ol>
</nav>

<section class="panel guide" id="g-start">
  <h3>1. Getting started</h3>
  <h4>Install on your phone</h4>
  <ul>
    <li><b>Android (Chrome):</b> open the app link, tap the menu (three dots), then <b>Install app</b>.</li>
    <li><b>iPhone (Safari):</b> open the link, tap <b>Share</b>, then <b>Add to Home Screen</b>.</li>
  </ul>
  <p>Once installed, the app works with no signal. Open it from the home-screen icon, not a browser tab, so your data stays in one place.</p>
  <h4>First-time setup (about 5 minutes)</h4>
  <ol>
    <li><b>Settings &gt; Time:</b> pick your default GMT offset from the list (for example UTC-5 for US Eastern in winter).</li>
    <li><b>Settings &gt; Flying hour limits:</b> confirm the 7, 30 and 90-day maximums and the caution buffer match current guidance, and update the source note.</li>
    <li><b>Settings &gt; Crew:</b> add each crew member by nickname. Use nicknames only, never real names.</li>
    <li><b>Load history</b> so the 30 and 90-day totals start correct: import a CSV (see <a href="#" data-guide="g-data">Backup, import and export</a>) or add past days on the <b>Log</b> tab.</li>
    <li><b>Export a backup</b> once you are set up.</li>
  </ol>
  <p class="muted">Tried the sample data? Erase it first: <b>Settings &gt; Reset &gt; Erase all data</b>.</p>
</section>

<section class="panel guide" id="g-concepts">
  <h3>2. Key ideas</h3>
  <h4>Zulu and local time</h4>
  <p>All times are entered and stored in Zulu (UTC), and <b>every calculation uses Zulu</b>: flight hours, crew rest and the 7/30/90-day totals. Local times are for reading only.</p>
  <p>On the Mission screen each leg has its own departure and arrival <b>station offset</b>, so a US to Australia leg shows Show time in US local time and crew rest end in Australian local time. Every local time carries its label, for example <b>UTC+10</b>. The top bar clock uses the default offset in Settings.</p>
  <h4>Julian (day-of-year) entry</h4>
  <p>Dates are entered as the year, the 3-digit day of the year, and for times a 4-digit Zulu time. Example: <b>2026 · 023 · 1300 Z</b> is 23 Jan 2026 at 1300Z. The calendar date and local time appear under the boxes as you type, so you can check it. Tap <b>Now</b> to fill in the current Zulu day and time. If the date is more than 60 days ahead or about a year back, the line under the boxes says <b>check the year</b>; around New Year, pick the right year from the year box.</p>
  <h4>Rolling windows</h4>
  <p>The 7-day total is the hours flown today plus the previous 6 Zulu days. The 30 and 90-day totals work the same way. Hours drop out automatically as days pass.</p>
  <p>Hours count on the <b>Zulu day of takeoff</b>, even if the flight lands after midnight Zulu. Entries dated after today are not counted until their day arrives.</p>
  <h4>Status colours</h4>
  <table class="gtable"><tbody>
    <tr><td><span class="badge ok">Clear</span></td><td>Below the caution level in every window.</td></tr>
    <tr><td><span class="badge warn">Caution</span></td><td>Within the caution buffer (default 10 h) of a maximum, or exactly at it. Still legal.</td></tr>
    <tr><td><span class="badge over">Over max</span></td><td>Above a maximum in at least one window.</td></tr>
  </tbody></table>
  <h4>Crew rest</h4>
  <p>Crew rest ends a set number of hours (default 16.5) after the <b>last arrival</b> of the mission.</p>
</section>

<section class="panel guide" id="g-status">
  <h3>3. Status</h3>
  <p>The home screen. Each active crew member has a card with three gauges:</p>
  <ul>
    <li>The bar fills toward the maximum; the thin mark is where caution starts.</li>
    <li>The numbers show hours flown, the maximum, and hours left (or hours over).</li>
    <li>Cards are sorted with anyone over max first, then caution, then clear.</li>
  </ul>
  <p>Banners at the top tell you when crew rest is in progress, when a backup is due, and when some log entries are dated after today.</p>
</section>

<section class="panel guide" id="g-mission">
  <h3>4. Mission</h3>
  <ol>
    <li><b>Select the crew</b> flying the mission.</li>
    <li><b>Enter Leg 1:</b> departure (takeoff) and arrival, each as day of year and Zulu time.</li>
    <li><b>Set the station offsets</b> beside Departure and Arrival (for example UTC-5 for the US East Coast in winter, UTC+10 for Brisbane). Pick the offset in effect that day, including daylight saving. Each new leg starts with the previous arrival's offset, and the leg header shows both, for example <b>Leg 2 · UTC+10 to UTC-5</b>, so a missed change stands out.</li>
    <li>For more stops, tap <b>Add leg</b> (up to the maximum set in Settings, default 4).</li>
    <li>Read the <b>Timeline</b>: Alert, Show, Stations, each departure and arrival, ground time between legs, flight time per leg, and <b>Crew rest ends</b> (in red). Zulu is large; local is underneath.</li>
    <li>Check the <b>Limit check</b>. It shows each crew member's status if they fly this mission.</li>
    <li>After the mission is flown, tap <b>Post … h to log</b>. Wait for the message <b>"Posted to the log"</b>. The hours then count in Status and Reports, and the mission is saved for the Mission record report.</li>
  </ol>
  <p>Leg times are checked: an arrival before its departure, or a departure before the previous arrival, is shown in red and the mission cannot be posted.</p>
  <p>If you change a mission after posting it, the button becomes <b>Update log entry</b>. Tapping it replaces the earlier entry, so the hours are never counted twice. If other hours already exist that day for the same crew, you get the same <b>Possible duplicate</b> warning as on the Log tab.</p>
  <p>Tap <b>Clear mission</b> (tap twice to confirm) to start the next one. Clearing does not remove anything already posted.</p>
</section>

<section class="panel guide" id="g-log">
  <h3>5. Log</h3>
  <p>Every flight hour the app counts is in the log. Missions you post appear here automatically. Use the log to:</p>
  <ul>
    <li><b>Add a missed day:</b> enter the Zulu day, the hours, the crew who flew, and an optional note, then tap <b>Add entry</b>.</li>
    <li><b>Fix an entry:</b> tap <b>Edit</b>, change it, then <b>Save changes</b>.</li>
    <li><b>Remove an entry:</b> tap <b>Delete</b> twice. Deleting a posted mission's entry also removes it from the Mission record report.</li>
    <li><b>Filter</b> the list to one crew member with the drop-down.</li>
  </ul>
  <h4>Duplicate warning</h4>
  <p>If a crew member already has hours on the same Zulu day, the app shows <b>Possible duplicate</b> in amber and the button changes to <b>Add anyway</b>. Check the list first. Tap again only if it really was a second sortie that day; otherwise leave it and nothing is added.</p>
</section>

<section class="panel guide" id="g-avail">
  <h3>6. Availability</h3>
  <p>Answers "can this crew fly a planned sortie?"</p>
  <ol>
    <li>Enter the planned Zulu day and the planned flight hours.</li>
    <li>For each crew member you see their status if they fly that day, and their <b>first legal date</b>: the earliest day (searching 180 days ahead) when the flight keeps every window at or under its maximum.</li>
  </ol>
</section>

<section class="panel guide" id="g-reports">
  <h3>7. Reports</h3>
  <p>Every report starts with a <b>Needs attention</b> list naming crew at caution or over a limit. Their rows are shaded amber (caution) or red (over max).</p>
  <table class="gtable"><thead><tr><th>Report</th><th>Shows</th><th>Choose</th></tr></thead><tbody>
    <tr><td><b>Crew summary</b></td><td>7/30/90-day totals, least hours remaining and status per crew member</td><td>As-of day</td></tr>
    <tr><td><b>Flight history</b></td><td>Every log entry, with each crew member's totals after that flight, and period totals</td><td>From and to days, crew</td></tr>
    <tr><td><b>Mission record</b></td><td>Posted missions: takeoff, show, legs, flight hours, last arrival, crew rest end, crew status</td><td>From and to days, crew</td></tr>
  </tbody></table>
  <ul>
    <li><b>Export CSV</b> saves the report for Excel.</li>
    <li><b>Print / Save PDF</b> opens the phone's print screen; choose <b>Save as PDF</b> to keep a copy.</li>
  </ul>
  <p class="muted">Mission record lists only missions posted with the Post to log button. Hours added on the Log tab appear in Flight history.</p>
</section>

<section class="panel guide" id="g-settings">
  <h3>8. Settings</h3>
  <ul>
    <li><b>Time:</b> default GMT offset, used for the top-bar clock and as the starting offset for new missions. Change it when you move time zones or when daylight saving starts or ends. The app does not change it for you.</li>
    <li><b>Mission timing:</b> minutes before takeoff for Alert (default 225), Show (60) and Stations (45); crew rest hours after last arrival (16.5); maximum legs (4).</li>
    <li><b>Flying hour limits:</b> the window length in days and maximum hours for each window, the caution buffer, and a note of where the limits come from. Update these when guidance changes.</li>
    <li><b>Crew:</b> rename, mark inactive (hidden from Status and planning but history kept), or remove (tap twice; this also deletes their hours).</li>
  </ul>
  <p>Changes save immediately.</p>
</section>

<section class="panel guide" id="g-data">
  <h3>9. Backup, import and export</h3>
  <p><b>Your data lives only on this phone.</b> It is not sent anywhere. If the phone is lost or the app's storage is cleared, the data is gone unless you have a backup.</p>
  <h4>Back up (weekly)</h4>
  <p>Two one-tap buttons appear on the Status screen, in Settings, and after you post a mission when a backup is due:</p>
  <ul>
    <li><b>Back up now</b> saves a dated file (for example <code>flight-hours-backup-2026-12-02-0019Z.json</code>) to the phone's Downloads folder.</li>
    <li><b>Share backup</b> opens the phone's share menu so you can send the file to Google Drive, OneDrive or email. The shared copy ends in <code>.txt</code> (Android only shares certain file types); it imports exactly like the .json file. <b>Use this at least weekly</b>: a copy in Downloads is lost if the phone is lost.</li>
  </ul>
  <p>The Status screen shows when you last backed up and reminds you after 7 days. Phones do not allow apps like this to back up silently, so each backup takes one tap.</p>
  <h4>Restore or move to a new phone</h4>
  <p>Install the app on the new phone, then <b>Settings &gt; Backup and import</b>, choose the backup file (.json or the shared .txt) and tap <b>Replace all data</b>. Restoring <b>replaces</b> everything on that phone.</p>
  <h4>Import history from Excel (CSV)</h4>
  <p>Save a sheet as CSV with one of these header rows. Imports <b>add</b> to your data; exact duplicates are skipped and new nicknames are added to the crew list.</p>
  <table class="gtable"><thead><tr><th>Type</th><th>Header row</th><th>Example row</th></tr></thead><tbody>
    <tr><td>Daily hours (best)</td><td><code>date,crew,hours,note</code></td><td><code>2026-11-28,Viper,4.5,</code></td></tr>
    <tr><td>Totals only</td><td><code>asof,crew,7day,30day,90day</code></td><td><code>2026-11-20,Viper,10,40,120</code></td></tr>
  </tbody></table>
  <p>Dates can be <code>YYYY-MM-DD</code>, <code>YYYY-DDD</code> (Julian) or <code>MM/DD/YYYY</code>. Totals-only history counts in full until its as-of date leaves each window, so it can overstate hours for a while; daily hours are more accurate.</p>
  <h4>Export the log for Excel</h4>
  <p><b>Export log (CSV for Excel)</b> gives one row per crew member per entry.</p>
</section>

<section class="panel guide" id="g-share">
  <h3>10. Sharing data with your crew lead</h3>
  <p>Each phone's copy of the app is separate. Nothing is shared or synced; your hours are only on your phone until you send them. To combine a crew's hours on one phone (usually the crew lead's):</p>
  <ol>
    <li><b>Agree on nicknames first.</b> Everyone must use exactly the same nickname for each person (for example <b>Viper</b> on every phone). Imports match crew by nickname, ignoring capitals. A different spelling, such as <b>Viper2</b>, is treated as a new person and their hours are split.</li>
    <li><b>Members send the CSV, not the backup.</b> In <b>Settings &gt; Backup and import</b>, tap <b>Export log (CSV for Excel)</b>, then send the file from Downloads by email or text. Do <b>not</b> send the JSON backup: importing a backup <b>replaces everything</b> on the lead's phone.</li>
    <li><b>The lead imports each CSV.</b> In <b>Settings &gt; Backup and import</b>, choose the file, check the summary (row count and any new crew names), and tap <b>Add to my data</b>. Repeat for each member's file.</li>
  </ol>
  <p>Importing only <b>adds</b> hours. An entry already on the lead's phone with the same crew member, Zulu day and hours is skipped, so re-importing a file is safe. If the same flight was logged with different hours on two phones, both are kept: check the Log tab and delete the wrong one.</p>
  <p class="muted">Only flight hours transfer. Missions, crew rest and settings stay on each phone. If the summary lists a new crew name you did not expect, tap <b>Cancel</b> and fix the nickname first.</p>
</section>

<section class="panel guide" id="g-updates">
  <h3>11. Updates and troubleshooting</h3>
  <ul>
    <li><b>Getting updates:</b> open the app while online. When a new version is ready the app reloads itself. If not, swipe it closed from recent apps and reopen. The version is shown at the bottom of Settings.</li>
    <li><b>Totals look wrong:</b> check the Log tab for the entry, its Zulu day and the crew selected. Entries dated after today do not count yet.</li>
    <li><b>Local times look wrong:</b> on a mission, check each leg's station offsets (and daylight saving). Elsewhere, check the default offset in Settings. Zulu times are always right.</li>
    <li><b>A download does nothing:</b> under Backup and import, open "Backup text" and copy it into a file.</li>
    <li><b>Never clear the app's storage</b> in phone settings unless you have a backup; it erases all data.</li>
  </ul>
</section>

<section class="panel guide" id="g-limits">
  <h3>12. Limits of this app</h3>
  <ul>
    <li>A planning aid only. Official flight records and AFMAN 11-202 guidance govern.</li>
    <li>Duty-day limits are not tracked.</li>
    <li>One person per phone; there is no automatic sync between phones. To combine crew hours, see <a href="#" data-guide="g-share">Sharing data with your crew lead</a>.</li>
  </ul>
</section>
`;
