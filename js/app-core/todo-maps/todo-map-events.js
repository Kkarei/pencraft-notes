/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/todo-maps/todo-map-events.js
 * Event wiring for Todo / MAP UI
 *
 * Layer     : app-core/todo-maps
 * Old file  : index.html lines 8365–8544   (old line = new line + +8348)
 * DOM ids   : apAddBtn, btnCancelTask, btnMapBack, btnMapClose, btnMapDelete, btnMapSave,
 *             btnNewMap, btnNewTask, btnSaveTask, btnSbMap, btnSbTodo, btnTodo, btnTodoClose,
 *             ctxMenu, mapListBody, mapPanel, mdActionPlan, mdAddToTodo, mdProgressBar,
 *             mdProgressPct, mdStatusTxt, mmAddFromNoteModal, mmNewTrackerModal, mmNoteAmount,
 *             mmNoteName, mmNoteTracker, panelOverlay, tcBatchList, tcDueDate, tcDueTime,
 *             tcPrioPills, tcPriority, tcTaskModal, tcTitle, themeMenu, todoCalGrid, todoCalNext,
 *             todoCalPrev, todoCalTaskList, todoPanel, …
 * React     : Handlers folded into the Todo / MAP components.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L8365–L8544) ── */
/* ════════════════════════════════════════
   EVENT HANDLERS — TODO/MAP SYSTEM
════════════════════════════════════════ */
$('btnSbTodo').addEventListener('click',()=>{ $('todoPanel').classList.contains('panel-open')?closeTodoPanel():openTodoPanel(); });
$('btnSbMap').addEventListener('click', ()=>{ $('mapPanel').classList.contains('panel-open')?closeMapPanel():openMapPanel(); });
if ($('btnTodo')) $('btnTodo').addEventListener('click',e=>{ e.stopPropagation(); $('todoPanel').classList.contains('panel-open')?closeTodoPanel():openTodoPanel(); });

$('panelOverlay').addEventListener('click', () => { closeTodoPanel(); closeMapPanel(); closeMMPanel(); });
$('btnTodoClose').addEventListener('click',closeTodoPanel);
$('btnNewTask').addEventListener('click',()=>{ const n=cur?getNote(cur):null; openTaskModal('',cur||null,n?noteTitle(n):''); });
$('todoSortSel').addEventListener('change',e=>{ todoSortMode=e.target.value; renderTaskList(); });
$('todoTabList').addEventListener('click',()=>{ todoView='list'; $('todoTabList').classList.add('active'); $('todoTabCal').classList.remove('active'); renderTodoPanel(); });
$('todoTabCal').addEventListener('click', ()=>{ todoView='calendar'; $('todoTabList').classList.remove('active'); $('todoTabCal').classList.add('active'); renderTodoPanel(); });

/* Save priority / date / time on change */
$('todoCalPrev').addEventListener('click',()=>{ if(--todoCalMonth<0){todoCalMonth=11;todoCalYear--;} renderTodoCal(); });
$('todoCalNext').addEventListener('click',()=>{ if(++todoCalMonth>11){todoCalMonth=0;todoCalYear++;} renderTodoCal(); });
$('todoCalGrid').addEventListener('click',e=>{ const d=e.target.closest('[data-tdate]'); if(d){todoCalSel=d.dataset.tdate;renderTodoCal();} });
$('todoCalTaskList').addEventListener('click',e=>{ if(e.target.closest('.tct-item')){ todoView='list'; $('todoTabList').classList.add('active'); $('todoTabCal').classList.remove('active'); renderTodoPanel(); } });

$('btnMapClose').addEventListener('click',closeMapPanel);
$('btnNewMap').addEventListener('click',()=>openMapDetail(null));
$('btnMapBack').addEventListener('click',showMapList);
$('btnMapSave').addEventListener('click',saveMap);
$('btnMapDelete').addEventListener('click',()=>{
  if(!curMapId) return;
  const linked=tasks.filter(t=>t.mapId===curMapId);
  if(!confirm(linked.length?`This MAP has ${linked.length} linked task${linked.length>1?'s':''}. Deleting will unlink them. Continue?`:'Delete this MAP?')) return;
  deleteMapById(curMapId); showMapList(); toast('MAP deleted');
});
$('mapListBody').addEventListener('click',e=>{
  const exp=e.target.closest('[data-mexp]'), del=e.target.closest('[data-mdel]'), card=e.target.closest('.map-card');
  if (exp) { e.stopPropagation(); const m=getMapById(exp.dataset.mexp); if (m) exportMapToNote(m); return; }
  if (del) {
    e.stopPropagation();
    const id=del.dataset.mdel, linked=tasks.filter(t=>t.mapId===id);
    if(!confirm(linked.length?`This MAP has ${linked.length} linked task${linked.length>1?'s':''}. Deleting will unlink them. Continue?`:'Delete this MAP?')) return;
    deleteMapById(id); renderMapList(); updateMapBadge(); return;
  }
  if (card) openMapDetail(card.dataset.mid);
});

