/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/editor/calendar.js
 * Calendar picker tool
 *
 * Layer     : app-core/editor
 * Old file  : index.html lines 7290–7435   (old line = new line + +7275)
 * Functions : renderCal, calInsert, toggleCal
 * State     : calYear, calMonth, calPicked, CAL_MONTHS
 * DOM ids   : btnCal, btnCalc, btnTbl, calClose, calGrid, calInsFull, calInsShort, calMonthSel,
 *             calNext, calPanel, calPrev, calSelDisp, calToday, calYearSel, calcPanel, expMenu,
 *             tblPanel
 * React     : `<CalendarPanel/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L7290–L7435) ── */
/* ═══════════════════════════════
   CALENDAR
═══════════════════════════════ */
let calYear   = new Date().getFullYear();
let calMonth  = new Date().getMonth(); // 0-11
let calPicked = null;                  // selected Date object

const CAL_MONTHS = ['January','February','March','April','May','June',
                    'July','August','September','October','November','December'];

function renderCal() {
  const today  = new Date();
  const first  = new Date(calYear, calMonth, 1).getDay(); // 0=Sun
  const days   = new Date(calYear, calMonth + 1, 0).getDate();
  const offset = first === 0 ? 6 : first - 1; // shift to Monday-first

  $('calMonthSel').value = calMonth;
  $('calYearSel').value  = calYear;

  let html = '';
  for (let i = 0; i < offset; i++) html += '<span class="cal-empty"></span>';
  for (let d = 1; d <= days; d++) {
    const dow     = (offset + d - 1) % 7; // 0=Mon … 5=Sat, 6=Sun
    const isToday = today.getDate()===d && today.getMonth()===calMonth && today.getFullYear()===calYear;
    const isSel   = calPicked && calPicked.getDate()===d && calPicked.getMonth()===calMonth && calPicked.getFullYear()===calYear;
    const isWknd  = dow === 5 || dow === 6;
    const cls = ['cal-day',
      isToday ? 'cal-today' : '',
      isSel   ? 'cal-sel'   : '',
      (isWknd && !isSel) ? 'cal-wknd' : ''
    ].filter(Boolean).join(' ');
    html += `<button class="${cls}" data-d="${d}">${d}</button>`;
  }
  $('calGrid').innerHTML = html;

  const disp = $('calSelDisp');
  if (calPicked) {
    disp.textContent = calPicked.toLocaleDateString('en-US',
      { weekday:'short', month:'short', day:'numeric', year:'numeric' });
    disp.style.color = 'var(--txt)';
  } else {
    disp.textContent = 'No date selected';
    disp.style.color = '';
  }
}

function calInsert(mode) {
  if (!cur)       { toast('Open a note first', 'err'); return; }
  if (!calPicked) { toast('Select a date first', 'err'); return; }
  const text = mode === 'short'
    ? calPicked.toLocaleDateString('en-US', { year:'numeric', month:'short', day:'numeric' })
    : calPicked.toLocaleDateString('en-US', { weekday:'long', year:'numeric', month:'long', day:'numeric' });
  editor.focus();
  document.execCommand('insertText', false, text);
  updateStats();
  scheduleSave();
  toast('Inserted: ' + text, 'ok');
}

function toggleCal() {
  const panel = $('calPanel');
  const btn   = $('btnCal');
  if (panel.classList.contains('cal-open')) {
    panel.classList.remove('cal-open');
    btn.classList.remove('on'); return;
  }
  // Close calculator and table panels if open
  $('calcPanel').classList.remove('calc-open');
  $('btnCalc').classList.remove('on');
  $('tblPanel').classList.remove('tbl-open');
  $('btnTbl').classList.remove('on');
  const rect = btn.getBoundingClientRect();
  const pw   = 248;
  let   left = rect.left;
  if (left + pw > window.innerWidth - 8) left = window.innerWidth - pw - 8;
  panel.style.left = Math.max(8, left) + 'px';
  panel.style.top  = (rect.bottom + 6) + 'px';
  panel.classList.add('cal-open');
  btn.classList.add('on');
  renderCal();
}

/* ── Calendar events ── */
$('btnCal').addEventListener('click',  e => { e.stopPropagation(); toggleCal(); });
$('calClose').addEventListener('click', () => { $('calPanel').classList.remove('cal-open'); $('btnCal').classList.remove('on'); });
$('calPrev').addEventListener('click',  () => { if (--calMonth < 0)  { calMonth = 11; calYear--; } renderCal(); });
$('calNext').addEventListener('click',  () => { if (++calMonth > 11) { calMonth = 0;  calYear++; } renderCal(); });
$('calToday').addEventListener('click', () => { const t = new Date(); calYear = t.getFullYear(); calMonth = t.getMonth(); renderCal(); });
$('calGrid').addEventListener('click', e => {
  const d = e.target.closest('[data-d]');
  if (!d) return;
  e.stopPropagation();
  calPicked = new Date(calYear, calMonth, +d.dataset.d);
  renderCal();
});
$('calInsShort').addEventListener('click', () => calInsert('short'));
$('calInsFull').addEventListener('click',  () => calInsert('full'));

/* Populate year select (current year −50 → +20) and wire both selects */
(function() {
  const ySel   = $('calYearSel');
  const thisYr = new Date().getFullYear();
  for (let y = thisYr - 50; y <= thisYr + 20; y++) {
    const o = document.createElement('option');
    o.value = y; o.textContent = y; ySel.appendChild(o);
  }
  ySel.value = calYear;
})();
$('calMonthSel').addEventListener('change', () => { calMonth = +$('calMonthSel').value; renderCal(); });
$('calYearSel').addEventListener('change',  () => { calYear  = +$('calYearSel').value;  renderCal(); });

/* Close calendar when clicking outside */
document.addEventListener('click', e => {
  if (!e.target.closest('#calPanel') && !e.target.closest('#btnCal')) {
    $('calPanel').classList.remove('cal-open');
    $('btnCal').classList.remove('on');
  }
});

/* Global keyboard shortcuts */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.overlay.open').forEach(o => o.classList.remove('open'));
    $('expMenu').classList.remove('open');
    toggleSidebar(false);
    $('calcPanel').classList.remove('calc-open');
    $('btnCalc').classList.remove('on');
    $('calPanel').classList.remove('cal-open');
    $('btnCal').classList.remove('on');
    $('tblPanel').classList.remove('tbl-open');
    $('btnTbl').classList.remove('on');
    closeAllFolderMenus();
    closeFabMenu();
    closeHomeSortMenu();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'n' && document.activeElement !== editor) {
    if (e.shiftKey) {
      e.preventDefault();
      const parentId = currentView.type === 'folder' ? currentView.id : null;
      openFolderModal({ mode: 'create', parentId });
    } else {
      e.preventDefault(); createNote();
    }
  }
});

