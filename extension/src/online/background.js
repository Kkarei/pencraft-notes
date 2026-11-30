"use strict";
/* on369 background (online mode): the right-click menu. Chrome/Edge run this as a service worker, Firefox as an event page. */
if(typeof importScripts === "function") importScripts("shared.js");   // Chrome service worker; Firefox lists both files in the manifest

const EXT_MENU_PAGE = "on369-add-page", EXT_MENU_LINK = "on369-add-link";

extApi.runtime.onInstalled.addListener(()=>{
  extApi.contextMenus.removeAll(()=>{
    extApi.contextMenus.create({ id: EXT_MENU_PAGE, title: "Add this page to on369", contexts: ["page"] });
    extApi.contextMenus.create({ id: EXT_MENU_LINK, title: "Add this link to on369", contexts: ["link"] });
  });
});

extApi.contextMenus.onClicked.addListener((info, tab)=>{
  const isLink = info.menuItemId === EXT_MENU_LINK;
  if(!isLink && info.menuItemId !== EXT_MENU_PAGE) return;
  // A link has no known title (on369 names it from the address); a page uses the tab's title.
  const link = isLink ? extCleanLink(info.linkUrl, "") : extCleanLink(info.pageUrl || (tab && tab.url), tab && tab.title);
  if(link) extOpenAdd(link, tab);
});

/* ---------- tab groups ---------- */
const extFromSite = (sender)=>{ try{ return !!sender.url && new URL(sender.url).origin === new URL(EXT_SITE).origin; }catch(e){ return false; } };
const extFromPopup = (sender)=> !!sender.url && sender.url.startsWith(extApi.runtime.getURL(""));
const extPending = extApi.storage.session || extApi.storage.local;        // groups waiting for their on369 tab to finish loading

// Opens every site of a group in the current window: the first one in front, the rest behind it.
async function extOpenGroup(urls, windowId){
  const group = extCleanGroup(urls);
  for(let i = 0; i < group.length; i++){
    await extApi.tabs.create({ url: group[i].url, active: i === 0, ...(windowId ? { windowId } : {}) });
  }
  return group.length;
}
// Opens on369 and hands it the group once the page says it is ready (the page asks with "hello").
async function extSaveGroup(msg){
  const tabs = extCleanGroup(msg.tabs);
  if(!tabs.length) return false;
  const tab = await extApi.tabs.create({ url: EXT_SITE + "/", active: true });
  await extPending.set({ ["pending:" + tab.id]: { name: String(msg.name || "Tab group").slice(0, 60), tabs } });
  return true;
}

extApi.runtime.onMessage.addListener((msg, sender, sendResponse)=>{
  if(!msg || typeof msg !== "object") return;
  if(msg.type === "open-group" && extFromSite(sender)){ extOpenGroup(msg.urls, sender.tab && sender.tab.windowId).then(()=> sendResponse({ ok:true })); return true; }
  if(msg.type === "save-group" && extFromPopup(sender)){ extSaveGroup(msg).then(ok=> sendResponse({ ok })).catch(()=> sendResponse({ ok:false })); return true; }
  if(msg.type === "hello" && extFromSite(sender) && sender.tab){
    const key = "pending:" + sender.tab.id;
    extPending.get(key).then(r=>{ const group = r[key] || null; if(group) extPending.remove(key); sendResponse({ group }); }).catch(()=> sendResponse({ group:null }));
    return true;
  }
});
