"use strict";
/* on369 background: the right-click menu. Chrome/Edge run this as a service worker, Firefox as an event page. */
if(typeof importScripts === "function") importScripts("shared-queue.js");   // Chrome service worker; Firefox lists both files in the manifest

const EXT_MENU_PAGE = "on369-add-page", EXT_MENU_LINK = "on369-add-link";

extApi.runtime.onInstalled.addListener(()=>{
  extApi.contextMenus.removeAll(()=>{
    extApi.contextMenus.create({ id: EXT_MENU_PAGE, title: "Add this page to on369", contexts: ["page"] });
    extApi.contextMenus.create({ id: EXT_MENU_LINK, title: "Add this link to on369", contexts: ["link"] });
  });
});

// Brief confirmation on the toolbar button (needs no extra permission, unlike notifications).
function extFlashBadge(text, color){
  try{
    extApi.action.setBadgeBackgroundColor({ color });
    extApi.action.setBadgeText({ text });
    setTimeout(()=> extApi.action.setBadgeText({ text: "" }), 2500);
  }catch(e){}
}

extApi.contextMenus.onClicked.addListener(async (info, tab)=>{
  const isLink = info.menuItemId === EXT_MENU_LINK;
  if(!isLink && info.menuItemId !== EXT_MENU_PAGE) return;
  // A link has no known title (on369 names it from the address); a page uses the tab's title.
  const link = isLink ? extCleanLink(info.linkUrl, "") : extCleanLink(info.pageUrl || (tab && tab.url), tab && tab.title);
  if(!link){ extFlashBadge("!", "#c0392b"); return; }
  try{ await extInboxAdd(link); extFlashBadge("\u2713", "#2e7d32"); }
  catch(e){ extFlashBadge("!", "#c0392b"); }
});
