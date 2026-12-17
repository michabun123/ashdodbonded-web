# ashdod-bonded-web — React frontend of the cargo terminal system

Screens for a bonded cargo warehouse: load the papers of a container (**Sheet Tally**), count the goods with one tap per
load, and get the **Tally Report** that replaces the paper form. Hebrew, English and Russian; phone, tablet and computer;
works without network. The server is the project next door, [`ashdod-bonded`](../ashdod-bonded/README.md).

Live: https://ashdodbonded.mnjlabs.com

## Tech stack

| Area | Choice |
|---|---|
| UI | React 19, TypeScript 5.9 (strict) |
| State | zustand (one store) |
| Build | Vite 8 |
| Tests | vitest, testing-library, jsdom |
| Look | hand-written Material Design 3 CSS, light and dark |
| PWA | own service worker, file list written at build time |

## Project structure

```
index.html              page; %BUILD% becomes the release number (v28)
vite.config.ts          build into the server project, dev proxy, service worker file list
public/                 icons, flags, manifest, theme-init.js (sets the theme before the first paint)
src/
  main.tsx  App.tsx     start, network events, which screen and window is open
  store.ts              all data of the app (zustand) and the text hooks
  actions.ts            everything the app does: sign-in, open, save, count, load, share, offline
  types.ts              data exchanged with the server
  lib/                  form.ts (report as pure functions), sheet.ts, barcode.ts, calc.ts, files.ts, api.ts, theme.ts, outsideClick.ts, packing.ts
  components/           TopBar, Drawer, SheetView, Loads, ItemDialog, AddLoadDialog, DamageField, ApproveDialog, LabelsDialog, FinishDialog, IssueDialog, RecognizeDialog, LoadDialog, ReportForm, LinesTable, Remarks, People,
                        Photos, Mail, Calc, Guide, Admin, Login, ScrollArrows, ui (shared parts)
  i18n/                 he.json, en.json, ru.json — the same keys in all three
  styles/               material.css, sheet.css, app.css
  sw.template.js        service worker
```

## Architecture

- **One number, two documents.** Item N of the Sheet Tally is line N of the Tally Report, and the count is stored only in
  the report line. A tap on a card and a number typed in the table change the same value, so nothing has to be synchronised.
- **Pure form model.** `lib/form.ts` changes the report with plain functions. Easy to test, and no rule lives in a screen.
- **Saving without a button** on the Sheet Tally, and in the line table of a Tally Report that has a Sheet Tally: 0.5 s after the last tap, one request at a time, so an older count never
  overwrites a newer one. Without network the count stays on the device (`sclad.outbox.<user>`) and is sent later.
- **One address, one release.** `npm run build` writes into `ashdod-bonded/src/main/resources/static`. No CORS, the sign-in
  cookie stays on one site, and the server's content security policy (no inline scripts) applies.
- **Floating header:** always visible at the top while the page scrolls, on phone and computer (`position: sticky`).
- **Popups** (language, account, icon picker) close through `lib/outsideClick.ts`. Do not close on *any* document click: with a real
  tap React shows the popup before that same tap reaches the document, so it would close at once.

### Side list: state of a container

`reportState` in `lib/sheet.ts` decides the colour; a word and an icon always go with it.

| State | Colour | When |
|---|---|---|
| Not started | red | nothing counted |
| In progress | yellow | something counted, an item waits for approval, or a report without a sheet |
| Completed | green, check mark | every item complete and approved, report still open; or a report without a sheet that was completed |
| Closed | green, lock | report with a sheet closed |

The open container is computed on the device (`liveProgress`), so colour, words and numbers change with every count; the other
containers come from the server's list.

The Sheet Tally has a green-blue tile, the Tally Report a violet one. The container that is open now has a blue banner and frame.

### The item follows the Tally Report

Counting is done in the Tally Report. Every filled load column of line N is one row under item N of the Sheet Tally
(`Loads`, rules in `lib/packing.ts`). Nothing is copied: both screens draw the same form, so a changed or emptied cell
changes or removes its row.

| In the Tally Report | Under the item | Count |
|---|---|---|
| PAL: `1` | pallet icon, Pallet, 1 | 1 |
| CTN: `32`, `34` | Pallet 1 · 32 Carton; Pallet 2 · 34 Carton | 66 |
| CASE, CAGE, CRADLE, DRUM | their own icon and name | as typed |
| no type chosen (tap on a card) | Load 1, Load 2 … | as typed |

