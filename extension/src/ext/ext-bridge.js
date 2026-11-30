"use strict";
/* ============ EXTENSION GLUE (extension build only) ============
   Loaded after main.js by the extension build; the website never loads this file. It does two things:
   1. Files links from the toolbar popup / right-click menu (the inbox in shared-queue.js) as bookmarks.
   2. Switches off Google sign-in for cloud backup, which cannot return to an extension page. */

// ---- 2. Cloud sign-in: say clearly why it is unavailable (the Cloud Backup window shows the message). ----
cloudSignInGoogle = function(){
  throw new Error("Cloud backup sign-in isn't available in the browser extension yet. Use Export / Import backup, or sign in on the on369 website.");
};

// ---- 1. Inbox -> bookmarks ----
function extAppReady(){
  return typeof state !== "undefined" && state && Array.isArray(state.icons) && typeof render === "function"
    && !!document.querySelector("#gridLayer .icon, #gridLayer .widget, #webtop .board-widget, #lockScreen")
    && !(typeof Store !== "undefined" && Store.isBlocked && Store.isBlocked());   // never write while saving is switched off
}
function extPrivateLocked(){
  try{ return typeof webtopNeedsUnlock === "function" && !!webtopNeedsUnlock(state.activeWebtop); }catch(e){ return false; }
}

let extRetryTimer = null;
function extRetryLater(){ if(!extRetryTimer) extRetryTimer = setTimeout(()=>{ extRetryTimer = null; extDrainInbox(); }, 1500); }

async function extDrainInbox(){
  if(!extAppReady() || extPrivateLocked()){ extRetryLater(); return; }       // wait for loading / for the PIN
  await navigator.locks.request("on369-inbox", async ()=>{                   // two open on369 tabs must not both file the same link
    const got = await extApi.storage.local.get(EXT_INBOX_KEY);
    const list = Array.isArray(got[EXT_INBOX_KEY]) ? got[EXT_INBOX_KEY] : [];
    if(!list.length) return;
    let added = 0;
    list.forEach(entry=>{
      const link = extCleanLink(entry && entry.url, entry && entry.title);
      if(!link) return;
      const slot = nextFreeSlot(null);
      const item = createItem("bookmark", {
        label: link.title || domainLabel(link.url), url: link.url, color: COLORS[0], x: slot.x, y: slot.y, parentId: null,
        metadata: link.title ? {} : { autoLabel: true }
      });
      item.space = state.activeWebtop;
      state.icons.push(item); added++;
    });
    if(added){ save(); render(); }
    await extApi.storage.local.remove(EXT_INBOX_KEY);                        // emptied only after the items are in the app
    if(added) showAppBanner("extadded", added === 1 ? "Added to on369." : "Added " + added + " links to on369.", [], 3500);
  });
}

extApi.storage.onChanged.addListener((changes, area)=>{ if(area === "local" && changes[EXT_INBOX_KEY]) extDrainInbox(); });
document.addEventListener("visibilitychange", ()=>{ if(!document.hidden) extDrainInbox(); });
extDrainInbox();
