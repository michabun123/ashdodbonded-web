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
index.html              page; %BUILD% becomes the release number (v24)
vite.config.ts          build into the server project, dev proxy, service worker file list
public/                 icons, flags, manifest, theme-init.js (sets the theme before the first paint)
src/
  main.tsx  App.tsx     start, network events, which screen and window is open
  store.ts              all data of the app (zustand) and the text hooks
  actions.ts            everything the app does: sign-in, open, save, count, load, share, offline
  types.ts              data exchanged with the server
  lib/                  form.ts (report as pure functions), sheet.ts, barcode.ts, calc.ts, files.ts, api.ts, theme.ts, outsideClick.ts, packing.ts
  components/           TopBar, Drawer, SheetView, ItemDialog, LoadDialog, ReportForm, LinesTable, Remarks, People,
                        Photos, Mail, Calc, Guide, Admin, Login, ScrollArrows, ui (shared parts)
  i18n/                 he.json, en.json, ru.json — the same keys in all three
  styles/               material.css, sheet.css, app.css
  sw.template.js        service worker
```

## Architecture

- **One number, two documents.** Item N of the Sheet Tally is line N of the Tally Report, and the count is stored only in
  the report line. A tap on a card and a number typed in the table change the same value, so nothing has to be synchronised.
- **Pure form model.** `lib/form.ts` changes the report with plain functions. Easy to test, and no rule lives in a screen.
- **Saving without a button** on the Sheet Tally: 0.5 s after the last tap, one request at a time, so an older count never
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
| In progress | yellow | something counted, or a report without a sheet |
| Counted, not closed | blue | every item complete, report still open |
| Closed | green | report closed |

The Sheet Tally has a green-blue tile, the Tally Report a violet one. The container that is open now has a blue banner and frame.

### Pallets and mixed packages

`AddPackages` (item window) is one table: a row for every package type, with the loose quantity and, for packages on pallets, the
number of pallets and how many are on each. "Add" takes all filled rows at once. Below it the table "Added" lists every entry with a delete button. The rules
are in `lib/packing.ts`. There is no extra table: the count is in the load columns, and what the columns cannot say is written
into the **quantity remark** of the line, so it also prints.

| Added | Loads | Line type | Pallets | Remark |
|---|---|---|---|---|
| 4 pallets | `4` | PAL | 4 | – |
| 3 pallets × 20 cartons, cartons counted | `20, 20, 20` | CTN | 3 | `3 PAL × 20 CTN = 60 CTN` |
| 4 pallets × 20 cartons, pallets counted | `4` | PAL | 4 | `4 PAL × 20 CTN (80 CTN)` |
| 2 bags on a line of another type | `2` | unchanged | +1 (one per load) | `2 BAG` |

Cartons are suggested as the counted unit while they fit into the declared number, otherwise pallets. A pallet number typed by
hand and other text in the remark are never changed. New package types can be added here by administrators.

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
| `PUT /api/v1/tally-reports/{id}` | save counts |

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

**New release:** raise the main number in `package.json` (`24.0.0` → `25.0.0`), build, and commit the result in both projects.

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
