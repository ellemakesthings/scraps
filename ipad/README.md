# Flatlay for iPad

Native shell for the Flatlay Notebook. A SwiftUI app runs the shared web engine full screen in a `WKWebView`. Landscape only, built for the iPad mini (A17 Pro) with Apple Pencil Pro.

- **Engine source:** `../browser` (the `WEB_SRC` build setting). It is copied into the app at build time, so edit the notebook there and rebuild. Nothing gets duplicated here.
- **Why this folder is outside iCloud:** iCloud's xattrs break codesign. The copy step uses `rsync` (no xattrs) and then `xattr -cr`.
- **Fonts:** `Fonts/` holds Google Fonts saved locally (23 MB woff2), so the notebook works offline. The build rewrites the link in `index.html`.

## What the app adds to the notebook

| | How |
| --- | --- |
| **Pencil draws, fingers do everything else** | `pencil.js` (shared engine). Palm rejection while the Pencil is down; hover dot; tilt gives a broader line |
| **Double-tap / squeeze toggles the eraser** | `UIPencilInteraction`. Follows Settings ▸ Apple Pencil; "off" there means off here |
| **Two-finger tap = undo, three = redo** | `pencil.js`. The first finger's press is cancelled, so the tap never turns a page |
| **Cut out a sticker** (the Chrome lasso, for photos) | Sticker sheet ▸ *cut out from a photo* ▸ Photos / Camera / Paste / Files. The photo lies over the desk; draw a loop around anything with the Pencil or a finger. The sticker takes your loop's shape, gets the cream die-cut rim, and flies onto the open sheet. Keep looping; *done* when finished, *another photo* to switch. Dropping an image on the sheet opens it the same way. The lasso is `lasso.js` in the shared engine, so Safari and Chrome get it too (with a file picker)
| **Home + library** | The app opens to home: the desk with your last notebook closed on it, a greeting, its name (tap to rename) and *open · new notebook · library*. The library is a shelf of every notebook as a little cloth cover: tap to open, ⋯ to rename, recolour, duplicate, export or delete. While a book is open, its name sits top-left; tap it for the library (`books.js`, `library.js`) |
| **Pages** | Settings ▸ pages: *+2 pages* after this spread, *remove left / right* (asks first). Everything after shifts with the pages, ink included |
| **Export** | Settings ▸ export: *PDF*, *this spread* (one image), *every page* (images); library ⋯ ▸ export any notebook; sticker sheet ▸ *save as PNGs*. Pages are redrawn from data at 3× (`export.js`). In the app they go to the share sheet (Save to Files, Save Images, AirDrop); in a browser they download (several as a zip) |
| **Disk mirror** | Every IndexedDB write is copied to `Application Support/Mirror`, one file per record (`bridge.js` + `Mirror.swift`). If iOS clears the web view's storage, the next launch restores the notebook. A token in localStorage tells "storage was cleared" apart from "first run" |
| **Backup** | Settings ▸ backup ▸ *save a copy* writes one `Flatlay Notebook <date>.json` to the share sheet (Files, AirDrop). *restore…* picks one, asks first, and keeps the old notebook in `Mirror.previous` |
| **Keyboard** | Text boxes focus inside the tap, so the keyboard always rises. The notebook slides up so the line you're typing stays visible |
| **Launch** | The launch screen uses the default desk colour. After that the app samples your actual desk when you leave, so relaunches don't flash |
| **Audio** | `.ambient` + mix with others: paper sounds play under your music and never stop it. Wakes after calls and backgrounding |
| **Leaving the app** | Flushes the mirror (with a background task) |

## Files

| File | What it does |
| --- | --- |
| `project.yml` | xcodegen spec. Run `xcodegen generate` after changing it. |
| `Flatlay/FlatlayApp.swift` | App entry: full screen, home indicator hidden, audio session |
| `Flatlay/NotebookView.swift` | Web view and its coordinator: messages from JS (with replies), backup UI, keyboard, lifecycle, Pencil gestures |
| `Flatlay/BundleSchemeHandler.swift` | Serves `flatlay://app/…` from the bundle |
| `Flatlay/Mirror.swift` | The on-disk copy of the notebook, export and import |
| `Flatlay/PhotoSource.swift` | The photo source menu and pickers (Photos, Camera, Paste, Files) |
| `Flatlay/bridge.js` | Injected before the notebook: console to Xcode, the mirror, `window.FlatlayApp` API, keyboard lift |
| `FlatlayUITests/SmokeTests.swift` | Drives the real app: open, write, draw, undo, turn, open a photo under the lasso, back up (screenshots attached) |

## Put it on the iPad

1. **Xcode ▸ Settings ▸ Accounts**: sign in with your Apple ID (personal team 949H4P5KYZ).
2. Plug the iPad in with USB-C, unlock it, and tap **Trust**.
3. On the iPad: **Settings ▸ Privacy & Security ▸ Developer Mode** on. The iPad restarts.
4. In Xcode, pick the iPad as the run destination and press ⌘R.
5. The first time only: on the iPad, go to **Settings ▸ General ▸ VPN & Device Management**, trust your developer app, then open Flatlay.

With the free team, the app stops opening after 7 days. Plug in and press ⌘R again to renew it. A paid account ($99/yr) removes the limit and allows TestFlight.

## Tests

```sh
xcodebuild -project Flatlay.xcodeproj -scheme Flatlay \
  -destination 'platform=iOS Simulator,name=iPad mini (A17 Pro)' -resultBundlePath build/Smoke.xcresult test
xcrun xcresulttool export attachments --path build/Smoke.xcresult --output-path build/shots
```

The Simulator has no Apple Pencil, so a finger stands in for it there. Pencil routing (draw, palm, eraser, multi-finger undo) is also tested in Chrome, which can send real `pen` input.

## Debugging on the device

To inspect the notebook live, turn on **Safari ▸ Settings ▸ Advanced ▸ Show features for web developers**. Then use **Develop ▸ [iPad] ▸ Flatlay**. This only works in debug builds.

## Known limits

- **No Safari share extension yet.** Sending images from other apps needs an App Group, which free personal teams can't use. For now: copy an image in Safari, then *cut out ▸ Paste*, or drag it onto the sheet from Slide Over.
- **No haptics.** The iPad mini has no Taptic Engine.
