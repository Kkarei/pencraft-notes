/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/todo-maps/todo-panel.js
 * Todo panel (list + calendar views)
 *
 * Layer     : app-core/todo-maps
 * Old file  : index.html lines 8047–8151   (old line = new line + +8032)
 * Functions : openTodoPanel, closeTodoPanel, renderTodoPanel, renderTaskList, renderTodoCal,
 *             renderCalDayTasks
 * DOM ids   : btnSbTodo, btnTodo, mapPanel, panelOverlay, todoCalGrid, todoCalMonthLabel,
 *             todoCalTaskList, todoCalView, todoListView, todoPanel, todoSortBar, todoTaskBody,
 *             tsDoneVal, tsRemVal, tsTotalVal
 * React     : `<TodoPanel/>` (`<TaskList/>`, `<TodoCalendar/>`).
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L8047–L8151) ── */
/* ═══ TODO PANEL ═══ */
function openTodoPanel() {
  closeMapPanel();
  $('todoPanel').classList.add('panel-open');
  $('panelOverlay').classList.add('open');
  $('btnSbTodo').classList.add('active');
  if ($('btnTodo')) $('btnTodo').classList.add('on');
  renderTodoPanel();
}
function closeTodoPanel() {
  $('todoPanel').classList.remove('panel-open');
  $('btnSbTodo').classList.remove('active');
  if ($('btnTodo')) $('btnTodo').classList.remove('on');
  if (!$('mapPanel').classList.contains('panel-open')) $('panelOverlay').classList.remove('open');
}
function renderTodoPanel() {
  if (!$('todoPanel').classList.contains('panel-open')) return;
  const total = tasks.length, done = tasks.filter(t=>t.complete).length;
  $('tsTotalVal').textContent = total;
  $('tsDoneVal').textContent  = done;
  $('tsRemVal').textContent   = total - done;
  if (todoView === 'list') {
    $('todoListView').style.display = 'block';
    $('todoCalView').style.display  = 'none';
    $('todoSortBar').style.display  = 'flex';
    renderTaskList();
  } else {
    $('todoListView').style.display = 'none';
    $('todoCalView').style.display  = 'block';
    $('todoSortBar').style.display  = 'none';
    renderTodoCal();
  }
}
function renderTaskList() {
  const body = $('todoTaskBody');
  const list = sortedTasks();
  if (!list.length) {
    body.innerHTML = `<div class="panel-empty"><div class="panel-empty-ico"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="9 12 11 14 15 10"/></svg></div><div>No tasks yet.<br>Select text in a note and tap <strong style="color:var(--txt2)">Add to Tasks</strong>, or click <strong style="color:var(--txt2)">+ New</strong>.</div></div>`;
    return;
  }
  const PL = {critical:'⚡ Critical',important:'★ Important',normal:'● Normal',someday:'○ Someday'};
  body.innerHTML = list.map(t => {
    const od=isOverdue(t), m=t.mapId?getMapById(t.mapId):null;
    return `<div class="task-card${t.complete?' done':''}" data-tid="${t.id}">
      <div class="tc-top">
        <div class="tc-check" data-check="${t.id}">
          <svg class="tc-check-ico" width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5"><polyline points="20 6 9 17 4 12"/></svg>
        </div>
        <div class="tc-body">
          <div class="tc-title${!t.complete?' tc-editable':''}"
            ${!t.complete?`contenteditable="true" data-tedit="${t.id}" spellcheck="false"`:''}
          >${esc(t.title)}</div>
          <div class="tc-meta" style="margin-top:4px">
            <span class="prio-badge prio-${t.priority}">${{critical:'Critical',important:'Important',normal:'Normal',someday:'Someday'}[t.priority]||'Normal'}</span>
            ${t.sourceNoteTitle?`<span class="tc-tag tc-note-tag">📄 ${esc(t.sourceNoteTitle)}</span>`:''}
            ${m?`<span class="tc-tag tc-map-tag">🗺 ${esc(mapTitle(m))}</span>`:''}
            ${od&&!t.complete?`<span class="tc-tag tc-due-tag overdue">⚠ Overdue</span>`:''}
          </div>
          <div class="tc-inline-inputs">
            <select class="tc-inline-sel" data-pid="${t.id}">
              <option value="critical"${t.priority==='critical'?' selected':''}>⚡ Critical</option>
              <option value="important"${t.priority==='important'?' selected':''}>★ Important</option>
              <option value="normal"${t.priority==='normal'?' selected':''}>● Normal</option>
              <option value="someday"${t.priority==='someday'?' selected':''}>○ Someday</option>
            </select>
            <input type="date" class="tc-inline-inp" data-tddate="${t.id}" value="${t.dueDate||''}" title="Due date">
            <input type="time" class="tc-inline-inp" data-tdtime="${t.id}" value="${t.dueTime||''}" title="Due time"${!t.dueDate?' disabled':''}>
          </div>
        </div>
        <button class="tc-del" data-tdel="${t.id}" title="Delete task">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
    </div>`;
  }).join('');
}
function renderTodoCal() {
  const grid = $('todoCalGrid'); if (!grid) return;
  const y=todoCalYear, mo=todoCalMonth, today=new Date();
  const first=new Date(y,mo,1).getDay(), days=new Date(y,mo+1,0).getDate();
  const off = first===0?6:first-1;
  $('todoCalMonthLabel').textContent = new Date(y,mo).toLocaleDateString('en-US',{month:'long',year:'numeric'});
  const tasksByDate = {};
  tasks.forEach(t => { if (!t.dueDate) return; (tasksByDate[t.dueDate]=tasksByDate[t.dueDate]||[]).push(t); });
  let html = ['Mo','Tu','We','Th','Fr','Sa','Su'].map((d,i)=>`<div class="todo-cal-dh" style="${i>=5?'color:var(--goldd)':''}">${d}</div>`).join('');
  for (let i=0;i<off;i++) html+='<div class="tc-empty" style="aspect-ratio:1"></div>';
  for (let d=1;d<=days;d++) {
    const ds=`${y}-${String(mo+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const isT=today.getDate()===d&&today.getMonth()===mo&&today.getFullYear()===y;
    const isS=todoCalSel===ds;
    const dt=tasksByDate[ds]||[];
    const dots=dt.slice(0,3).map(t=>`<div class="tc-dot tc-dot-${t.priority}"></div>`).join('');
    html+=`<div class="todo-cal-day${isT?' tc-today':''}${isS?' tc-sel':''}" data-tdate="${ds}"><span class="tc-day-num">${d}</span>${dots?`<div class="tc-day-dots">${dots}</div>`:''}</div>`;
  }
  grid.innerHTML = html;
  const selDate = todoCalSel || (today.getMonth()===mo&&today.getFullYear()===y ? `${y}-${String(mo+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}` : null);
  renderCalDayTasks(selDate ? tasksByDate[selDate]||[] : []);
}
function renderCalDayTasks(list) {
  const el=$('todoCalTaskList'); if (!el) return;
  const DC={critical:'#e05a4e',important:'var(--gold)',normal:'var(--txt3)',someday:'var(--green)'};
  if (!list.length) { el.innerHTML='<div style="color:var(--txt4);font-size:12px;padding:6px 0">No tasks on this day</div>'; return; }
  el.innerHTML = list.map(t=>`<div class="tct-item" data-tid="${t.id}"><div class="tct-prio-dot" style="background:${DC[t.priority]||DC.normal}"></div><span style="flex:1;${t.complete?'text-decoration:line-through;color:var(--txt3)':''}">${esc(t.title)}</span>${t.dueTime?`<span style="font-size:11px;color:var(--txt3)">${t.dueTime}</span>`:''}</div>`).join('');
}