- A card shows the last four loads, the item window all of them with a delete button and "Count in the Tally Report",
  which opens the line and the window for its next load.
- The count is compared with the declared number as it is. 66 cartons against 4 declared packages is "Too many".
- The pallet number follows the count: cartons are one pallet per load, every other piece is a pallet place of its own (`standsAlone` in
  `lib/packing.ts`). A number typed by hand stays. Reports without a Sheet Tally keep one pallet per load, only PAL lines count each one.
  `refreshPallets` corrects open reports counted before version 30, except lines that are already printed or approved.
- **Approval:** 0.9 s after the last change `askApproval` opens `ApproveDialog` for every item that has just become complete; several
  wait in `store.approving`. The pause is needed because "3" may be the beginning of "32", and no button has the focus, so an
  Enter typed after the number approves nothing. "Approve" turns the item green, "Not yet" leaves it at *waiting for approval*.
  Any other count of the line removes the approval (`setCount`). An approved line and card are light green.
  A line that is not started has a red number and a red hourglass badge next to its total, like its card; the row itself stays plain.
- **Taps on a card:** `useTaps` (`ui.tsx`) waits 280 ms for a second tap: one opens the item, two call `showInReport`, which scrolls to
  the line and marks it. The keyboard opens the item at once.
- **Which item is this:** `RecognizeDialog` sends one photo and lists up to 3 suggestions; shown only when `settings.sheetReading` is true.
- **Damage remarks:** `DamageField` (report and item window) offers `directory.damages`; the text rules are in `lib/damages.ts`. `damageText` gives the text in the chosen language, `isDamage` knows it in all three; in Settings the chosen language is the first column. The list is
  `position: fixed`, because the table and the item window scroll. `addDamage` keeps a typed one for everybody. The list is saved on the device for work offline.
- **Labels:** `ApproveDialog` enables the approval only when `Line.labelsPrinted` equals the count. `LabelsDialog` draws one ticket per
  pallet (`labelsOf` in `lib/packing.ts`, `keepLabels` drops them when their number changes) and lets the worker correct the number of pallets, with a random barcode (simulation, at most 200 drawn); "Print" records it and closes the window.
- **Close with condition** (state `partial`): the same `ApproveDialog` in yellow for an item in state *started*; the button works only with labels and a reason
  (`finishPartially`). The item stays yellow and `ContactManager` asks to contact the work manager, with the name from the report.
- **All counted:** `countRest` opens the approval popup at once.
- **Complete by mistake:** when an item becomes complete, in any way, its state before is kept in `rollbacks` and on the device (`sclad.rollbacks`,
  the newest 20 reports). `RollbackButton` (popup, card, item window) restores count, pallets, labels and "closed with a condition" while the complete
  count is unchanged. Completed on another device: `rollbackLoad` removes the last load.
- **Report without a sheet tally:** `completeReport` saves and closes it (green), `reopenReport` opens it again (yellow). With a sheet tally there is "Close tally" instead, which is final.
- **Mistaken approval:** on an approved item, or one closed with a condition, the same button calls `rollbackApproval`: the item is open again, count,
  labels and note stay. It depends only on the saved state, so it works after a reload; the message after the approval has Undo too. Not in a closed report.
- **Card <-> line:** a double tap on a card opens its report line (`showInReport`), a double click on a line opens its card (`showInSheet`),
  except on buttons, the package type and filled fields, where a double click selects the value.
- **Finishing:** after the last item `itemFinished` opens `FinishDialog`; `finishTally` closes the report and then sends it to the
  office, so a failed e-mail is repeated without closing again. The address is changed in `Admin` (`OfficeEmail`).
- **Problem:** `IssueButton` opens `IssueDialog` (note required, `PhotoBox` for camera or gallery). `saveIssue` sets `Line.issue`, which
  wins over every other state in `stateOf`: light orange line and card, no approval popup. `solveIssue` clears it and, if the count is
  complete, the approval popup comes back. Photos are uploaded at once, also when the window is then cancelled.
- **"+"** (`openAddLoad`) opens `AddLoadDialog` for every package type: type of the package, how many packages, Add. For PAL, CAGE and
  CRADLE 1 is filled in; for the rest the number of the last load is only offered, never written by itself. `addLoadInReport`
  writes the number into the next free cell, which blinks; the message has Undo.
- **Rows of ten:** every line has its own `counts`, always whole rows of `Form.lane` (10) cells. `inLanes` adds a row when no cell is
  free and removes empty ones. The table draws a further `<tr>` and spans the other cells over it; on a phone
  (`PHONE` in `store.ts`) the line stays one card with more cells.
