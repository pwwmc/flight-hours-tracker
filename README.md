# Flight Hours Tracker

Offline phone app (PWA) for tracking crew flying hours against 7/30/90-day limits and crew rest. All data stays on the device.

## Files
| File | Purpose |
| --- | --- |
| `index.html` | Page layout and styles |
| `app.js` | Screens, storage (IndexedDB), import/export |
| `rules.js` | Calculation engine (time conversion, rest, rolling totals, availability) |
| `guide.js` | In-app Guide text (plain HTML) |
| `qa/e2e.js` | Automated end-to-end check of every screen (developer use) |
| `tests.js`, `tests.html` | Worked examples; open `tests.html` to see pass/fail |
| `sw.js` | Offline cache. Bump `VERSION` after any change so phones update |
| `manifest.webmanifest`, `icon*` | Home-screen install |

## Publish on GitHub Pages
1. Create a public repository and upload these files to the root.
2. Settings > Pages > Deploy from branch > `main` / root.
3. Open the URL on the phone, then Share > Add to Home Screen (iPhone, Safari) or menu > Install app (Android, Chrome).

## Updating
Edit files on GitHub, change `VERSION` in `sw.js` and `APP_VERSION` in `app.js`, commit. Phones fetch the new version when the app is opened online and reload into it automatically. Settings shows the app version.

## Data
Stored only in the phone's browser storage. Export a JSON backup regularly (Settings > Backup). Clearing browser data or deleting the home-screen app erases it.

Planning aid only. Official flight records and AFMAN 11-202 guidance govern.
