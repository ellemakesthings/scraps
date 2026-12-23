# Scraps

**A paper notebook you fill with stickers cut out of anything.**

Scraps is a notebook that sits on a desk. You turn its pages by dragging a corner, and you fill it with stickers you cut out of web pages or your own photos. It runs in Chrome as an extension, in Chrome or Safari as a plain page, and on iPad as a native app with an Apple Pencil. Everything stays on your device.

![Turning a page in Scraps](screenshots/page-turn.gif)

**[Try it in your browser →](https://ellejansick.com/playground/scraps/)** · Code Sketch 001 by [Elle Jansick](https://ellejansick.com)

> Inside the code, Scraps is still called *Flatlay*: the extension is "Flatlay Notebook", the iPad app is "Flatlay", and the database is `flatlay`.

---

## Why it exists

Most digital journals are a text box with a date on it. I wanted the thing I actually miss about paper: the desk, the weight of a page as it turns, the little ritual of cutting something out and pressing it down.

So the rule for this build was **physical fidelity over features.** Every interaction had to feel like the real object first, and only then be useful.

## What it does

| | |
|---|---|
| **Real page turns** | A page is a chain of 40 thin strips that bend as it turns. Drag it, curl a corner, riffle the edge, tap, or use the arrow keys. |
| **Cut stickers out of anything** | Draw a loop around part of a web page (Chrome extension) or a photo (any version). It gets a cream die-cut rim and flies onto a kiss-cut sticker sheet. |
| **Peel and press** | Stickers peel off the sheet along their real outline and press onto the page. Move, rotate, resize, or put them back. |
| **Desk tools** | A pencil for drawing and erasing, a pen for text, and prints in a photo envelope. |
| **Notebooks** | A library shelf of cloth-covered notebooks. Add or remove pages, and export to PDF or images. |
| **Local-first** | Stored in IndexedDB on your device. Nothing goes to a server. The iPad app also mirrors every record to disk and can save and restore a one-file backup. |

![The Scraps desk with the sample notebook, a cutting mat, coffee and a sticker sheet](screenshots/desk.jpg)

## How the tricky parts work

### The page turn is 40 strips, not one plane
A single rotating plane can't bend, which is why most CSS books feel like flipping a door. In Scraps, the turning page is a chain of 40 vertical strips, each a child of the one before, so their small rotations add up into a curve. The bend is weighted along a sine curve, strongest mid-page, and is itself a damped spring driven by how fast the sheet moves: a slow drag stays nearly flat, a flick whips. Each strip is shaded by the angle it faces a fixed light, blended into its neighbours so no seams show. (`browser/notebook.js`: `buildLeaf`, `pose`, `frame`)

### The die-cut rim is the cut-out, stamped 32 times
To make a sticker edge, the cut-out is drawn 32 times around a circle of radius about 3.5% of its short side, which grows its silhouette evenly in every direction. That shape is filled cream (`#fffcf3`), and the original is drawn back on top. Cut-outs under 200 px are upscaled first so the rim isn't stair-stepped. No image library, just a canvas. (`dieCut` in `browser/extension/punch.js`, and a copy in `browser/stickers.js` for photo cut-outs)

### Cutting from any web page
Reading another site's image pixels is usually blocked by the browser. So `punch.js` tries two things. If one `<img>` sits under most of your loop, it tries that image's own pixels at full resolution; a cross-origin image taints the canvas and that attempt fails. Otherwise it hides its overlay (and small floating page chrome like price tags), asks the service worker for `chrome.tabs.captureVisibleTab`, and clips your loop out of the screenshot. It then flood-fills away background colours sampled from the loop's inner edge and drops stray specks, while keeping nearby pieces like the letters of a word. A cross-origin photo is kept as cut, without keying. If almost nothing is left, it tells you instead of saving a blank.

## Architecture

No framework and no build step. `browser/index.html` loads classic scripts in a fixed order, and they share one global scope (`window.notebook`, `window.Flatlay*`).

### File map

| File (in `browser/`) | Role |
|---|---|
| `pencil.js` | Loaded first: Pencil vs finger routing, palm guard, two-finger undo, three-finger redo |
| `books.js`, `library.js` | Notebook list, pages, home screen and library shelf |
| `notebook.js` | Book geometry, the 40-strip leaf, lighting, turn physics, keys and drag |
| `fold.js`, `corner.js` | Fold math (crease = perpendicular bisector of corner to finger); corner curl and edge riffle |
| `extension/db.js` | `FlatlayDB`, the IndexedDB wrapper shared by page and service worker |
| `stickers.js`, `lasso.js`, `place.js` | Sticker sheets; the photo lasso; peel, carry, press, move, rotate, resize |
| `ink.js`, `text.js`, `photos.js` | Pencil strokes; text boxes; the photo-print envelope |
| `desk.js`, `settings.js` | The desk tray (pen, pencil, envelope, stickers, settings); the settings card |
| `export.js` | Redraws pages from data; writes PDF, JPEG, PNG and ZIP |
| `sound.js` | Synthesized paper sounds |
| `pens.js`, `doodles.js`, `mat.js`, `props.js`, `sample.js` | Vector desk art, endpaper pattern, cutting mat, props, first-visit sample spread |
| `extension/sw.js` | MV3 service worker: starts the cutter, screenshots, files stickers, badge |
| `extension/punch.js` | Content script: lasso, capture, background keying, die-cut |

### How a cut sticker reaches the notebook

The notebook page (`chrome-extension://<id>/index.html`) and the service worker share one origin, so they share one IndexedDB. No server, no sync step.

```mermaid
sequenceDiagram
    participant U as You
    participant SW as sw.js
    participant P as punch.js (web page)
    participant DB as IndexedDB flatlay
    participant N as Notebook tab
    U->>SW: icon click or Ctrl+S
    SW->>P: executeScript, then toggle-punch
    U->>P: draw a loop
    P->>SW: capture-viewport
    SW-->>P: captureVisibleTab PNG
    P->>P: clip, key, die-cut
    P->>SW: sticker (PNG data URL)
    SW->>DB: putSticker on the active sheet
    SW->>N: BroadcastChannel flatlay, sticker-added
    N->>DB: reload the sheet and slide it open
```

The toolbar badge shows how many stickers are on your sheets; the notebook sends `stickers-changed` when that changes.

### Data model

IndexedDB `flatlay`, version 4 (`extension/db.js`):

| Store | Holds |
|---|---|
| `stickers` | `{ id, dataUrl, w, h, sheetId, sourceUrl, sourceTitle, sourceImage?, createdAt, ghost? }`; a ghost is the outline left on the backing after a peel |
| `sheets` | `{ id, name, order, color }` |
| `placed` | A sticker or print on a page: `{ id, face, x, y, w, rot, z, aspect, sticker }`, with its own copy of the image |
| `items` | Text boxes (`type: "text"`) and one ink image per page (`type: "ink"`) |
| `photos` | Prints in the envelope: `{ id, dataUrl, w, h, createdAt, groupId }` |
| `meta` | `activeSheet`, photo groups, per-notebook settings |

Stickers, sheets and prints are shared by all notebooks; `placed` and `items` belong to one (ids prefixed `<notebook>/`, except the first notebook, `main`). The notebook list, the open notebook and spread, and the view live in `localStorage`, so the page count is known before the book is built. Pages are 440 x 600 px; a notebook starts with 20.

### Rendering

Between turns there is no leaf in the DOM, just two flat pages. A turn builds the leaf and throws it away when it lands. The page block on each side thickens 1.1 px per leaf as pages cross, and a cast shadow grows and blurs with the sheet's height. Stickers, text and ink render onto each strip, but only within that strip's slice of the page. Ink is baked into one PNG per page, so a page with hundreds of strokes turns like an empty one.

### Input

Pointer Events throughout, with coalesced events for ink and the lasso. Under 720 px wide in portrait, the book shows one page at a time and pans across the spread.

| Input | Does |
|---|---|
| Drag a page | Turns it; past halfway or a flick completes |
| Pinch a corner / drag the outer edge | Corner curl / riffle |
| → ↓ Space, ← ↑ | Next, previous (queued during a turn) |
| V | Desk view or notebook view |
| ⌘Z, ⇧⌘Z (or Ctrl) | Undo, redo ink |
| E | Eraser, while holding the pencil |
| Delete | Remove the selected text, or return the selected sticker |
| Esc | Put the tool down, close the library or cutter |

### Export and sound

`export.js` redraws pages from stored data at 3x, independent of the screen. The PDF is written by hand (PDF 1.4, one JPEG per 440 x 600 pt page), and several files are packed into a ZIP built in JS. iPad exports go to the share sheet; browsers download.

`sound.js` synthesizes every sound from filtered noise with Web Audio; there are no audio files. Rustle follows the sheet's speed. Sound is off by default; turn it on in settings.

## iPad app

![Scraps on iPad: a spread with stickers, the photo lasso, prints, the sticker sheet and the settings card](screenshots/flatlay-ipad.jpg)

A SwiftUI shell runs the same engine full screen in a `WKWebView`. A change in `browser/` shows up on both. (`browser/IPAD_PLAN.md` explains why it's a shell and not a rewrite.)

| Piece | How |
|---|---|
| **Serving** | `BundleSchemeHandler.swift` serves the bundled files at `flatlay://app/…`. A custom scheme is a real origin, unlike `file://`, so IndexedDB and canvas work. It rejects paths outside the bundle's `web/` folder. |
| **Build** | A post-build script in `ipad/project.yml` rsyncs `WEB_SRC` (`../browser`) into the app, minus the extension-only files, copies `ipad/Fonts/` in, points the Google Fonts link at the local copy, and runs `xattr -cr` so codesign doesn't trip on iCloud metadata. |
| **Bridge** | `bridge.js`, injected at document start, forwards the console to Xcode and exposes `window.FlatlayApp`. Its `pickPhoto`, `share` and `backup` post to `NotebookView.swift`, which answers each as a promise; Swift calls back into `flush`, `keyboard` and the Pencil eraser toggle. |
| **Disk mirror** | `bridge.js` wraps IndexedDB writes and `localStorage.setItem`, batches changes for 1.5 s, and sends them to `Mirror.swift`, which keeps one JSON file per record in `Application Support/Mirror`. It flushes again when the app is backgrounded. |
| **Restore** | The mirror and `localStorage` each hold the same random token. If the mirror has records but the tokens differ, iOS cleared web storage: the bridge refills every store from disk and reloads. |
| **Backup** | Settings ▸ backup writes one `Flatlay Notebook <date>.json` to the share sheet. Restore asks first and keeps the old copy in `Mirror.previous`. |
| **Photos** | `PhotoSource.swift` offers Photos, Camera, Paste and Files, scales to 2400 px, and hands a data URL to `lasso.js`. |
| **Pencil** | The Pencil draws, fingers do everything else, and a palm is ignored while the Pencil is down (`pencil.js`). Pressure and tilt shape the line. Double-tap or squeeze toggles the eraser via `UIPencilInteraction`. |
| **Privacy manifest** | No tracking, no collected data. One required-reason API: `UserDefaults` (`CA92.1`), for the desk colour used as the launch background. |

The Xcode project is generated with [xcodegen](https://github.com/yonaskolb/XcodeGen) (iOS 18, iPad only, landscape). `ipad/README.md` has the file-by-file detail.

## Permissions and privacy

| Extension permission | Why |
|---|---|
| `activeTab` | Access to the current tab only after you click the icon or press the shortcut. That is enough to inject the cutter and call `captureVisibleTab`. |
| `scripting` | Injects `extension/punch.js` on demand. There are no always-on content scripts. |

No host permissions. The manifest also declares two keyboard `commands`.

**Nothing you make leaves your device.** There is no server and no analytics. The only network requests are the Google Fonts stylesheet and font files from `fonts.googleapis.com` and `fonts.gstatic.com`; the iPad build bundles the fonts and makes none. Stickers keep the URL and title of the page they came from, stored locally. On iPad, the camera is the only usage description; the photo picker needs no library access.

## Known limitations

- **The extension is Chrome MV3,** built and tested in Chrome. Chrome blocks extensions on `chrome://` pages and the Web Store.
- **Without the extension,** everything works except cutting from web pages.
- **Each copy has its own data.** The extension, the hosted page and the iPad app don't sync. Removing the extension deletes its data, and moving an unpacked extension's folder gives it a new ID and an empty store.
- **No browser backup.** Export gives a PDF or images, not editable data. The iPad app has backup and restore.
- **Screenshot cuts** are limited to the visible window. Images are stored inline as data URLs, so many large photos make a heavy notebook.
- **iPad:** landscape only, iPadOS 18+, 7-day signing on a free Apple ID, no Safari share extension yet, and no Pencil in the simulator.

## Run it

**In Chrome, with stickers (2 minutes):**

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `browser` folder.
3. Pin **Flatlay Notebook** to the toolbar.
4. Set shortcuts at `chrome://extensions/shortcuts`: **⌃S** to cut a sticker, **⌃N** to open the notebook. Use Control, not Command, because Chrome keeps ⌘S and ⌘N for itself.

Then, on any page, press ⌃S and draw a loop around something.

**Without the extension:** serve the folder (`cd browser && python3 -m http.server`) and open `http://localhost:8000/`.

**On iPad:** see [INSTALL.md](INSTALL.md). You'll need Xcode 16+, iPadOS 18+, and a cable. It was built for the iPad mini with Apple Pencil Pro.

## Development

- **No build step.** Edit `browser/` and reload. After changing `manifest.json` or `extension/sw.js`, reload the extension in `chrome://extensions`.
- **Freeze a turn:** `index.html?spread=3` opens a spread; `index.html?k=4&theta=-70&curl=20` holds leaf 4 mid-turn for checking the bend and light.
- **Browser QA:** [`browser/TESTPLAN.md`](browser/TESTPLAN.md) is the plan every interaction was tested against in real Chrome (human-like input at three speeds, frame timing, reload checks). The harness that ran it isn't in this repo.
- **iPad smoke test:** `ipad/FlatlayUITests/SmokeTests.swift` drives the real app through notebook, text, ink, undo, page turn, lasso, pages, export and library, with a screenshot at each step:

  ```sh
  cd ipad
  xcodebuild -project Flatlay.xcodeproj -scheme Flatlay \
    -destination 'platform=iOS Simulator,name=iPad mini (A17 Pro)' \
    -resultBundlePath build/Smoke.xcresult test
  ```

- **Xcode project:** after editing `ipad/project.yml`, run `xcodegen generate` in `ipad/` (`brew install xcodegen` once).

## What's in here

```
browser/        the notebook engine (HTML, CSS, JS, no build step), also an unpacked Chrome extension
  extension/    the sticker cutter: service worker, content script, shared IndexedDB store
ipad/           the SwiftUI shell (Xcode project via xcodegen), UI tests, bundled fonts
screenshots/    the images in this README
INSTALL.md      step-by-step setup for both
```

Built with vanilla JS and CSS 3D transforms (no framework), Chrome MV3, SwiftUI, WebKit and UIPencilInteraction. Textures are from Poly Haven and ambientCG (CC0). Fonts are Google Fonts, bundled in `ipad/Fonts/` for offline use.

## Notes from the build

- [`browser/PLAN.md`](browser/PLAN.md): the tactile roadmap (page curl, peel and press, sound, tape, desk tools)
- [`browser/TESTPLAN.md`](browser/TESTPLAN.md): how every interaction was tested
- [`browser/IPAD_PLAN.md`](browser/IPAD_PLAN.md): why the iPad app is a native shell around a web engine
- [`ipad/README.md`](ipad/README.md): what the iPad app adds, file by file, and its known limits

---

Made by [Elle Jansick](https://ellejansick.com), November 2026, with Claude Code as a build partner. Part of [Code Sketches](https://ellejansick.com/playground/), small things made after hours.
