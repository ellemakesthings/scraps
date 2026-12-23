# Scraps

**A paper notebook you fill with stickers cut out of anything.**

Scraps is a notebook that sits on a desk. You turn its pages by dragging a corner, and you fill it with stickers you cut out of web pages or your own photos. It runs in Chrome, and it runs on iPad with an Apple Pencil. Everything stays on your device.

![Turning a page in Scraps](screenshots/page-turn.gif)

**[Try it in your browser →](https://ellejansick.com/playground/scraps/)** · Code Sketch 001 by [Elle Jansick](https://ellejansick.com)

---

## Why it exists

Most digital journals are a text box with a date on it. I wanted the thing I actually miss about paper: the desk, the weight of a page as it turns, the little ritual of cutting something out and pressing it down.

So the rule for this build was **physical fidelity over features.** Every interaction had to feel like the real object first, and only then be useful.

## What it does

| | |
|---|---|
| **Real page turns** | A page is a chain of 40 thin strips that bend as it turns. Grab a corner to curl it back, tap, or use the arrow keys. |
| **Cut stickers out of anything** | Draw a loop around part of a web page (Chrome) or a photo (iPad). It snaps to the subject, gets a cream die-cut rim, and flies onto a kiss-cut sticker sheet. |
| **Peel and press** | Stickers peel off the sheet along their real outline and press onto the page. Move, rotate, resize, or put them back. |
| **Desk tools** | A pencil for drawing and erasing, a pen for text, and prints in a photo envelope. |
| **Notebooks** | A library shelf of cloth-covered notebooks. Add or remove pages, and export to PDF or images. |
| **Local-first** | Stored in IndexedDB on your device. Nothing goes to a server. The iPad app also mirrors to disk and keeps JSON backups. |

![The Scraps desk with the sample notebook, a cutting mat, coffee and a sticker sheet](screenshots/desk.jpg)

## How the tricky parts work

### The page turn is 40 strips, not one plane
A single rotating plane can't bend, which is why most CSS books feel like flipping a door. In Scraps, the turning page is a chain of 40 vertical strips. Each strip is a child of the one before it and rotates a little more, so the angles add up into a curve. The bend is weighted along a sine curve, so it's strongest in the middle of the page, and each strip's front and back are shaded by its angle so the curl catches light. (`browser/notebook.js`)

### The die-cut rim is the cut-out, stamped 32 times
To make a sticker edge, the cut-out is drawn 32 times in a small circle around itself, which grows its silhouette evenly in every direction. That shape is filled cream, and the original is drawn back on top. Tiny cut-outs are upscaled first so the rim doesn't come out stair-stepped. No image library, just a canvas. (`browser/extension/punch.js`)

### Cutting from any web page
Copying pixels from another site's images usually gets blocked by the browser. So the extension doesn't copy the image. It hides its own overlay, asks Chrome for a screenshot of the visible tab, and cuts your loop out of that. Then it removes the background and keeps the largest connected shape. If nothing is left worth a sticker, it tells you instead of saving a blank. (`browser/extension/sw.js`, `punch.js`)

### One engine, two apps
The iPad app is a native SwiftUI shell around the same web engine, running in a `WKWebView`. It adds what only the iPad can do: Apple Pencil input, the photo library, Vision subject lift for cutting stickers out of photos, and a mirror to disk. A change in `browser/` shows up on both. (`browser/IPAD_PLAN.md` explains why it's a shell and not a rewrite.)

## Run it

**In Chrome, with stickers (2 minutes):**

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `browser` folder.
3. Pin **Flatlay Notebook** to the toolbar.
4. Set shortcuts at `chrome://extensions/shortcuts`: **⌃S** to cut a sticker, **⌃N** to open the notebook. Use Control, not Command, because Chrome keeps ⌘S and ⌘N for itself.

Then, on any page, press ⌃S and draw a loop around something.

**Just to flip through:** open `browser/index.html`. Page turns and the desk work; stickers need the extension.

**On iPad:** see [INSTALL.md](INSTALL.md). You'll need Xcode 16+, iPadOS 18+, and a cable. It was built for the iPad mini with Apple Pencil Pro.

## What's in here

```
browser/      the notebook engine (HTML, CSS, JS, no build step), also an unpacked Chrome extension
  extension/  the sticker cutter: lasso, capture, die-cut, and the IndexedDB store
ipad/         the SwiftUI shell (Xcode project via xcodegen) with Pencil, Photos and Vision
screenshots/  the images in this README
INSTALL.md    step-by-step setup for both
```

Built with vanilla JS and CSS 3D transforms (no framework), Chrome MV3, SwiftUI, WebKit, Vision and UIPencilInteraction. Textures are from Poly Haven and ambientCG (CC0). Fonts are Google Fonts, bundled in `ipad/Fonts/` for offline use.

## Notes from the build

- `browser/PLAN.md`: the tactile roadmap (page curl, peel and press, sound, tape, desk tools)
- `browser/TESTPLAN.md`: how every interaction was tested
- `browser/IPAD_PLAN.md`: why the iPad app is a native shell around a web engine
- `ipad/README.md`: what the iPad app adds, file by file, and its known limits

---

Made by [Elle Jansick](https://ellejansick.com), November 2026, with Claude Code as a build partner. Part of [Code Sketches](https://ellejansick.com/playground/), small things made after hours.
