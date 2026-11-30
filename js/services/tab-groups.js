"use strict";

/* ============ TAB GROUPS ============
   A tab group is a normal bookmark that carries a list of sites (item.metadata.group = [{ url, title }]).
   Clicking it opens every site at once, so you don't reopen each tab when you pick a project back up.
   - With the on369 browser extension, the extension opens the tabs (a website alone can't: browsers block extra pop-up tabs).
   - Without it, a small window lists the sites with an "Open all" button.
   The extension can also SAVE your open tabs as a group. It talks to this page through window messages (never through the web
   address), and the page only listens to messages from itself. */
const TAB_GROUP_MAX = 40;

function tabGroupOf(item){
  const g = item && item.type === "bookmark" && item.metadata && item.metadata.group;
  return Array.isArray(g) && g.length ? g : null;
}
// Keeps only real web addresses, no repeats, at most TAB_GROUP_MAX, with short single-line titles.
function tabGroupClean(list){
  const seen = new Set(), out = [];
  (list || []).forEach(x=>{
    const raw = typeof x === "string" ? x : x && x.url, u = safeHttp(/^[a-z][a-z0-9+.-]*:/i.test(String(raw || "").trim()) ? String(raw).trim() : "https://" + String(raw || "").trim());
    if(!u || seen.has(u) || out.length >= TAB_GROUP_MAX) return;
    seen.add(u); out.push({ url: u, title: String((x && x.title) || "").replace(/\s+/g, " ").trim().slice(0, 80) });
  });
  return out;
}
function tabGroupFromText(text, known){
  const titles = new Map((known || []).map(g=> [g.url, g.title]));
  return tabGroupClean(String(text || "").split(/\r?\n/).map(l=> l.trim()).filter(Boolean)).map(g=> ({ url: g.url, title: titles.get(g.url) || "" }));
}
const extensionPresent = ()=> document.documentElement.getAttribute("data-on369-ext") === "1";

const TAB_GROUP_SVG = (c)=> `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><rect x="3" y="8" width="18" height="12" rx="2"></rect><path d="M3 8h6l1.5-3H17l1 3"></path><path d="M7 13h10"></path></svg>`;
function tabGroupGlyphHTML(item){
  const n = tabGroupOf(item).length;
  return `<div class="glyph-wrap"><div class="icon-glyph" style="background:${item.color}22;border-color:${item.color}55">${TAB_GROUP_SVG(item.color)}</div><span class="count-badge">${n}</span></div>`;
}

/* ---------- opening ---------- */
function openTabGroup(item){
  const g = tabGroupOf(item); if(!g) return;
  if(extensionPresent()){ window.postMessage({ source:"on369-page", type:"open-group", urls: g.map(x=> x.url) }, location.origin); return; }
  tabGroupDialog(item.label, g);
}
function tabGroupBox(titleText){
  const back = document.createElement("div"); back.className = "cloud-modal-back"; back.dataset.tabGroupDialog = "1";
  const box = document.createElement("div"); box.className = "cloud-modal"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", titleText);
  back.appendChild(box); back.addEventListener("mousedown", (e)=>{ if(e.target === back) back.remove(); });
  document.body.appendChild(back);
  return { back, box };
}
function tabGroupBtn(label, cls, fn){ const b = document.createElement("button"); b.type = "button"; b.textContent = label; if(cls) b.className = cls; b.addEventListener("click", fn); return b; }
function tabGroupDialog(name, group){
  const { back, box } = tabGroupBox(name);
  const h = document.createElement("p"); h.style.fontWeight = "700"; h.textContent = name + " (" + group.length + " sites)";
  const list = document.createElement("div"); list.className = "tg-list";
  group.forEach(g=>{ const a = document.createElement("a"); a.href = g.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = g.title || g.url; a.title = g.url; list.appendChild(a); });
  const note = document.createElement("p"); note.className = "cloud-note";
  note.textContent = "Tip: the on369 browser extension opens all of these with one click. Without it, your browser may allow only the first tab.";
  const all = tabGroupBtn("Open all", "primary", ()=>{
    let blocked = 0;
    group.forEach(g=>{ if(!window.open(g.url, "_blank", "noopener")) blocked++; });
    if(blocked){ note.textContent = blocked + " tab" + (blocked > 1 ? "s were" : " was") + " blocked by your browser. Allow pop-ups for this site, use the links above, or install the on369 extension."; }
    else back.remove();
  });
  box.append(h, list, all, tabGroupBtn("Close", "", ()=> back.remove()), note);
}