$('mdActionPlan').addEventListener('click',e=>{
  const done=e.target.closest('[data-apdone]'), del=e.target.closest('[data-apdel]'), add=e.target.closest('#apAddBtn');
  if (done) {
    const cb=done; cb.classList.toggle('checked');
    const checked=cb.classList.contains('checked');
    cb.innerHTML=checked?'<svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5"><polyline points="20 6 9 17 4 12"/></svg>':'';
    const inp=done.closest('.ap-item').querySelector('.ap-text');
    if(inp) inp.classList.toggle('done-text',checked);
    if(curMapId){ const m=getMapById(curMapId),id=done.dataset.apdone; if(m){const ap=m.actionPlan.find(a=>a.id===id); if(ap){ap.done=checked;persistMaps();const t=tasks.find(tk=>tk.mapId===curMapId&&tk.title===ap.text);if(t){t.complete=checked;persistTasks();updateTodoBadge();}}} const mn=getMapById(curMapId); if(mn){$('mdProgressPct').textContent=mapProgress(mn)+'%';$('mdProgressBar').style.width=mapProgress(mn)+'%';$('mdStatusTxt').textContent=mapStatus(mn);$('mdStatusTxt').className='mt-status-display '+statusCls(mapStatus(mn));} }
    return;
  }
  if (del) { del.closest('.ap-item').remove(); return; }
  if (add) {
    const id=uid(), div=document.createElement('div');
    div.className='ap-item'; div.dataset.apid=id;
    div.innerHTML=`<div class="ap-check" data-apdone="${id}"></div><input class="ap-text" value="" placeholder="Action step…" data-apinp="${id}"><button class="ap-del" data-apdel="${id}">×</button>`;
    $('apAddBtn').before(div); div.querySelector('.ap-text').focus();
  }
});
$('mdAddToTodo').addEventListener('click',function(){
  const on=!this.classList.contains('checked');
  this.classList.toggle('checked',on); this.dataset.state=on?'1':'0';
  this.innerHTML=on?'<svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5"><polyline points="20 6 9 17 4 12"/></svg>':'';
});

/* Context menu on text selection */
editor.addEventListener('mouseup',()=>{
  setTimeout(()=>{
    const sel=window.getSelection();
    if(sel&&!sel.isCollapsed&&sel.toString().trim().length>0){
      const r=sel.getRangeAt(0), rect=r.getBoundingClientRect();
      ctxSelText=sel.toString().trim();
      showCtxMenu(rect.left+rect.width/2-78, rect.top-50);
    } else hideCtxMenu();
  },10);
});
editor.addEventListener('touchend',()=>{
  setTimeout(()=>{
    const sel=window.getSelection();
    if(sel&&!sel.isCollapsed&&sel.toString().trim().length>0){
      const r=sel.getRangeAt(0), rect=r.getBoundingClientRect();
      ctxSelText=sel.toString().trim(); showCtxMenu(rect.left,rect.top-55);
    }
  },50);
});
$('ctxMenu').addEventListener('click', e => {
  const item = e.target.closest('[data-ctx]'); if (!item) return;

  if (item.dataset.ctx === 'addTask') {
    hideCtxMenu();
    const n = cur ? getNote(cur) : null;
    const noteId = cur || null, noteTtl = n ? noteTitle(n) : '';
    const items = getSelectionItems();
    if (items && items.length > 1) {
      openBatchModal(items, noteId, noteTtl);
    } else {
      // Always open modal with highlighted text pre-filled as title
      openTaskModal(stripBullet(ctxSelText || ''), noteId, noteTtl);
    }
  }

  if (item.dataset.ctx === 'addToMM') {
    hideCtxMenu();
    if (!trackers.length) { toast('Create a tracker first', 'err'); openMMPanel(); return; }
    const numMatch = (ctxSelText || '').match(/[\d,]+\.?\d*/);
    const amt = numMatch ? numMatch[0].replace(/,/g, '') : '';
    const sel = $('mmNoteTracker');
    sel.innerHTML = trackers.map(t => `<option value="${t.id}">${esc(t.goal)}</option>`).join('');
    $('mmNoteAmount').value = amt;
    $('mmNoteName').value   = '';
    document.querySelector('input[name="mmNoteType"][value="income"]').checked = true;
    $('mmAddFromNoteModal').classList.add('open');
    setTimeout(() => $('mmNoteName').focus(), 50);
  }
});
document.addEventListener('mousedown',e=>{ if(!e.target.closest('#ctxMenu'))hideCtxMenu(); });

