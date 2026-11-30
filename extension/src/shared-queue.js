"use strict";
/* Shared by the background script and the popup (plain script, no modules).
   Adding a page never writes on369's own database from here: the link is put in a small "inbox" in
   extension storage, and on369 (the new-tab page) files it as a bookmark the moment it is open. */
const EXT_INBOX_KEY = "on369.inbox";
const extApi = globalThis.browser || globalThis.chrome;

// Returns a clean { url, title } for an http(s) address, or null for anything else (chrome://, about:, file:, ...).
function extCleanLink(url, title){
  let u;
  try{ u = new URL(String(url || "").trim()); }catch(e){ return null; }
  if(u.protocol !== "http:" && u.protocol !== "https:") return null;
  return { url: u.href, title: String(title || "").replace(/\s+/g, " ").trim().slice(0, 80) };
}

// Writers and the reader (ext-bridge.js) take the same lock, so a link added while on369 is emptying the inbox can't be lost.
async function extInboxAdd(link){
  await navigator.locks.request("on369-inbox", async ()=>{
    const got = await extApi.storage.local.get(EXT_INBOX_KEY);
    const list = Array.isArray(got[EXT_INBOX_KEY]) ? got[EXT_INBOX_KEY] : [];
    list.push({ url: link.url, title: link.title, at: Date.now() });
    await extApi.storage.local.set({ [EXT_INBOX_KEY]: list.slice(-200) });
  });
}
