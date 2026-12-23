# Install guide

## Get it

```sh
git clone https://github.com/ellemakesthings/scraps.git
```

Or just try it in your browser first: **https://ellejansick.com/playground/scraps/**

## Browser (Chrome)

You need Google Chrome. There's nothing to install or build.

### Option A: as a Chrome extension (full version, with stickers)

1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and pick the `scraps/browser` folder.
3. Pin **Flatlay Notebook** to the toolbar (puzzle-piece icon, then the pin).
4. Set the shortcuts at `chrome://extensions/shortcuts`:
   - **Punch out a sticker:** ⌃S (Control+S)
   - **Open the notebook:** ⌃N (Control+N)

   Use Control, not Command. Chrome keeps ⌘S and ⌘N for Save Page and New Window, so extension shortcuts on those keys never fire.

**Use it:**
- **Cut a sticker:** on any web page, click the extension icon (or press ⌃S), then draw a loop around something. Press Esc to stop.
- **Open the notebook:** press ⌃N, click "open notebook" in the toast, or click the icon on a new tab.
- **Sticker sheet:** it sits on the right edge of the desk. Click its tab to slide it out, then drag stickers onto a page.

Your notebook is stored inside this copy of the extension. If you remove the extension, the data goes with it. Chrome also gives an unpacked extension a new ID (and an empty store) if you move its folder, so pick a home for it first. Settings ▸ export saves your pages as a PDF or images; the browser version has no restorable backup yet.

### Option B: without the extension

Serve the folder and open it in Chrome or Safari:

```sh
cd scraps/browser
python3 -m http.server
```

Then visit `http://localhost:8000/`. Everything works except cutting stickers from web pages: page turns, the pencil and pen, prints, and cutting stickers from your own photos (sticker sheet ▸ *cut out from a photo*). Your notebook is saved in that browser for that address.

## iPad

What you need: a Mac with **Xcode 16+**, an iPad on **iPadOS 18+** and a USB-C cable. An Apple Pencil is optional but recommended. It was built for the iPad mini (A17 Pro) with Apple Pencil Pro.

### 1. Keep it out of iCloud

iCloud Drive tags files in a way that makes Xcode's code signing fail. Clone the repo somewhere local (not Desktop or Documents if those sync to iCloud), or clear the tags:

```sh
xattr -cr scraps
```

The app needs `browser/` next to `ipad/`, so keep the whole repo together.

### 2. Open and sign

1. Open `scraps/ipad/Flatlay.xcodeproj`.
2. In **Xcode ▸ Settings ▸ Accounts**, sign in with your Apple ID.
3. Under the **Flatlay** target ▸ **Signing & Capabilities**, choose your team. If Xcode says the bundle ID is taken, change `com.elle.flatlaynotebook` to anything unique.

### 3. Put it on the iPad

1. Plug in the iPad, unlock it, and tap **Trust**.
2. On the iPad, turn on **Settings ▸ Privacy & Security ▸ Developer Mode**. The iPad restarts.
3. In Xcode, pick the iPad as the run destination and press **⌘R**.
4. First time only: on the iPad, go to **Settings ▸ General ▸ VPN & Device Management**, trust your developer app, then open **Flatlay**.

With a free Apple ID, the app stops opening after **7 days**. Plug in and press ⌘R again to renew it. Your notebook data stays. A paid developer account ($99/yr) removes the limit and allows TestFlight.

**Use it:** the Pencil draws, and fingers turn pages, peel stickers and move things. Double-tap or squeeze the Pencil to switch to the eraser. Two-finger tap undoes and three-finger tap redoes. To make stickers, open the sticker sheet ▸ *cut out from a photo*, then loop around anything.

### Simulator (no iPad needed)

Pick any iPad simulator in Xcode and press ⌘R. There's no Pencil in the simulator, so a finger (the mouse) stands in for it. There's no camera either, so *Camera* doesn't appear in the photo menu.

### If you change the project settings

`ipad/project.yml` is the source of truth for the Xcode project. After editing it, run `brew install xcodegen` (once), then `xcodegen generate` from the `ipad` folder.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| The shortcut does nothing in Chrome | It's probably on ⌘S or ⌘N. Change it to ⌃S / ⌃N at `chrome://extensions/shortcuts`. |
| The cutter won't start on a page | Chrome blocks extensions on `chrome://` pages and the Web Store. Try a normal site. |
| Xcode says "resource fork, Finder information, or similar detritus not allowed" | The folder is in iCloud Drive (like Desktop or Documents). Move it somewhere local and run `xattr -cr scraps`. |
| Xcode says "notebook not found at WEB_SRC" | `browser/` has to sit next to `ipad/`. Keep the whole repo together. |
| The app won't open after a week | The free signing expired. Plug in and press ⌘R. |
