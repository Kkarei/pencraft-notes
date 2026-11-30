/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/todo-maps/task-modal-and-tips.js
 * Selection context menu, task modal, MAP field tooltips
 *
 * Layer     : app-core/todo-maps
 * Old file  : index.html lines 8235–8364   (old line = new line + +8217)
 * Functions : showCtxMenu, hideCtxMenu, setPrioPill, openTaskModal, openBatchModal,
 *             updateBatchCount, closeTaskModal, stripBullet, getSelectionItems, showTip, hideTip,
 *             showTipFor
 * State     : MAP_TIPS, ttip, tipAnchorKey, lastTipShowMs
 * DOM ids   : btnExportTasks, btnMapDelete, btnMapDeleteHdr, btnMapExportNote, btnMapSaveHdr,
 *             btnSaveTask, ctxAddMM, ctxMenu, fieldTooltip, mapPanel, tcBatchCount, tcBatchList,
 *             tcBatchMode, tcDueDate, tcDueTime, tcModalTitle, tcPrioPills, tcPriority,
 *             tcSingleMode, tcTaskModal, tcTitle
 * React     : `<TaskModal/>`, `<FieldTooltip/>`, `<SelectionContextMenu/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L8235–L8364) ── */
/* ── Context menu ── */
function showCtxMenu(x, y) {
  const menu = $('ctxMenu');
  const vw = window.innerWidth, vh = window.innerHeight;
  menu.style.left = Math.min(x, vw - 170) + 'px';
  menu.style.top  = Math.min(y, vh - 80)  + 'px';
  // Show "Add to Money Manager" only when selection contains a number
  const hasNum = /\d/.test(ctxSelText || '');
  const mmItem = $('ctxAddMM');
  if (mmItem) mmItem.style.display = hasNum ? '' : 'none';
  menu.classList.add('open');
}
function hideCtxMenu() { $('ctxMenu').classList.remove('open'); ctxSelText=null; }

/* ── Task modal ── */
function setPrioPill(p) {
  $('tcPriority').value = p;
  $('tcPrioPills').querySelectorAll('.prio-pill').forEach(btn => {
    btn.className = 'prio-pill' + (btn.dataset.prio === p ? ' pp-active-' + p : '');
  });
}
function openTaskModal(title, noteId, noteTtl) {
  $('tcSingleMode').style.display = 'block';
  $('tcBatchMode').style.display  = 'none';
  $('tcModalTitle').textContent   = 'Add Task';
  $('tcTitle').textContent        = title || '';
  $('btnSaveTask').textContent    = 'Add Task';
  setPrioPill('normal');
  $('tcDueDate').value = ''; $('tcDueTime').value = '';
  $('tcTaskModal').dataset.noteId  = noteId  || '';
  $('tcTaskModal').dataset.noteTtl = noteTtl || '';
  $('tcTaskModal').dataset.mode    = 'single';
  $('tcTaskModal').classList.add('open');
  setTimeout(() => { $('tcTitle').focus(); const r=document.createRange(),s=window.getSelection(); r.selectNodeContents($('tcTitle')); r.collapse(false); s.removeAllRanges(); s.addRange(r); }, 50);
}
function openBatchModal(items, noteId, noteTtl) {
  $('tcSingleMode').style.display = 'none';
  $('tcBatchMode').style.display  = 'block';
  $('tcModalTitle').textContent   = `Add ${items.length} Tasks`;
  $('tcBatchList').innerHTML = items.map((text,i) =>
    `<label class="tc-batch-item"><input type="checkbox" checked class="tc-batch-cb" data-bidx="${i}"><span>${esc(text)}</span></label>`
  ).join('');
  $('tcBatchList').dataset.items = JSON.stringify(items);
  setPrioPill('normal');
  $('tcDueDate').value = ''; $('tcDueTime').value = '';
  $('tcTaskModal').dataset.noteId  = noteId  || '';
  $('tcTaskModal').dataset.noteTtl = noteTtl || '';
  $('tcTaskModal').dataset.mode    = 'batch';
  updateBatchCount();
  $('tcTaskModal').classList.add('open');
}
function updateBatchCount() {
  const checked = $('tcBatchList').querySelectorAll('.tc-batch-cb:checked').length;
  const total   = $('tcBatchList').querySelectorAll('.tc-batch-cb').length;
  $('tcBatchCount').textContent    = `${checked} of ${total} items selected`;
  $('btnSaveTask').textContent     = `Add ${checked} Task${checked!==1?'s':''}`;
}
function closeTaskModal() { $('tcTaskModal').classList.remove('open'); }

/* Strip leading list markers (numbers, bullets, checkboxes) from a line */
function stripBullet(s) {
  return (s || '').replace(/^\s*(?:[-•*▪◦·]|\d+[.)]|\[[ xX]?\])\s+/, '').trim();
}
/* Detect multiple highlighted points from the current selection.
   Returns an array of cleaned items when >1 point is detected, else null. */
function getSelectionItems() {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed) return null;
  const frag = sel.getRangeAt(0).cloneContents();
  const wrap = document.createElement('div');
  wrap.appendChild(frag);
  // OL/UL list items take precedence
  const listItems = wrap.querySelectorAll('li');
  if (listItems.length > 1) {
    return Array.from(listItems).map(li => stripBullet(li.textContent)).filter(Boolean);
  }
  // Any multi-line selection: one task per non-empty line
  const lines = (wrap.innerText || wrap.textContent || '')
    .split('\n').map(l => stripBullet(l)).filter(Boolean);
  if (lines.length > 1) return lines;
  return null;
}

/* ── MAP field tooltips (fixed for both hover and tap) ── */
const MAP_TIPS = {
  vision:'The desired outcome, goal, purpose, or destination you want to achieve.',
  mission:'The strategy, approach, or commitment that will help you achieve the vision.',
  actionPlan:'The specific tasks and activities required to move toward the vision.',
  deadline:'The target completion date and time.',
  progress:'Automatically calculated based on completed Action Plan tasks.',
  status:'Current state of the MAP: Not Started, In Progress, Achieved, or Overdue.'
};
const ttip = $('fieldTooltip');
function showTip(el, key) {
  ttip.textContent = MAP_TIPS[key] || ''; ttip.classList.add('open');
  const r = el.getBoundingClientRect();
  ttip.style.left = Math.min(r.right+6, window.innerWidth-230)+'px'; ttip.style.top = r.top+'px';
}
function hideTip() { ttip.classList.remove('open'); }
let tipAnchorKey  = null;
let lastTipShowMs = 0;
function showTipFor(b) {
  showTip(b, b.dataset.tip); tipAnchorKey = b.dataset.tip; lastTipShowMs = Date.now();
}
$('mapPanel').addEventListener('mouseover', e => {
  const b = e.target.closest('.mt-info-btn');
  if (b && b.dataset.tip) showTipFor(b);
});
$('mapPanel').addEventListener('mouseout', e => {
  if (e.target.closest('.mt-info-btn')) { hideTip(); tipAnchorKey = null; }
});
$('mapPanel').addEventListener('click', e => {
  const b = e.target.closest('.mt-info-btn');
  if (!b || !b.dataset.tip) return;
  e.stopPropagation(); e.preventDefault();
  if (Date.now() - lastTipShowMs < 200) return; // mobile: keep tip shown after simulated mouseover
  if (tipAnchorKey === b.dataset.tip && ttip.classList.contains('open')) {
    hideTip(); tipAnchorKey = null;
  } else { showTipFor(b); }
});
document.addEventListener('click', e => {
  if (!e.target.closest('#mapPanel')) { hideTip(); tipAnchorKey = null; }
});

/* MAP header Save / Delete buttons (always visible) */
$('btnMapSaveHdr').addEventListener('click', saveMap);
$('btnExportTasks').addEventListener('click', exportTasksToNote);
$('btnMapExportNote').addEventListener('click', () => exportMapToNote(collectMapSave()));
$('btnMapDeleteHdr').addEventListener('click', () => $('btnMapDelete').click());

