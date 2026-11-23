// Service worker: starts the punch tool, takes the screenshot the lasso needs,
// files finished stickers into the shared store, and tells open notebooks.
importScripts("db.js");

const NOTEBOOK_URL = chrome.runtime.getURL("index.html");
const channel = new BroadcastChannel("flatlay");

const unpunchable = url => !url || /^(chrome|chrome-extension|edge|about|devtools|view-source):/.test(url) || url.startsWith("https://chromewebstore.google.com");

const NOTICE_TEXT = { cantpunch: "chrome doesn't let extensions cut from that page. try control+s on a regular website." };
async function openNotebook(notice) {
  const tabs = await chrome.tabs.query({ url: NOTEBOOK_URL + "*" });
  if (tabs.length) {
    await chrome.tabs.update(tabs[0].id, { active: true });
    await chrome.windows.update(tabs[0].windowId, { focused: true });
    if (notice) setTimeout(() => channel.postMessage({ kind: "notice", text: NOTICE_TEXT[notice] }), 250);
  } else {
    await chrome.tabs.create({ url: NOTEBOOK_URL + (notice ? "?notice=" + notice : "") });
  }
}

async function startPunch(tab) {
  if (!tab?.id || unpunchable(tab.url)) return openNotebook(tab?.id && !tab.url?.startsWith(NOTEBOOK_URL) ? "cantpunch" : null);   // say why, instead of silently switching
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["extension/punch.js"] });
    await chrome.tabs.sendMessage(tab.id, { kind: "toggle-punch" });
  } catch (err) {
    console.warn("[flatlay] could not start the punch tool on this page", err);
  }
}

async function refreshBadge() {
  const n = await FlatlayDB.count();
  await chrome.action.setBadgeText({ text: n ? String(Math.min(n, 99)) : "" });
  await chrome.action.setBadgeBackgroundColor({ color: "#db3a26" });
}

chrome.action.onClicked.addListener(startPunch);
chrome.commands.onCommand.addListener(async command => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (command === "punch") startPunch(tab);
  if (command === "open-notebook") openNotebook(null);
});
chrome.runtime.onInstalled.addListener(refreshBadge);
chrome.runtime.onStartup.addListener(refreshBadge);

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    if (msg.kind === "capture-viewport") {
      try { reply({ ok: true, dataUrl: await chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: "png" }) }); }
      catch (err) { reply({ ok: false, error: String(err) }); }
    } else if (msg.kind === "sticker") {
      try {
        const sheets = await FlatlayDB.sheets(), active = await FlatlayDB.getMeta("activeSheet");
        const sheet = sheets.find(s => s.id === active) || sheets[0];   // lands on the sheet you last opened
        msg.sticker.sheetId = sheet.id;
        await FlatlayDB.putSticker(msg.sticker);
        channel.postMessage({ kind: "sticker-added", id: msg.sticker.id, sheetId: sheet.id });
        await refreshBadge();
        reply({ ok: true, sheet: sheet.name });
      } catch (err) {
        reply({ ok: false, error: String(err) });   // the page shows this, it never pretends it landed
      }
    } else if (msg.kind === "open-notebook") {
      await openNotebook(null); reply({ ok: true });
    } else if (msg.kind === "stickers-changed") {
      await refreshBadge(); reply({ ok: true });
    }
  })();
  return true;
});