/* ---------- creating and editing ---------- */
// opts: { item } to edit one, or { parentId, name, tabs } to create (the extension passes name + tabs).
function openTabGroupEditor(opts){
  opts = opts || {};
  const item = opts.item && tabGroupOf(opts.item) ? opts.item : null, creating = !item;
  const { back, box } = tabGroupBox(creating ? "New tab group" : "Edit tab group");
  const known = creating ? tabGroupClean(opts.tabs) : item.metadata.group;
  const head = document.createElement("p"); head.style.fontWeight = "700"; head.textContent = creating ? "New tab group" : "Edit tab group";
  const name = document.createElement("input"); name.type = "text"; name.maxLength = 60; name.id = "tgName"; name.placeholder = "Group name, e.g. Client work";
  name.value = creating ? String(opts.name || "").slice(0, 60) : item.label; name.className = "set-select";
  const text = document.createElement("textarea"); text.id = "tgSites"; text.className = "tg-text"; text.spellcheck = false;
  text.placeholder = "One web address per line"; text.value = known.map(g=> g.url).join("\n");
  const msg = document.createElement("p"); msg.className = "cloud-note"; msg.textContent = "One web address per line. Up to " + TAB_GROUP_MAX + " sites.";
  const saveBtn = tabGroupBtn("Save", "primary", ()=>{
    const group = tabGroupFromText(text.value, known);
    if(!group.length){ msg.textContent = "Add at least one web address."; msg.classList.add("cloud-msg", "err"); return; }
    const label = name.value.trim().slice(0, 60) || "Tab group";
    if(creating){
      const pid = opts.parentId == null ? null : opts.parentId, slot = nextFreeSlot(pid);
      const it = createItem("bookmark", { label, url: group[0].url, color: COLORS[state.icons.length % COLORS.length], x: slot.x, y: slot.y, parentId: pid, metadata: { group } });
      if(pid === null) it.space = state.activeWebtop;
      state.icons.push(it);
    }else{
      item.label = label; item.url = group[0].url; item.metadata = Object.assign({}, item.metadata, { group });
    }
    save_(); back.remove();
  });
  box.append(head, name, text, msg, saveBtn, tabGroupBtn("Cancel", "", ()=> back.remove()));
  setTimeout(()=> (creating && !name.value ? name : text).focus(), 0);
}
const save_ = ()=>{ save(); render(); };

/* ---------- menus: patch the open action and the glyph without touching the other files' logic ---------- */
const tabGroupOrigOpenItem = openItem;
openItem = function(item){
  if(tabGroupOf(item)){ if(typeof recordOpen === "function") recordOpen(item); openTabGroup(item); return; }
  return tabGroupOrigOpenItem(item);
};

/* ---------- the extension saving your open tabs here ---------- */
function initServicesTabGroups(){
  window.addEventListener("message", (e)=>{
    if(e.source !== window || e.origin !== location.origin) return;                 // only this page talking to itself
    const d = e.data;
    if(!d || d.source !== "on369-ext" || d.type !== "save-group" || !d.group) return;
    const tabs = tabGroupClean(d.group.tabs);
    if(tabs.length) openTabGroupEditor({ name: String(d.group.name || "Tab group"), tabs, parentId: null });
  });
  // Tell the extension (if there is one) that the page is ready to receive a group.
  let tries = 0;
  const timer = setInterval(()=>{
    if(document.querySelector("#gridLayer .icon, #gridLayer .widget, #lockScreen") || ++tries > 50){
      clearInterval(timer); window.postMessage({ source:"on369-page", type:"ready" }, location.origin);
    }
  }, 200);
}
