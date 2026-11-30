/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/money-manager/money-manager.js
 * Expense trackers (Money Manager)
 *
 * Layer     : app-core/money-manager
 * Old file  : index.html lines 8545–8781   (old line = new line + +8522)
 * Functions : loadTrackers, persistTrackers, getTracker, createTracker, deleteTracker,
 *             trackerBalance, trackerTotalInc, trackerTotalExp, fmtAmt, updateMMBadge,
 *             openMMPanel, closeMMPanel, showMMDashboard, renderMMDashboard, openTrackerDetail,
 *             renderTrackerDetail, refreshBalance, renderEntries, mmEntryRow, saveEntryField,
 *             addEntry, exportTrackerToNote, mmBindEntries
 * State     : MM_KEY, trackers, curTrackerId
 * DOM ids   : btnAddExpense, btnAddIncome, btnCancelMMNote, btnCancelTracker, btnCreateTracker,
 *             btnMM, btnMMBack, btnMMClose, btnMMDeleteTracker, btnMMExport, btnNewTracker,
 *             btnSaveMMNote, btnSbMM, mapPanel, mmAddExpAmt, mmAddFromNoteModal, mmAddIncAmt,
 *             mmBadge, mmBalanceAmt, mmDashboard, mmDetailDesc, mmDetailTitle, mmExpenseRows,
 *             mmIncomeRows, mmNewDesc, mmNewGoal, mmNewTarget, mmNewTrackerModal, mmNoteAmount,
 *             mmNoteName, mmNoteTracker, mmPanel, mmProgFill, mmProgPct, mmSearchInp, mmTargetLbl,
 *             mmTargetRow, mmTotalExp, mmTotalExpFoot, mmTotalInc, …
 * React     : `<MoneyManagerPanel/>` + `trackersSlice`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L8545–L8781) ── */
/* ═══════════════════════════════════════════════
   MONEY MANAGER SYSTEM
═══════════════════════════════════════════════ */
const MM_KEY = 'pencraft_mm_v1';
let trackers     = [];
let curTrackerId = null;

function loadTrackers()    { try { trackers = JSON.parse(idbStorage.getItem(MM_KEY)||'[]'); } catch { trackers=[]; } }
function persistTrackers() { try { idbStorage.setItem(MM_KEY, JSON.stringify(trackers)); } catch {} }
function getTracker(id)    { return trackers.find(t=>t.id===id); }

function createTracker(goal, desc, target) {
  const t = { id:uid(), goal, description:desc||'', targetAmount:target||null, income:[], expenses:[], created:Date.now(), modified:Date.now() };
  trackers.push(t); persistTrackers(); updateMMBadge(); return t;
}
function deleteTracker(id) {
  trackers = trackers.filter(t=>t.id!==id); persistTrackers(); updateMMBadge();
}
function trackerBalance(t) { return trackerTotalInc(t) - trackerTotalExp(t); }
function trackerTotalInc(t){ return t.income.reduce((s,e)=>s+(parseFloat(e.amount)||0),0); }
function trackerTotalExp(t){ return t.expenses.reduce((s,e)=>s+(parseFloat(e.amount)||0),0); }
function fmtAmt(n)         { return Number(n).toLocaleString('en-KE',{minimumFractionDigits:0,maximumFractionDigits:0}); }

function updateMMBadge() {
  const b=$('mmBadge'); if(!b) return;
  b.textContent = trackers.length; b.style.display = trackers.length>0?'inline-flex':'none';
}

/* ── Open / Close ── */
function openMMPanel() {
  closeTodoPanel(); closeMapPanel();
  $('mmPanel').classList.add('panel-open');
  $('panelOverlay').classList.add('open');
  $('btnSbMM').classList.add('active');
  if($('btnMM')) $('btnMM').classList.add('on');
  showMMDashboard();
}
function closeMMPanel() {
  $('mmPanel').classList.remove('panel-open');
  $('btnSbMM').classList.remove('active');
  if($('btnMM')) $('btnMM').classList.remove('on');
  if(!$('todoPanel').classList.contains('panel-open') && !$('mapPanel').classList.contains('panel-open'))
    $('panelOverlay').classList.remove('open');
}