- **Notes:** `Line.note`, edited in the last column of the table and in the item window, shown on the card.
- Reports of v24 may have parts such as `3 PAL × 20 CTN (60 CTN)` in the quantity remark. They are still read, so those loads
  keep their type; new ones are not written. New package types are added in Admin.

### A new employee from the report

`People` offers two ways to take a name that is not in the directory: for this report only (Enter), or as an employee with the role
of that field (`addEmployee` → `POST /api/v1/employees/from-report`). A name taken as free text keeps a green person button for doing it later.

### Photos, removing and duplicates

- `PhotoBox` (camera or pictures from the device) is used twice: for the container itself (photo without a line number, on the
  Sheet Tally page) and for one item (in its window). All photos also appear in the report and in its PDF / Word file.
- The bin in the side list deletes a container with its documents, counts and photos. Closed reports have no bin: the server refuses (409).
- Before creating, `findOpenReport` looks for the same container among the open reports and offers to open that one instead.

### Loading a Sheet Tally

While no report is open, a blue card on top of the page (`StartCard` in `App.tsx`) opens this window; the same button is in the side menu.

1. The two sample pages are already chosen, on every device: they come from the server. "Save the files to this device"
   puts them on the phone.
2. Own files replace them: up to 10 at once — photos (JPEG, PNG, and WebP / HEIC where the browser can open them), PDF,
   Excel, Word, CSV, text; 8 MB each. Photos are turned upright and shrunk on the device.
3. **Read and fill in** sends them to the server and fills the form. The clerk checks, corrects and creates.
4. Typing, or pasting rows from Excel, works without any file.

HEIC photos open in Safari; Chrome and Edge usually cannot decode them. An iPhone normally sends JPEG when a photo is chosen in the browser.

## API used

Full reference with examples: [`ashdod-bonded/README.md`](../ashdod-bonded/README.md#api-reference). Main calls:

| Call | Used for |
|---|---|
| `POST /api/auth/login`, `GET /api/auth/me` | session cookie; `XSRF-TOKEN` cookie is sent back as `X-XSRF-TOKEN` |
| `GET /api/v1/sheets/samples/{1,2}` | the two sample pages |
| `POST /api/v1/sheets/readings` → `GET …/{id}` | read files; asked again every 1.2 s until `DONE` or `FAILED` |
| `POST /api/v1/sheets` | create both documents |
| `PUT /api/v1/tally-reports/{id}` | save counts, notes and approvals |
| `POST /api/v1/employees/from-report` | `{"fullName":"Igor Levin","reportField":"FORKLIFT_OPERATORS"}` → 201, the employee |

```
POST /api/v1/sheets/readings      multipart: file (one or more), sha256 (one per file)
202 {"id":"17d7…","status":"READING","sheet":null,"error":null}
```

## Database

None here. On the device (localStorage): `sclad.lang`, `sclad.theme`, `sclad.settings`, `sclad.directory`,
`sclad.mailContacts`, `sclad.me`, `sclad.outbox.<user>`.

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `API_URL` | `http://localhost:8082` | server behind the dev proxy |
| `OUT_DIR` | the server's `static` folder, or `dist` when it is not there | build target |

## Running locally

```powershell
npm install
```
```powershell
npm run dev
```

Start the server first (port 8082, see its README), then open http://localhost:5174.

| Command | |
|---|---|
| `npm run typecheck` | types |
| `npm test` | tests |
| `npm run build` | type check, tests, build into the server project |

**New release:** raise the main number in `package.json` (`28.0.0` → `29.0.0`), build, and commit the result in both projects.

## Docker

No image of its own: the files are part of the server's image. `ashdod-bonded/deploy/aws/deploy.sh` builds this project first.

## Troubleshooting

| Problem | Reason and fix |
|---|---|
| `HTTP 502` on the sign-in page (dev) | the server on 8082 is not running or still starting |
| "Automatic reading … not connected yet" | the server runs with `SHEET_READER=off`; only the known sample files are filled in |
| A photo "could not be read" | the browser cannot open this format (often HEIC); use JPEG |
| Old screens after a release | press "Reload" in the message, or close and open the app |
| Icons show as words | Google Fonts not reachable and not saved yet; open the app once with network |
| `BuildVersionTest` fails in the server | run `npm run build` again and commit the whole `static` folder |