/* Priority pills in task modal */
$('tcPrioPills').addEventListener('click',e=>{
  const btn=e.target.closest('[data-prio]'); if(btn) setPrioPill(btn.dataset.prio);
});
/* Batch checkbox changes */
$('tcBatchList').addEventListener('change',()=>updateBatchCount());

/* Task modal save */
$('btnSaveTask').addEventListener('click',()=>{
  const noteId=$('tcTaskModal').dataset.noteId||null;
  const noteTtl=$('tcTaskModal').dataset.noteTtl||'';
  const priority=$('tcPriority').value;
  const dueDate=$('tcDueDate').value;
  const dueTime=$('tcDueTime').value;
  if($('tcTaskModal').dataset.mode==='batch'){
    const items=JSON.parse($('tcBatchList').dataset.items||'[]');
    const checked=Array.from($('tcBatchList').querySelectorAll('.tc-batch-cb:checked')).map(cb=>parseInt(cb.dataset.bidx));
    if(!checked.length){toast('Select at least one task','err');return;}
    checked.forEach(i=>{ if(items[i]) createTask({title:items[i],sourceNoteId:noteId,sourceNoteTitle:noteTtl,priority,dueDate,dueTime}); });
    closeTaskModal(); renderTodoPanel(); toast(`${checked.length} task${checked.length>1?'s':''} added ✓`,'ok');
  } else {
    const title=($('tcTitle').textContent||'').trim();
    if(!title){toast('Enter a task title','err');return;}
    createTask({title,sourceNoteId:noteId,sourceNoteTitle:noteTtl,priority,dueDate,dueTime});
    closeTaskModal(); renderTodoPanel(); toast('Task added ✓','ok');
  }
});
$('btnCancelTask').addEventListener('click',closeTaskModal);

/* Task list: check/delete/inline-edit */
$('todoTaskBody').addEventListener('click',e=>{
  const chk=e.target.closest('[data-check]'), del=e.target.closest('[data-tdel]');
  if(chk){e.stopPropagation();toggleTask(chk.dataset.check);renderTodoPanel();return;}
  if(del){e.stopPropagation();deleteTask(del.dataset.tdel);renderTodoPanel();return;}
});
/* Save title on blur */
$('todoTaskBody').addEventListener('blur',e=>{
  const edit=e.target.closest('[data-tedit]');
  if(edit){const t=getTask(edit.dataset.tedit);const v=edit.textContent.trim();if(t&&v&&v!==t.title){t.title=v;persistTasks();}}
},true);
/* Save priority / date / time on change */
$('todoTaskBody').addEventListener('change',e=>{
  const ps=e.target.closest('[data-pid]');
  const dd=e.target.closest('[data-tddate]');
  const dt=e.target.closest('[data-tdtime]');
  if(ps){updateTaskPriority(ps.dataset.pid,ps.value);renderTaskList();return;}
  if(dd){const t=getTask(dd.dataset.tddate);if(t){t.dueDate=dd.value;persistTasks();renderTaskList();}return;}
  if(dt){const t=getTask(dt.dataset.tdtime);if(t){t.dueTime=dt.value;persistTasks();renderTaskList();}return;}
});

/* ESC closes panels and modals */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeTodoPanel(); closeMapPanel(); closeMMPanel();
    hideCtxMenu(); hideTip(); closeTaskModal();
    $('mmNewTrackerModal').classList.remove('open');
    $('mmAddFromNoteModal').classList.remove('open');
    $('themeMenu').classList.remove('open');
  }
});