/* ── Dashboard ── */
function showMMDashboard() {
  curTrackerId = null;
  $('mmDashboard').style.display   = 'flex';
  $('mmTrackerView').style.display = 'none';
  renderMMDashboard();
}
function renderMMDashboard() {
  const q = ($('mmSearchInp').value||'').toLowerCase().trim();
  let rows = trackers;
  if (q) rows = trackers.filter(t =>
    t.goal.toLowerCase().includes(q) ||
    (t.description||'').toLowerCase().includes(q) ||
    t.income.some(e=>e.name.toLowerCase().includes(q)) ||
    t.expenses.some(e=>e.name.toLowerCase().includes(q))
  );
  const list = $('mmTrackerList');
  if (!rows.length) {
    list.innerHTML = `<div class="panel-empty"><div class="panel-empty-ico"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M21 7H3a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1z"/><path d="M1 10h22"/></svg></div><div>${q?'No results found.':'No trackers yet.<br>Click <strong style="color:var(--txt2)">+ New</strong> to create one.'}</div></div>`;
    return;
  }
  list.innerHTML = rows.map(t => {
    const bal=trackerBalance(t); const balCls=bal>0?'mm-bal-pos':bal<0?'mm-bal-neg':'mm-bal-zero';
    return `<div class="mm-card" data-trid="${t.id}">
      <div class="mm-card-top">
        <div class="mm-card-title">${esc(t.goal)}</div>
        <button class="mm-card-del" data-mmdel="${t.id}"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
      </div>
      ${t.description?`<div class="mm-card-desc">${esc(t.description)}</div>`:''}
      <div class="mm-card-bal ${balCls}">Balance: ${fmtAmt(bal)}</div>
      <div class="mm-card-stats">
        <span class="mm-card-stat">Income: ${t.income.length} entr${t.income.length===1?'y':'ies'}</span>
        <span class="mm-card-stat">·</span>
        <span class="mm-card-stat">Expenses: ${t.expenses.length} entr${t.expenses.length===1?'y':'ies'}</span>
        <span class="mm-card-stat">·</span>
        <span class="mm-card-stat">${new Date(t.created).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</span>
      </div>
    </div>`;
  }).join('');
}

/* ── Tracker Detail ── */
function openTrackerDetail(id) {
  const t=getTracker(id); if(!t) return;
  curTrackerId=id;
  $('mmDashboard').style.display   = 'none';
  $('mmTrackerView').style.display = 'flex';
  renderTrackerDetail(t);
}
function renderTrackerDetail(t) {
  $('mmDetailTitle').textContent = t.goal;
  $('mmDetailDesc').textContent  = t.description||'';
  $('mmDetailDesc').style.display = t.description?'':'none';
  refreshBalance(t); renderEntries(t);
}
function refreshBalance(t) {
  const bal=trackerBalance(t), inc=trackerTotalInc(t), exp=trackerTotalExp(t);
  const el=$('mmBalanceAmt');
  el.textContent = fmtAmt(bal);
  el.className   = 'mm-balance-amount '+(bal>0?'mm-bal-pos':bal<0?'mm-bal-neg':'mm-bal-zero');
  if (t.targetAmount && t.targetAmount>0) {
    const pct=Math.min(100,Math.round(inc/t.targetAmount*100));
    $('mmTargetLbl').textContent  = `${fmtAmt(inc)} / ${fmtAmt(t.targetAmount)}`;
    $('mmProgFill').style.width   = pct+'%';
    $('mmProgPct').textContent    = pct+'%';
    $('mmTargetRow').style.display = '';
  } else { $('mmTargetRow').style.display='none'; }
  $('mmTotalInc').textContent     = fmtAmt(inc);
  $('mmTotalIncFoot').textContent = fmtAmt(inc);
  $('mmTotalExp').textContent     = fmtAmt(exp);
  $('mmTotalExpFoot').textContent = fmtAmt(exp);
}
function renderEntries(t) {
  $('mmIncomeRows').innerHTML  = t.income.map(e=>mmEntryRow(e,'inc')).join('');
  $('mmExpenseRows').innerHTML = t.expenses.map(e=>mmEntryRow(e,'exp')).join('');
}
function mmEntryRow(e, type) {
  return `<div class="mm-entry-row" data-erow="${e.id}" data-etype="${type}">
    <input class="mm-entry-name" value="${esc(e.name)}" placeholder="Name…" data-ename="${e.id}">
    <input class="mm-entry-amount" value="${e.amount}" type="number" min="0" placeholder="0" data-eamt="${e.id}">
    <button class="mm-entry-del-btn" data-edel="${e.id}" data-etype="${type}">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </button>
  </div>`;
}
function saveEntryField(eid, field, value) {
  const t=getTracker(curTrackerId); if(!t) return;
  const e=t.income.find(e=>e.id===eid)||t.expenses.find(e=>e.id===eid); if(!e) return;
  e[field] = field==='amount'?parseFloat(value)||0:value;
  t.modified=Date.now(); persistTrackers(); refreshBalance(t);
}
function addEntry(type) {
  const t=getTracker(curTrackerId); if(!t) return;
  const nameEl=$(type==='inc'?'mmAddIncName':'mmAddExpName');
  const amtEl =$(type==='inc'?'mmAddIncAmt' :'mmAddExpAmt');
  const name=nameEl.value.trim(), amount=parseFloat(amtEl.value)||0;
  if(!name){toast('Enter a name','err');return;}
  const entry={id:uid(),name,amount};
  if(type==='inc') t.income.push(entry); else t.expenses.push(entry);
  t.modified=Date.now(); persistTrackers();
  renderEntries(t); refreshBalance(t);
  nameEl.value=''; amtEl.value=''; nameEl.focus();
}

