# Flatlay Notebook

A flat-lay notebook you flip through (drag, tap or arrow keys), plus a Chrome extension
that punches stickers out of any web page onto a sticker sheet beside it.

## Load the extension

1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and pick this folder (`flatlay-notebook`).
3. Pin **Flatlay Notebook** to the toolbar if you like.

## Use it

- **Punch a sticker:** on any page, click the extension icon or press **⌃S** (Control+S),
  then draw a loop around anything. Esc stops.
- **Open the notebook:** **⌃N** (Control+N), the "open notebook" link in the toast,
  or click the icon on a page it can't run on (like a new tab).
- The sticker sheet lies on the desk at the right; click its tab to slide it out.
  New stickers slide it out on their own.

Stickers are stored locally in the extension (IndexedDB). Nothing leaves your machine.
Opening `index.html` directly as a file still works for flipping, just without stickers.

Textures: Poly Haven `book_pattern`, `black_walnut_veneer_02` and ambientCG `Paper002` (all CC0).
