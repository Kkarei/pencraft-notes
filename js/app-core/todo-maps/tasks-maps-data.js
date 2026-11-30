/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/todo-maps/tasks-maps-data.js
 * Tasks & MAPs: storage, helpers, badges, sort
 *
 * Layer     : app-core/todo-maps
 * Old file  : index.html lines 7822–7952   (old line = new line + +7805)
 * Functions : loadTasks, persistTasks, loadMaps, persistMaps, getTask, getMapById, createTask,
 *             deleteTask, toggleTask, updateTaskPriority, createNewMap, deleteMapById,
 *             mapProgress, mapStatus, mapTitle, updateTodoBadge, updateMapBadge, sortedTasks,
 *             fmtDue, isOverdue
 * State     : TASKS_KEY, MAPS_KEY, tasks, maps, todoSortMode, todoView, todoCalYear, todoCalMonth,
 *             todoCalSel, curMapId, ctxSelText, PRIO_ORD
 * DOM ids   : mapBadge, mapDetailView, mdProgressBar, mdProgressPct, mdStatusTxt, todoBadge
 * React     : `tasksSlice`, `mapsSlice`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L7822–L7952) ── */
/* ═══════════════════════════════════════════════════════
   TODO & MAP SYSTEM
═══════════════════════════════════════════════════════ */
const TASKS_KEY = 'pencraft_tasks_v1';
const MAPS_KEY  = 'pencraft_maps_v1';

let tasks        = [];
let maps         = [];
let todoSortMode = 'due';
let todoView     = 'list';
let todoCalYear  = new Date().getFullYear();
let todoCalMonth = new Date().getMonth();
let todoCalSel   = null;
let curMapId     = null;
let ctxSelText   = null;

/* ── Storage ── */
function loadTasks() { try { tasks = JSON.parse(idbStorage.getItem(TASKS_KEY) || '[]'); } catch { tasks = []; } }
function persistTasks() { try { idbStorage.setItem(TASKS_KEY, JSON.stringify(tasks)); } catch {} }
function loadMaps()  { try { maps  = JSON.parse(idbStorage.getItem(MAPS_KEY)  || '[]'); } catch { maps  = []; } }
function persistMaps()  { try { idbStorage.setItem(MAPS_KEY,  JSON.stringify(maps));  } catch {} }

/* ── Task helpers ── */
function getTask(id)    { return tasks.find(t => t.id === id); }
function getMapById(id) { return maps.find(m => m.id === id); }

function createTask(data) {
  const t = {
    id: uid(), title: data.title || 'Untitled task',
    sourceNoteId: data.sourceNoteId || null, sourceNoteTitle: data.sourceNoteTitle || '',
    mapId: data.mapId || null, apId: data.apId || null, priority: data.priority || 'normal',
    dueDate: data.dueDate || '', dueTime: data.dueTime || '',
    complete: false, created: Date.now()
  };
  tasks.push(t); persistTasks(); updateTodoBadge(); return t;
}
function deleteTask(id) { tasks = tasks.filter(t => t.id !== id); persistTasks(); updateTodoBadge(); }
function toggleTask(id) {
  const t = getTask(id); if (!t) return;
  t.complete = !t.complete;
  if (t.mapId) {
    const m = getMapById(t.mapId);
    if (m) {
      const ap = (t.apId && m.actionPlan.find(a => a.id === t.apId)) || m.actionPlan.find(a => a.text === t.title);   /* id link first: identical texts no longer collide */
      if (ap) {
        ap.done = t.complete; persistMaps();
        // Keep MAP detail view in sync if it's currently showing this MAP
        if (curMapId === m.id && $('mapDetailView') && $('mapDetailView').style.display !== 'none') {
          const cb = document.querySelector(`[data-apdone="${ap.id}"]`);
          if (cb) {
            cb.classList.toggle('checked', ap.done);
            cb.innerHTML = ap.done ? '<svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5"><polyline points="20 6 9 17 4 12"/></svg>' : '';
            const inp = cb.closest('.ap-item') && cb.closest('.ap-item').querySelector('.ap-text');
            if (inp) inp.classList.toggle('done-text', ap.done);
          }
          const pct = mapProgress(m), st = mapStatus(m);
          if ($('mdProgressPct')) { $('mdProgressPct').textContent = pct + '%'; $('mdProgressBar').style.width = pct + '%'; }
          if ($('mdStatusTxt')) { $('mdStatusTxt').textContent = st; $('mdStatusTxt').className = 'mt-status-display ' + statusCls(st); }
        }
      }
    }
  }
  persistTasks(); updateTodoBadge();
}
function updateTaskPriority(id, p) { const t = getTask(id); if (t) { t.priority = p; persistTasks(); } }

