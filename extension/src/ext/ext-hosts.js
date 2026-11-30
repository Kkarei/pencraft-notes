"use strict";
/* ============ OPTIONAL SITE ACCESS (extension build only) ============
   Two features get better when the person allows it, and both keep working exactly as on the website when they don't:
   - Link checker: reads each site's real HTTP status (so a missing page, 404/410, shows as not reachable).
     Needs access to the sites the bookmarks point at, so it asks for "all sites" once, from a button in the Link checker.
   - Headlines: fetches a feed directly instead of through rss2json.com. Asks for ONE site (the feed's own address),
     from a button in that tile's settings.
   Nothing is requested at install. Browsers show their own permission prompt when a button is pressed. */

const EXT_ALL_SITES = ["https://*/*", "http://*/*"];
let extAccessAll = false;

async function extHasOrigins(origins){
  try{ return !!(await extApi.permissions.contains({ origins })); }catch(e){ return false; }
}
async function extRefreshAccess(){ extAccessAll = await extHasOrigins(EXT_ALL_SITES); }

// ---------- Link checker ----------
const extOrigLcProbe = lcProbe;
lcProbe = async function(url){
  if(!extAccessAll || !/^https?:/i.test(url)) return extOrigLcProbe(url);     // no access: the website's own check
  const ctrl = new AbortController(), timer = setTimeout(()=> ctrl.abort(), LC_TIMEOUT_MS);
  try{
    const base = { cache:"no-store", redirect:"follow", referrerPolicy:"no-referrer", credentials:"omit", signal: ctrl.signal };
    let r = await fetch(url, { ...base, method:"HEAD" });
    if([404, 405, 410, 501].includes(r.status)){                                // some servers answer HEAD badly: confirm with GET
      r = await fetch(url, { ...base, method:"GET" });
      if(r.body) r.body.cancel().catch(()=>{});
    }
    return (r.status === 404 || r.status === 410) ? "down" : "ok";              // any other answer (even 401/403/5xx) means the site is there
  }catch(e){ return ctrl.signal.aborted ? "slow" : "down"; }
  finally{ clearTimeout(timer); }
};
Object.defineProperty(LC_STATUS.down, "label", { configurable:true, get: ()=> extAccessAll ? "Not reachable, or page not found" : "Not reachable" });

function extAccessBox(){
  const box = document.createElement("div"); box.className = "ext-access cloud-note"; return box;
}
function extFillLinkBox(box){
  box.textContent = "";
  const p = document.createElement("span"), b = document.createElement("button");
  b.type = "button"; b.className = "btn";
  if(extAccessAll){
    p.textContent = "Real status codes are on: pages that return \u201Cnot found\u201D (404 or 410) now count as not reachable. on369 only reads the status; nothing is sent anywhere except to the sites you already bookmarked. ";
    b.textContent = "Turn off";
    b.addEventListener("click", ()=>{ extApi.permissions.remove({ origins: EXT_ALL_SITES }).then(extRefreshAccess); });
  }else{
    p.textContent = "Optional: let on369 read each site's real status code, so missing pages are found too. This asks your browser for access to websites; on369 only reads the status. ";
    b.textContent = "Check real status codes\u2026";
    b.addEventListener("click", ()=>{                                            // request() must run straight from the click
      extApi.permissions.request({ origins: EXT_ALL_SITES }).then(g=>{ extAccessAll = !!g; extRefreshAllBoxes(); });
    });
  }
  box.append(p, b);
}
function extRefreshAllBoxes(){ document.querySelectorAll(".ext-access.ext-lc").forEach(extFillLinkBox); }

function extDecorateLinkChecker(root){
  if(root.querySelector(".ext-access")) return;
  const box = extAccessBox(); box.classList.add("ext-lc"); extFillLinkBox(box);
  const note = root.querySelector(":scope > p.cloud-note");
  if(note) note.after(box); else root.prepend(box);
}
// The Link checker redraws its whole window often, so (re)attach the box whenever it is missing.
new MutationObserver(()=>{ document.querySelectorAll(".lc-app").forEach(extDecorateLinkChecker); })
  .observe(document.body, { childList:true, subtree:true });

// ---------- Headlines ----------
function extFeedOf(tile){ return safeHttp(tile.p.custom) || safeHttp(tile.p.feed) || HEADLINE_FEEDS[0][0]; }
const extOrigOpenTileSettings = openTileSettings;
openTileSettings = function(w, tile, x, y, opts){
  extOrigOpenTileSettings(w, tile, x, y, opts);
  if(!tile || tile.type !== "headlines") return;
  const pop = document.querySelector(".widget-pop");
  const note = pop && [...pop.querySelectorAll(".cloud-note")].find(n=> /^Headlines come/.test(n.textContent));
  if(!note) return;
  const box = extAccessBox(), msg = document.createElement("span"), b = document.createElement("button");
  b.type = "button"; b.className = "btn"; box.append(msg, b); note.after(box);
  const draw = async ()=>{
    let origin; try{ origin = new URL(extFeedOf(tile)).origin; }catch(e){ box.remove(); return; }
    const on = extAccessAll || await extHasOrigins([origin + "/*"]);
    b.onclick = null;
    if(on){ msg.textContent = "Direct access is on for " + new URL(origin).host + ". The feed address isn't sent to rss2json.com. "; b.textContent = "Turn off"; b.disabled = extAccessAll; b.hidden = extAccessAll;
      b.onclick = ()=>{ extApi.permissions.remove({ origins: [origin + "/*"] }).then(draw); }; }
    else{ msg.textContent = "Optional: let on369 read this feed directly (access to " + new URL(origin).host + " only), instead of sending its address to rss2json.com. ";
      b.textContent = "Allow direct access"; b.disabled = false; b.hidden = false;
      b.onclick = ()=>{                                                           // request() must run straight from the click
        const o = new URL(extFeedOf(tile)).origin;
        extApi.permissions.request({ origins: [o + "/*"] }).then(g=>{ if(g){ headlineCache.delete(extFeedOf(tile)); render(); } draw(); });
      }; }
  };
  draw();
};

extApi.permissions.onAdded.addListener(()=>{ extRefreshAccess().then(extRefreshAllBoxes); });
extApi.permissions.onRemoved.addListener(()=>{ extRefreshAccess().then(extRefreshAllBoxes); });
extRefreshAccess();
