# Flatlay Notebook: iPad App Plan

2026-11-15 · landscape only · Apple Pencil

## The short version

Wrap the notebook we already have in a small native iPad app. A SwiftUI shell runs the existing engine (page turns, stickers, prints, pencil, sound) full screen in a web view, and native code takes over only the things the web does badly on iPad: Pencil feel, the photo library, subject lift for stickers, haptics, and saving from Safari.

Estimate: about 3 to 4 weeks of build time to a TestFlight-quality app.

## Why a shell and not a rewrite

| | Native shell + web engine | Full SwiftUI / Metal rewrite |
| --- | --- | --- |
| Time to first build on the iPad | days | months |
| Page turn, stickers, desk | reused as is | rebuilt from scratch |
| Pencil latency | good; PencilKit layer if needed | best |
| One codebase with the Chrome extension | yes | no |
| Risk | low | high |

The page turn alone took weeks of tuning. Rebuilding it natively buys little you'd see, so the shell wins. If one piece ever feels non-native (most likely the ink), only that piece gets swapped for native code.

## Interaction model on iPad

- **Pencil draws, fingers do everything else.** No need to pick up the pencil tool: Pencil on a page always draws. Fingers turn pages, pull corners, peel and place stickers, drag prints, move text. A resting palm never draws.
- **Pencil double-tap or squeeze** toggles the eraser. The eraser end of a stylus erases where the device reports it.
- **Pressure and tilt** set line weight and softness; **hover** (newer iPads) shows a faint dot where the tip will land.
- **Pen tool** (text boxes) stays a desk object: tap it, then tap a page to type with the on-screen or Magic Keyboard.
- **Landscape only.** Desk view and notebook view both stay; notebook view is the default on iPad since the screen is smaller than a laptop.
- **Gestures:** two-finger tap = undo, three-finger tap = redo (the iPad convention), plus the undo button by the pencil.

## Phases

Notebooks (2026-11-16): home (desk + last notebook + quick actions), library shelf of notebooks (rename, cover, duplicate, export, delete), add / remove pages, export as PDF / spread image / page images / sticker PNGs. `books.js` (registry in localStorage `flatlay.notebooks`; first notebook is `main` and kept its data as is; others scoped `<nb>/<id>` in db.js), `library.js`, `export.js`.

Polish pass (2026-11-16): two-finger undo / three-finger redo; a cancelled touch never turns a page; text boxes focus inside the tap (iOS keyboard) and tap-again edits; tap-to-rename for sheets and print groups; audio wakes from "interrupted"; a disk mirror restores the notebook if iOS clears web storage; keyboard lift; bundled fonts; privacy manifest; UI smoke test target.

Shared engine changes (2026-11-15): `pencil.js` (loaded first: pen routing, palm guard, hover dot, eraser toggle), `ink.js` `penDown` + tilt, `corner.js` lets fingers turn with the pencil in hand once a Pencil has been seen.

### Phase 0: run it in iPad Safari (1 day) · mostly done (in the app instead)
- [x] Storage no longer requires the Chrome extension (every module now checks for IndexedDB, not `chrome.runtime`).
- [ ] Serve the folder on the local network and open it in Safari on the iPad.
- [x] In the iPad mini simulator: IndexedDB works on `flatlay://`, secure context, `getCoalescedEvents` present, 1133×744 @2x.
- [ ] On device: the colour lift (`backdrop-filter`) cost at full screen, Web Audio unlocking on first tap, pointer events from Pencil vs finger, `getCoalescedEvents` support.
- [ ] Fix whatever breaks; note frame rate on device during a page turn and a sticker drag.

