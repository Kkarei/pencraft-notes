"use strict";

/* ============ GET THE BROWSER EXTENSION ============
   Settings → More offers the on369 browser extension, with the store link that matches the browser in use.
   Nothing is fetched or tracked: these are plain links.

   TO PUBLISH: paste each store address below once its listing is live. An empty address is never shown, and the
   whole row stays hidden until at least one address is filled in, so nobody is sent to a page that doesn't exist.
   Only https:// addresses are used. */
const EXTENSION_STORES = {
  chrome:  "",     // Chrome Web Store (also the right link for Brave, Opera, Vivaldi)
  edge:    "",     // Microsoft Edge Add-ons
  firefox: ""      // Firefox Add-ons (AMO)
};
const EXTENSION_STORE_NAMES = { chrome:"Chrome Web Store", edge:"Edge Add-ons", firefox:"Firefox Add-ons" };

// Which store fits this browser? null = no extension for it (Safari and phones, for now).
function extensionPromoBrowser(ua = navigator.userAgent){
  if(/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return null;
  if(/Firefox\//.test(ua)) return "firefox";
  if(/Edg\//.test(ua)) return "edge";
  if(/Chrome\/|Chromium\/|OPR\//.test(ua)) return "chrome";
  return null;                                     // Safari: planned for later
}
// Already running as an extension (or in a browser that can't take one)? Then there is nothing to offer.
function extensionPromoApplies(){
  return !/^(chrome|moz|safari-web)-extension:$/.test(location.protocol) && extensionPromoBrowser() !== null;
}

function renderExtensionPromo(){
  const row = document.getElementById("extPromo"), links = document.getElementById("extPromoLinks");
  if(!row || !links) return;
  links.textContent = "";
  const mine = extensionPromoBrowser(), entries = Object.keys(EXTENSION_STORES).map(k=>{
    const u = safeHttp(EXTENSION_STORES[k]);
    return u && /^https:/.test(u) ? { key:k, url:u } : null;
  }).filter(Boolean).sort((a, b)=> (b.key === mine) - (a.key === mine));        // this browser's store first
  row.hidden = !extensionPromoApplies() || !entries.length;
  entries.forEach((e, i)=>{
    if(i) links.appendChild(document.createTextNode(" \u00B7 "));
    const a = document.createElement("a");
    a.href = e.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = EXTENSION_STORE_NAMES[e.key];
    if(e.key === mine) a.className = "ext-promo-mine";
    links.appendChild(a);
  });
}

/* Runs once at startup (see main.js). */
function initServicesExtensionPromo(){ renderExtensionPromo(); }