/* ── Export to note ── */
function exportTrackerToNote() {
  const t=getTracker(curTrackerId); if(!t) return;
  const bal=trackerBalance(t), inc=trackerTotalInc(t), exp=trackerTotalExp(t);
  let c=`<h2>${esc(t.goal)}</h2>`;
  if(t.description) c+=`<p>${esc(t.description)}</p>`;
  c+=`<p><strong>Balance: ${fmtAmt(bal)}</strong></p>`;
  if(t.targetAmount) c+=`<p>Target: ${fmtAmt(t.targetAmount)} · Progress: ${Math.min(100,Math.round(inc/t.targetAmount*100))}%</p>`;
  c+=`<table><tr><th>Income Source</th><th>Amount</th></tr>`;
  t.income.forEach(e=>{ c+=`<tr><td>${esc(e.name)}</td><td>${fmtAmt(e.amount)}</td></tr>`; });
  c+=`<tr><td><strong>Total Income</strong></td><td><strong>${fmtAmt(inc)}</strong></td></tr></table>`;
  c+=`<table><tr><th>Expense</th><th>Amount</th></tr>`;
  t.expenses.forEach(e=>{ c+=`<tr><td>${esc(e.name)}</td><td>${fmtAmt(e.amount)}</td></tr>`; });
  c+=`<tr><td><strong>Total Expenses</strong></td><td><strong>${fmtAmt(exp)}</strong></td></tr></table>`;
  const n={id:uid(),title:t.goal,content:c,created:Date.now(),modified:Date.now(),
    dateTime:Date.now(),dateMode:'auto',pinned:false,tags:[],color:null,
    folderId:currentView.type==='folder'?currentView.id:null,archived:false,deletedAt:null};
  notes.unshift(n); persist(); renderList(); renderFolderTree(); openNote(n.id); closeMMPanel();
  toast('Exported to note ✓','ok');
}