### Phase 1: the app shell (2 to 3 days) · done 2026-11-15, now `ipad/` in this repo (xcodegen; see its README)
- [x] Xcode project, SwiftUI app, iPad only, landscape only.
- [x] `WKWebView` loading the bundled files through a custom URL scheme (`flatlay://`), not `file://`, so IndexedDB, fetch and canvas all behave.
- [x] Full screen: status bar and home indicator hidden, no bounce scrolling, no pinch zoom, no text-selection loupe or long-press menus.
- [x] Launch screen in the desk colour so there's no white flash; app icon.
- [x] Fonts bundled (Google Fonts woff2, 23 MB) so it works offline; build script rewrites the link.
- [x] Keep the iCloud-xattr build trap from homebase in mind (build outside iCloud-synced folders). Build from a local (non-iCloud) clone; the build script rsyncs `browser/` in and runs `xattr -cr`.

### Phase 2: Pencil and fingers (2 to 3 days) · done except on-device latency check
- [x] Split input by `pointerType`: `pen` draws, `touch` turns and moves.
- [x] Palm rejection: ignore touches while a Pencil stroke is live.
- [x] Pressure, tilt (`altitudeAngle`, `azimuthAngle`) and hover in the ink engine.
- [x] Native bridge for Pencil double-tap and squeeze (`UIPencilInteraction`) to toggle erase.
- [ ] Measure stroke latency on the iPad mini. If it feels behind the tip, move the drawing layer to PencilKit as a transparent native overlay that hands finished strokes back to the page.

### Phase 3: native superpowers (about a week) · mostly done 2026-11-16
- [x] **Stickers:** Vision subject lift (`VNGenerateForegroundInstanceMaskRequest`), the same as long-pressing a photo in Photos. Replaces the lasso cut-out. Built instead as the Chrome lasso for photos (`lasso.js`, 2026-11-16): "cut out from a photo" → Photos/Camera/Paste/Files → draw a loop → the sticker takes the loop's shape, die-cut rim, onto the active sheet. Subject lift was tried and dropped in favour of the hand-drawn shape.
- [ ] **Saving from the web:** a Safari share extension. Blocked on the free team (no App Groups); copy + Paste covers it for now. Share an image or page and it lands on the active sticker sheet. Replaces the Chrome extension's punch tool.
- [ ] **Prints:** the envelope's file input already opens the iPad photo library / camera in the app (camera permission string added); verify on device, native picker only if it feels off.
- [x] ~~**Haptics:**~~ dropped: no Taptic Engine in iPad mini. soft ticks on page flip, sticker press, pencil down.
- [x] **Drag and drop** from Photos or Safari in Split View straight onto a page.

### Phase 4: your data (2 to 3 days) · done 2026-11-16
- [x] Store the notebook in the app's container (IndexedDB inside the web view, mirrored to files on disk).
- [x] Export and import a whole notebook (one file) for backup.
- [ ] Later, optional: iCloud sync between iPad and Mac.

### Phase 5: getting it on the iPad
- [ ] Free Apple ID: works, but the app expires every 7 days until rebuilt from Xcode.
- [ ] Paid developer account ($99/year): TestFlight, a year of signing, App Store route if ever wanted. **Recommended.**

## One codebase, two targets

The engine files stay shared. The Chrome extension keeps its service worker and punch tool; the iPad app adds its bridges. Each platform's extras check whether they're available, so a polish pass on the notebook improves both.

## Risks

- **Full-screen overlays on iPad GPU.** The grain, vignette and colour lift are cheap on an M5 Pro; on an iPad they need measuring. Fallback: bake the grain into textures.
- **Ink latency in a web view.** Mitigation: the PencilKit overlay in Phase 2.
- **IndexedDB eviction.** iOS can clear web storage under pressure; the disk mirror in Phase 4 protects against it.
- **Memory with many photos.** Prints are stored as large data URLs; may need downscaled thumbnails on the desk.

## Open decisions

- [x] iPad mini (A17 Pro) + Apple Pencil Pro: hover and squeeze in scope. (No Taptic Engine in iPad mini, so haptics = Pencil Pro only.)
- [ ] Paid developer account or weekly re-signing.
- [ ] Default view on iPad: notebook view (recommended) or desk view.
