"use strict";
/* Toolbar popup (online mode): add the current page to on369, or just open on369. Both open the website in a new tab. */
const popupAdd = document.getElementById("add"), popupOpen = document.getElementById("open"),
      popupMsg = document.getElementById("msg"), popupPage = document.getElementById("page");
let popupTab = null;

function popupSay(text, err){ popupMsg.textContent = text; popupMsg.className = err ? "err" : ""; }

// Opens on369's Add bookmark form for this page (title and address filled in; you press Save there).
async function popupAddTab(tab){
  const link = extCleanLink(tab && tab.url, tab && tab.title);
  if(!link){ popupSay("This kind of page can't be added. Open a normal web page first.", true); return; }
  await extOpenAdd(link, tab);
  window.close();
}

extApi.tabs.query({ active: true, currentWindow: true }).then(tabs=>{
  popupTab = tabs && tabs[0];
  const link = extCleanLink(popupTab && popupTab.url, popupTab && popupTab.title);
  if(link){ popupPage.textContent = link.title || link.url; popupPage.title = link.url; popupAdd.focus(); }
  else{ popupAdd.disabled = true; popupSay("Open a normal web page to add it. You can still open on369.", true); }
}).catch(()=>{ popupAdd.disabled = true; popupSay("Couldn't read this tab.", true); });

popupAdd.addEventListener("click", ()=> popupAddTab(popupTab));
popupOpen.addEventListener("click", async ()=>{ await extOpenSite(); window.close(); });

/* ---------- save the open tabs as a group ---------- */
const popupSave = document.getElementById("saveTabs"), popupBox = document.getElementById("tabsBox"), popupList = document.getElementById("tablist");

// on369's own page (the home screen) isn't worth saving into a group
function popupIsOn369(u){
  try{ const a = new URL(u), b = new URL(EXT_SITE); return a.origin === b.origin && (a.pathname === "/" || a.pathname === "/index.html"); }
  catch(e){ return false; }
}
// Fills the list with this window's web tabs, all ticked. (The popup needs the "tabs" permission to read their titles and addresses.)
async function popupLoadTabs(){
  const tabs = (await extApi.tabs.query({ currentWindow: true })).map(t=> extCleanLink(t.url, t.title)).filter(Boolean)
    .filter(l=> !popupIsOn369(l.url));                                   // not on369 itself
  popupList.textContent = "";
  extCleanGroup(tabs).forEach(l=>{
    const row = document.createElement("label"), box = document.createElement("input"), text = document.createElement("span");
    box.type = "checkbox"; box.checked = true; box.value = l.url; box.dataset.title = l.title;
    text.textContent = l.title || l.url; row.title = l.url; row.append(box, text); popupList.appendChild(row);
  });
  if(!popupList.children.length){ popupList.textContent = "No web tabs are open in this window."; document.getElementById("gsave").disabled = true; }
  popupBox.hidden = false;
}
popupSave.addEventListener("click", ()=>{
  // request() must run straight from the click; the browser shows its own permission prompt the first time
  extApi.permissions.request({ permissions: ["tabs"] }).then(ok=>{
    if(!ok){ popupSay("Without that permission the tabs can't be listed.", true); return; }
    return popupLoadTabs();
  }).catch(()=> popupSay("Couldn't read your tabs.", true));
});
document.getElementById("gsave").addEventListener("click", async ()=>{
  const tabs = [...popupList.querySelectorAll("input:checked")].map(b=> ({ url: b.value, title: b.dataset.title }));
  if(!tabs.length){ popupSay("Tick at least one tab.", true); return; }
  const r = await extApi.runtime.sendMessage({ type:"save-group", name: document.getElementById("gname").value, tabs });
  if(r && r.ok) window.close(); else popupSay("Couldn't save the group.", true);
});
