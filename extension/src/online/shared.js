"use strict";
/* Online mode: the extension is a small companion to the on369 website. It does not replace the new tab and
   holds none of your data. "Add" opens the website's own Add bookmark form with the page filled in; you press Save there. */
const EXT_SITE = "__ON369_SITE__";             // filled in by build.js (default https://on369.top)
const extApi = globalThis.browser || globalThis.chrome;

// A clean { url, title } for an http(s) address, or null for anything else (chrome://, about:, file:, ...).
function extCleanLink(url, title){
  let u;
  try{ u = new URL(String(url || "").trim()); }catch(e){ return null; }
  if(u.protocol !== "http:" && u.protocol !== "https:") return null;
  return { url: u.href, title: String(title || "").replace(/\s+/g, " ").trim().slice(0, 80) };
}
// The website address that opens the Add bookmark form with this link filled in.
function extAddUrl(link){
  return EXT_SITE + "/?url=" + encodeURIComponent(link.url) + (link.title ? "&title=" + encodeURIComponent(link.title) : "");
}
function extOpenAdd(link, afterTab){
  return extApi.tabs.create({ url: extAddUrl(link), active: true, ...(afterTab && typeof afterTab.index === "number" ? { index: afterTab.index + 1 } : {}) });
}
function extOpenSite(){ return extApi.tabs.create({ url: EXT_SITE + "/", active: true }); }

// ---- tab groups ----
const EXT_GROUP_MAX = 40;
// A clean, de-duplicated list of {url, title} (web addresses only, at most 40).
function extCleanGroup(list){
  const seen = new Set(), out = [];
  (Array.isArray(list) ? list : []).forEach(x=>{
    const l = extCleanLink(typeof x === "string" ? x : x && x.url, typeof x === "string" ? "" : x && x.title);
    if(l && !seen.has(l.url) && out.length < EXT_GROUP_MAX){ seen.add(l.url); out.push(l); }
  });
  return out;
}