/* ── Event handlers ── */
$('btnSbMM').addEventListener('click',()=>{ $('mmPanel').classList.contains('panel-open')?closeMMPanel():openMMPanel(); });
$('btnMMClose').addEventListener('click',closeMMPanel);
$('btnMMBack').addEventListener('click',showMMDashboard);
$('mmSearchInp').addEventListener('input',renderMMDashboard);
$('btnNewTracker').addEventListener('click',()=>{ $('mmNewGoal').value=''; $('mmNewDesc').value=''; $('mmNewTarget').value=''; $('mmNewTrackerModal').classList.add('open'); setTimeout(()=>$('mmNewGoal').focus(),50); });
$('btnCreateTracker').addEventListener('click',()=>{
  const goal=$('mmNewGoal').value.trim();
  if(!goal){toast('Enter a goal/target','err');return;}
  const t=createTracker(goal,$('mmNewDesc').value.trim(),parseFloat($('mmNewTarget').value)||null);
  $('mmNewTrackerModal').classList.remove('open');
  openTrackerDetail(t.id);
});
$('btnCancelTracker').addEventListener('click', () => $('mmNewTrackerModal').classList.remove('open'));
// Enter key submits the new tracker form
['mmNewGoal','mmNewDesc','mmNewTarget'].forEach(id => {
  $(id).addEventListener('keydown', e => { if (e.key === 'Enter') $('btnCreateTracker').click(); });
});
$('mmTrackerList').addEventListener('click',e=>{
  const del=e.target.closest('[data-mmdel]'), card=e.target.closest('.mm-card');
  if(del){e.stopPropagation();if(!confirm('Delete this tracker and all its entries?'))return;deleteTracker(del.dataset.mmdel);renderMMDashboard();return;}
  if(card) openTrackerDetail(card.dataset.trid);
});
$('btnAddIncome').addEventListener('click',()=>addEntry('inc'));
$('btnAddExpense').addEventListener('click',()=>addEntry('exp'));
$('mmAddIncAmt').addEventListener('keydown',e=>{ if(e.key==='Enter') addEntry('inc'); });
$('mmAddExpAmt').addEventListener('keydown',e=>{ if(e.key==='Enter') addEntry('exp'); });
$('btnMMDeleteTracker').addEventListener('click',()=>{
  if(!curTrackerId||!confirm('Delete this tracker and all entries?'))return;
  deleteTracker(curTrackerId); showMMDashboard(); toast('Tracker deleted');
});
$('btnMMExport').addEventListener('click',exportTrackerToNote);
/* Inline entry edit (blur to save) + delete */
function mmBindEntries(el) {
  el.addEventListener('blur',e=>{
    const ne=e.target.closest('[data-ename]'), ae=e.target.closest('[data-eamt]');
    if(ne) saveEntryField(ne.dataset.ename,'name',ne.value);
    if(ae) saveEntryField(ae.dataset.eamt,'amount',ae.value);
  },true);
  el.addEventListener('click',e=>{
    const d=e.target.closest('[data-edel]'); if(!d) return;
    const t=getTracker(curTrackerId); if(!t) return;
    if(d.dataset.etype==='inc') t.income=t.income.filter(e=>e.id!==d.dataset.edel);
    else                        t.expenses=t.expenses.filter(e=>e.id!==d.dataset.edel);
    t.modified=Date.now(); persistTrackers(); renderEntries(t); refreshBalance(t);
  });
}
mmBindEntries($('mmIncomeRows'));
mmBindEntries($('mmExpenseRows'));
/* Add from note modal */
$('btnSaveMMNote').addEventListener('click',()=>{
  const trid=$('mmNoteTracker').value;
  const type=document.querySelector('input[name="mmNoteType"]:checked')?.value||'income';
  const name=$('mmNoteName').value.trim();
  const amount=parseFloat($('mmNoteAmount').value)||0;
  if(!trid){toast('Select a tracker','err');return;}
  if(!name){toast('Enter a name','err');return;}
  if(!amount){toast('Enter an amount','err');return;}
  const t=getTracker(trid); if(!t) return;
  const entry={id:uid(),name,amount};
  if(type==='income') t.income.push(entry); else t.expenses.push(entry);
  t.modified=Date.now(); persistTrackers();
  $('mmAddFromNoteModal').classList.remove('open');
  toast(`Added: ${name} — ${fmtAmt(amount)} ✓`,'ok');
});
$('btnCancelMMNote').addEventListener('click',()=>$('mmAddFromNoteModal').classList.remove('open'));

