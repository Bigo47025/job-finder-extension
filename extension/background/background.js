/* Job Finder background (service worker in Chrome/Edge, event page in Firefox). */
'use strict';
const ext = globalThis.browser || globalThis.chrome;
const hasSidePanel = !!(globalThis.chrome && chrome.sidePanel && chrome.sidePanel.open);
const hasSidebar = !!(globalThis.browser && browser.sidebarAction && browser.sidebarAction.open);
const AUTO_ID = 'job-finder-auto-badge';
const MAX_OPEN = 10;
const key = (tabId) => 'tab:' + tabId;

async function setup() {
  try {
    if (hasSidePanel) {
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
      await ext.action.setPopup({ popup: '' });
    } else if (!hasSidebar) {
      // Browsers with neither a side panel nor a sidebar get the same page as a popup.
      await ext.action.setPopup({ popup: 'panel/panel.html?mode=popup' });
    }
  } catch (e) { /* older browsers: keep defaults */ }
  await syncAutoBadge();
}

async function scan(tabId) {
  let result;
  try {
    await ext.scripting.executeScript({ target: { tabId }, files: ['content/extract.js'] });
    const [res] = await ext.scripting.executeScript({
      target: { tabId },
      func: () => globalThis.JobFinderExtract.extractJob(document, location.href),
    });
    result = res && res.result ? res.result : { isJob: false, error: 'Nothing came back from the page.' };
  } catch (e) {
    result = { isJob: false, error: 'This page can’t be read (browser pages and some stores block extensions). Type a job title below instead.' };
  }
  result.tabId = tabId;
  result.scannedAt = Date.now();
  await ext.storage.session.set({ [key(tabId)]: result });
  await setBadge(tabId, result.isJob);
  return result;
}

async function setBadge(tabId, on) {
  try {
    await ext.action.setBadgeText({ tabId, text: on ? 'JOB' : '' });
    if (on) await ext.action.setBadgeBackgroundColor({ tabId, color: '#4f46e5' });
  } catch (e) { /* tab may be gone */ }
}

function openPanelFor(tab) {
  // Must run synchronously inside the user's click, before any await.
  if (hasSidePanel) return chrome.sidePanel.open({ windowId: tab.windowId });
  if (hasSidebar) return browser.sidebarAction.open();
  return Promise.reject(new Error('no panel'));
}

function openPanelWindow(tabId) {
  return ext.windows.create({ url: ext.runtime.getURL('panel/panel.html?mode=window&tab=' + tabId), type: 'popup', width: 440, height: 760 });
}

ext.action.onClicked.addListener((tab) => {
  const opening = openPanelFor(tab);
  if (opening && opening.catch) opening.catch(() => openPanelWindow(tab.id));
  scan(tab.id);
});

ext.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;
  if (msg.type === 'scan') {
    scan(msg.tabId).then(sendResponse);
    return true;
  }
  if (msg.type === 'detected' && sender.tab) {
    const result = Object.assign({}, msg.job, { tabId: sender.tab.id, scannedAt: Date.now() });
    ext.storage.session.set({ [key(sender.tab.id)]: result });
    setBadge(sender.tab.id, !!msg.job.isJob);
    return false;
  }
  if (msg.type === 'badgeOpen' && sender.tab) {
    const tab = sender.tab;
    let opening;
    try { opening = hasSidePanel ? chrome.sidePanel.open({ tabId: tab.id }) : hasSidebar ? browser.sidebarAction.open() : Promise.reject(new Error('none')); }
    catch (e) { opening = Promise.reject(e); }
    Promise.resolve(opening).catch(() => openPanelWindow(tab.id));
    const result = Object.assign({}, msg.job, { tabId: tab.id, scannedAt: Date.now() });
    ext.storage.session.set({ [key(tab.id)]: result });
    return false;
  }
  if (msg.type === 'openTabs' && Array.isArray(msg.urls)) {
    const urls = msg.urls.filter((u) => /^https:\/\//.test(u)).slice(0, MAX_OPEN);
    Promise.all(urls.map((url) => ext.tabs.create({ url, active: false }))).then(() => sendResponse({ opened: urls.length }));
    return true;
  }
  return false;
});

/* Optional automatic badge: only when the user grants specific job sites in Settings. */
async function syncAutoBadge() {
  if (!ext.scripting.registerContentScripts) return;
  const perms = await ext.permissions.getAll();
  const origins = perms.origins || [];
  try { await ext.scripting.unregisterContentScripts({ ids: [AUTO_ID] }); } catch (e) { /* not registered */ }
  if (!origins.length) return;
  try {
    await ext.scripting.registerContentScripts([{ id: AUTO_ID, matches: origins, js: ['content/extract.js', 'content/badge.js'], runAt: 'document_idle' }]);
  } catch (e) { /* ignore bad patterns */ }
}

ext.permissions.onAdded.addListener(syncAutoBadge);
ext.permissions.onRemoved.addListener(syncAutoBadge);
ext.runtime.onInstalled.addListener(setup);
ext.runtime.onStartup.addListener(setup);

ext.tabs.onRemoved.addListener((tabId) => ext.storage.session.remove(key(tabId)));
ext.tabs.onUpdated.addListener((tabId, info) => {
  if (info.url) { ext.storage.session.remove(key(tabId)); setBadge(tabId, false); }
});
