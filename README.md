# 001 · Notebook

A flat-lay paper notebook that lives on your desk. You flip it by dragging a page corner, tapping or using the arrow keys, and you fill it with stickers you cut out of anything.

![Flatlay on iPad](screenshots/flatlay-ipad.jpg)

## What it does

- **Real page turns.** Each page is a chain of 40 thin strips that bend while it turns. Grab a corner to curl it back, or riffle the fore-edge.
- **Cut stickers out of anything.** Draw a loop around part of a web page (Chrome) or a photo (iPad). It snaps to the subject, gets a cream die-cut rim and flies onto a kiss-cut sticker sheet.
- **Peel and press.** Stickers peel off the sheet from their real outline and press onto the page. You can move, rotate and resize them, and put them back.
- **Desk tools.** A pencil for drawing and erasing, a pen for text boxes, and prints in a photo envelope.
- **Notebooks.** A home screen, a library shelf of cloth-covered notebooks, adding and removing pages, and export to PDF or images.
- **Local-first.** Everything is stored on your device in IndexedDB, and nothing goes to a server. The iPad app also mirrors to disk and does JSON backups.

## What's in here

| Folder | What it is |
| --- | --- |
| `browser/` | The notebook engine (HTML/CSS/JS, no build step). The folder is also an unpacked Chrome extension, which adds the sticker cutter. |
| `ipad/` | A native SwiftUI shell (Xcode project) that runs the same engine in a `WKWebView`, with Apple Pencil, the photo library, Vision subject lift and a disk mirror. |
| `screenshots/` | Press shot. |
| `INSTALL.md` | How to run each version. |

There is one engine for both. The iPad build copies `browser/` into the app at build time, so any change in `browser/` shows up on both.

## Stack

Vanilla JS and CSS 3D transforms (no framework), plus Chrome MV3 for the extension. The iPad app uses SwiftUI, WebKit, Vision and UIPencilInteraction, with xcodegen for the project file.

Textures come from Poly Haven and ambientCG (CC0). Fonts are Google Fonts, bundled in `ipad/Fonts/` for offline use.

## Notes inside

- `browser/PLAN.md`: the tactile roadmap (page curl, peel and press, sound, tape, desk tools)
- `browser/TESTPLAN.md`: how every interaction was tested
- `browser/IPAD_PLAN.md`: why it's a native shell around a web engine and not a rewrite
- `ipad/README.md`: what the iPad app adds, file by file, and its known limits

Built November 2026.