/* ── MAP helpers ── */
function createNewMap() {
  const m = { id: uid(), title: '', vision: '', mission: '', actionPlan: [], deadline: '', addToTodo: true, created: Date.now(), modified: Date.now() };
  maps.push(m); persistMaps(); updateMapBadge(); return m;
}
function deleteMapById(id) {
  maps = maps.filter(m => m.id !== id);
  tasks.forEach(t => { if (t.mapId === id) t.mapId = null; });
  persistTasks(); persistMaps(); updateMapBadge();
}
function mapProgress(m) {
  if (!m.actionPlan || !m.actionPlan.length) return 0;
  return Math.round(m.actionPlan.filter(a => a.done).length / m.actionPlan.length * 100);
}
function mapStatus(m) {
  const pct = mapProgress(m);
  if (pct === 100) return 'Achieved';
  if (m.deadline) { const dl = new Date(m.deadline); if (!isNaN(dl) && dl < new Date() && pct < 100) return 'Overdue'; }
  return pct === 0 ? 'Not Started' : 'In Progress';
}
function mapTitle(m) {
  if (m.title && m.title.trim()) return m.title.trim();
  if (m.vision && m.vision.trim()) return m.vision.trim().split('\n')[0].slice(0, 60);
  return 'Untitled MAP';
}

/* ── Badges ── */
function updateTodoBadge() {
  const b = $('todoBadge'); if (!b) return;
  const n = tasks.filter(t => !t.complete).length;
  b.textContent = n; b.style.display = n > 0 ? 'inline-flex' : 'none';
}
function updateMapBadge() {
  const b = $('mapBadge'); if (!b) return;
  b.textContent = maps.length; b.style.display = maps.length > 0 ? 'inline-flex' : 'none';
}

/* ── Sort ── */
const PRIO_ORD = { critical:0, important:1, normal:2, someday:3 };
function sortedTasks() {
  const list = tasks.slice();
  if (todoSortMode === 'due') {
    list.sort((a,b) => {
      const da = a.dueDate ? new Date(a.dueDate+(a.dueTime?'T'+a.dueTime:'')) : null;
      const db = b.dueDate ? new Date(b.dueDate+(b.dueTime?'T'+b.dueTime:'')) : null;
      if (!da && !db) return (PRIO_ORD[a.priority]??2)-(PRIO_ORD[b.priority]??2);
      if (!da) return 1; if (!db) return -1; return da-db;
    });
  } else {
    list.sort((a,b) => (PRIO_ORD[a.priority]??2)-(PRIO_ORD[b.priority]??2));
  }
  return list;
}
function fmtDue(t) {
  if (!t.dueDate) return '';
  const d = new Date(t.dueDate+(t.dueTime?'T'+t.dueTime:'T00:00'));
  let s = d.toLocaleDateString('en-GB', {day:'numeric',month:'short',year:'numeric'});
  if (t.dueTime) s += ' · '+d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
  return s;
}
function isOverdue(t) {
  if (!t.dueDate || t.complete) return false;
  return new Date(t.dueDate+(t.dueTime?'T'+t.dueTime:'T23:59')) < new Date();
}

