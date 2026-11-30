/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/todo-maps/map-panel.js
 * MAP (achievement plan) panel
 *
 * Layer     : app-core/todo-maps
 * Old file  : index.html lines 8152–8234   (old line = new line + +8136)
 * Functions : openMapPanel, closeMapPanel, showMapList, renderMapList, openMapDetail,
 *             populateMapDetail, statusCls, renderApItems, collectMapSave, saveMap, syncApToTasks
 * DOM ids   : btnMap, btnMapDelete, btnMapDeleteHdr, btnSbMap, mapDetailTitle, mapDetailView,
 *             mapListBody, mapListView, mapPanel, mdActionPlan, mdAddToTodo, mdDeadline,
 *             mdMission, mdProgressBar, mdProgressPct, mdStatusTxt, mdVision, panelOverlay,
 *             todoPanel
 * React     : `<MapPanel/>` (`<MapList/>`, `<MapDetail/>`).
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L8152–L8234) ── */
/* ═══ MAP PANEL ═══ */
function openMapPanel() {
  closeTodoPanel(); curMapId=null;
  $('mapPanel').classList.add('panel-open');
  $('panelOverlay').classList.add('open');
  $('btnSbMap').classList.add('active');
  if ($('btnMap')) $('btnMap').classList.add('on');
  showMapList();
}
function closeMapPanel() {
  $('mapPanel').classList.remove('panel-open');
  $('btnSbMap').classList.remove('active');
  if ($('btnMap')) $('btnMap').classList.remove('on');
  if (!$('todoPanel').classList.contains('panel-open')) $('panelOverlay').classList.remove('open');
}
function showMapList() {
  curMapId=null;
  $('mapListView').style.display='flex'; $('mapDetailView').style.display='none';
  renderMapList();
}
function renderMapList() {
  const body=$('mapListBody'); if (!body) return;
  if (!maps.length) { body.innerHTML=`<div class="panel-empty"><div class="panel-empty-ico"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/></svg></div><div>No MAPs yet.<br>Create one to turn your goals into actionable plans.</div></div>`; return; }
  const SC={'Not Started':'mc-status-ns','In Progress':'mc-status-ip','Achieved':'mc-status-ach','Overdue':'mc-status-od'};
  body.innerHTML=maps.map(m=>{const pct=mapProgress(m),st=mapStatus(m);return `<div class="map-card" data-mid="${m.id}"><div class="mc-top"><div class="mc-title">${esc(mapTitle(m))}</div><span class="mc-status ${SC[st]||'mc-status-ns'}">${st}</span><button class="mc-export" data-mexp="${m.id}" title="Export MAP to a new note"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><polyline points="9 15 12 12 15 15"/></svg></button><button class="mc-del" data-mdel="${m.id}" title="Delete MAP"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div><div class="mc-prog-bar-wrap"><div class="mc-prog-bar" style="width:${pct}%"></div></div><div class="mc-prog-txt">Progress: ${pct}%</div></div>`;}).join('');
}
function openMapDetail(id) {
  const m = id?getMapById(id):null; curMapId=m?m.id:null;
  $('mapListView').style.display='none'; $('mapDetailView').style.display='flex';
  populateMapDetail(m||{id:null,title:'',vision:'',mission:'',actionPlan:[],deadline:'',addToTodo:true});
}
function populateMapDetail(m) {
  $('mapDetailTitle').value = m.title||'';
  $('mdVision').innerText   = m.vision||'';
  $('mdMission').innerText  = m.mission||'';
  $('mdDeadline').value     = m.deadline||'';
  renderApItems(m.actionPlan||[]);
  const pct=m.id?mapProgress(m):0, st=m.id?mapStatus(m):'Not Started';
  $('mdProgressPct').textContent=$('mdProgressPct').textContent=pct+'%';
  $('mdProgressBar').style.width=pct+'%';
  $('mdStatusTxt').textContent=st; $('mdStatusTxt').className='mt-status-display '+statusCls(st);
  const addCb=$('mdAddToTodo'), chk=m.addToTodo!==false;
  addCb.classList.toggle('checked',chk); addCb.dataset.state=chk?'1':'0';
  addCb.innerHTML=chk?'<svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5"><polyline points="20 6 9 17 4 12"/></svg>':'';
  $('btnMapDelete').style.display    = m.id ? '' : 'none';
  $('btnMapDeleteHdr').style.display = m.id ? '' : 'none';
}
function statusCls(st) { return ({'In Progress':'mc-status-ip','Achieved':'mc-status-ach','Overdue':'mc-status-od'})[st]||'mc-status-ns'; }
function renderApItems(items) {
  const el=$('mdActionPlan');
  el.innerHTML=items.map(ap=>`<div class="ap-item" data-apid="${ap.id}"><div class="ap-check${ap.done?' checked':''}" data-apdone="${ap.id}">${ap.done?'<svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5"><polyline points="20 6 9 17 4 12"/></svg>':''}</div><input class="ap-text${ap.done?' done-text':''}" value="${esc(ap.text)}" placeholder="Action step…" data-apinp="${ap.id}"><button class="ap-del" data-apdel="${ap.id}">×</button></div>`).join('')+`<button class="ap-add-btn" id="apAddBtn">+ Add action step</button>`;
}
function collectMapSave() {
  const m=curMapId?getMapById(curMapId):null;
  const apItems=Array.from($('mdActionPlan').querySelectorAll('.ap-item')).map(el=>{
    const id=el.dataset.apid, inp=el.querySelector('.ap-text'), chk=el.querySelector('.ap-check');
    const old=m&&m.actionPlan?m.actionPlan.find(a=>a.id===id):null;
    return {id, text:inp?inp.value.trim():'', done:old?old.done:(chk&&chk.classList.contains('checked'))};
  }).filter(a=>a.text);
  return {title:($('mapDetailTitle').value||'').trim(), vision:($('mdVision').innerText||'').trim(), mission:($('mdMission').innerText||'').trim(), actionPlan:apItems, deadline:$('mdDeadline').value||'', addToTodo:$('mdAddToTodo').dataset.state==='1'};
}
function saveMap() {
  const data=collectMapSave(); let m;
  if (curMapId) { m=getMapById(curMapId); if (!m) return; Object.assign(m,data,{modified:Date.now()}); }
  else { m=createNewMap(); Object.assign(m,data,{created:Date.now(),modified:Date.now()}); curMapId=m.id; }
  persistMaps();
  if (data.addToTodo) syncApToTasks(m);
  updateMapBadge();
  const pct=mapProgress(m),st=mapStatus(m);
  $('mdProgressPct').textContent=pct+'%'; $('mdProgressBar').style.width=pct+'%';
  $('mdStatusTxt').textContent=st; $('mdStatusTxt').className='mt-status-display '+statusCls(st);
  $('btnMapDelete').style.display='';
  toast('MAP saved ✓','ok');
}
function syncApToTasks(m) {
  (m.actionPlan||[]).forEach(ap => {
    if (!ap.text) return;
    const exists=tasks.find(t=>t.mapId===m.id&&(t.apId ? t.apId===ap.id : t.title===ap.text));
    if (exists && !exists.apId) exists.apId=ap.id;      /* adopt legacy text-linked tasks */
    if (!exists) createTask({title:ap.text,mapId:m.id,apId:ap.id,priority:'normal'});
    else if (exists.complete!==ap.done) { exists.complete=ap.done; persistTasks(); updateTodoBadge(); }
  });
}

