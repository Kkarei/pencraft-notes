/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/editor/table-tool.js
 * Table insert + resize/move tool
 *
 * Layer     : app-core/editor
 * Old file  : index.html lines 7436–7757   (old line = new line + +7419)
 * Functions : doInsertTable, ptbPoint, ptbBindMove, ptbCurrentColW, ptbCurrentRowH,
 *             ptbApplyAllCols, ptbApplyAllRows, ptbAddRow, ptbRemoveRow, ptbAddCol, ptbRemoveCol,
 *             ptbStart, ptbReveal, ptbDrag, ptbResizeRows, ptbResizeCols, ptbResizeCorner,
 *             toggleTbl
 * State     : PTB_LIMITS
 * DOM ids   : btnCal, btnCalc, btnTbl, calPanel, calcPanel, tblClose, tblColW, tblCols, tblGrid,
 *             tblInsert, tblLabel, tblPanel, tblRowH, tblRows
 * React     : `<TableTool/>` + editor plugin.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L7436–L7757) ── */
/* ═══════════════════════════════
   TABLE TOOL
═══════════════════════════════ */
(function buildTblGrid() {
  const grid = $('tblGrid');
  for (let r = 1; r <= 8; r++) {
    for (let c = 1; c <= 8; c++) {
      const el = document.createElement('div');
      el.className = 'tg-cell';
      el.dataset.r = r; el.dataset.c = c;
      grid.appendChild(el);
    }
  }
})();

$('tblGrid').addEventListener('mouseover', e => {
  const cell = e.target.closest('.tg-cell');
  if (!cell) return;
  const r = +cell.dataset.r, c = +cell.dataset.c;
  $('tblLabel').textContent = `${r} row${r>1?'s':''} × ${c} col${c>1?'s':''}`;
  $('tblRows').value = r; $('tblCols').value = c;
  $('tblGrid').querySelectorAll('.tg-cell').forEach(ce =>
    ce.classList.toggle('tg-hi', +ce.dataset.r <= r && +ce.dataset.c <= c));
});
$('tblGrid').addEventListener('mouseleave', () => {
  $('tblGrid').querySelectorAll('.tg-cell').forEach(ce => ce.classList.remove('tg-hi'));
  $('tblLabel').textContent = 'Hover to select size';
});
$('tblGrid').addEventListener('click', e => {
  if (e.target.closest('.tg-cell')) { e.stopPropagation(); doInsertTable(); }
});
$('tblInsert').addEventListener('click', doInsertTable);
$('tblClose').addEventListener('click', () => {
  $('tblPanel').classList.remove('tbl-open');
  $('btnTbl').classList.remove('on');
});

function doInsertTable() {
  if (!cur) { toast('Open a note first', 'err'); return; }
  // Defaults — every new table starts identical for a consistent look.
  const DEFAULT_ROWS = 3, DEFAULT_COLS = 3;
  const DEFAULT_COLW = 110, DEFAULT_ROWH = 32;

  // Allow user overrides from the panel inputs but fall back to defaults.
  const rows = Math.max(1, parseInt($('tblRows').value) || DEFAULT_ROWS);
  const cols = Math.max(1, parseInt($('tblCols').value) || DEFAULT_COLS);
  const rowH = Math.max(20, parseInt($('tblRowH').value) || DEFAULT_ROWH);
  const colW = Math.max(40, parseInt($('tblColW').value) || DEFAULT_COLW);

  const tdBase =
    `border:1px solid var(--border2);padding:5px 8px;` +
    `width:${colW}px;min-width:${colW}px;max-width:${colW}px;` +
    `height:${rowH}px;` +
    `word-break:break-word;vertical-align:top;white-space:normal;`;

  let tRows = '';
  for (let r = 0; r < rows; r++) {
    tRows += '<tr>';
    for (let c = 0; c < cols; c++) {
      const hdr = r === 0 ? 'background:var(--bg4);font-weight:500;' : '';
      tRows += `<td contenteditable="true" style="${tdBase}${hdr}"><br></td>`;
    }
    tRows += '</tr>';
  }

  const html =
    `<br><div class="ptb" contenteditable="false" data-colw="${colW}" data-rowh="${rowH}" style="transform:translate(0px,0px)">` +
      `<div class="ptb-inner">` +
        `<div class="ptb-bar">` +
          `<span class="ptb-hint">⠿ Drag to move</span>` +
          `<button class="ptb-x" title="Remove table">×</button>` +
        `</div>` +
        `<div class="ptb-tbl-wrap">` +
          `<table style="border-collapse:collapse;table-layout:fixed;margin:0"><tbody>${tRows}</tbody></table>` +
        `</div>` +
        `<div class="ptb-rcol">` +
          `<button class="ptb-btn ptb-col-add" title="Add column">+</button>` +
          `<div class="ptb-rgrip ptb-col-grip" title="Drag to resize columns"></div>` +
          `<button class="ptb-btn ptb-col-rem" title="Remove last column">−</button>` +
        `</div>` +
        `<div class="ptb-rrow">` +
          `<button class="ptb-btn ptb-row-add" title="Add row">+</button>` +
          `<div class="ptb-rgrip ptb-row-grip" title="Drag to resize rows"></div>` +
          `<button class="ptb-btn ptb-row-rem" title="Remove last row">−</button>` +
        `</div>` +
        `<div class="ptb-corner" title="Drag to resize table"></div>` +
      `</div>` +
    `</div><br>`;

  editor.focus();
  document.execCommand('insertHTML', false, html);
  updateStats(); scheduleSave();
  $('tblPanel').classList.remove('tbl-open');
  $('btnTbl').classList.remove('on');
  toast(`${rows}×${cols} table inserted`, 'ok');
}

/* ── Table interactions: delete · add/remove rows+cols · resize · drag-to-move ──
   All handlers support both mouse and touch events. Position, row count,
   column count, row height and column width all live in the DOM as inline
   styles / dataset attributes, so saving editor.innerHTML persists them. */

const PTB_LIMITS = { colMin: 40, colMax: 480, rowMin: 20, rowMax: 240 };

/* Pointer helpers (mouse + touch unified) */
function ptbPoint(ev) {
  if (ev.touches && ev.touches[0]) return { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
  if (ev.changedTouches && ev.changedTouches[0]) return { x: ev.changedTouches[0].clientX, y: ev.changedTouches[0].clientY };
  return { x: ev.clientX, y: ev.clientY };
}
function ptbBindMove(onMove, onUp) {
  const move = ev => { onMove(ev); if (ev.cancelable) ev.preventDefault(); };
  const up   = ev => {
    document.removeEventListener('mousemove', move);
    document.removeEventListener('mouseup', up);
    document.removeEventListener('touchmove', move);
    document.removeEventListener('touchend', up);
    document.removeEventListener('touchcancel', up);
    onUp(ev);
  };
  document.addEventListener('mousemove', move);
  document.addEventListener('mouseup', up);
  document.addEventListener('touchmove', move, { passive: false });
  document.addEventListener('touchend', up);
  document.addEventListener('touchcancel', up);
}

/* Click handlers — delete · add/remove rows · add/remove cols */
editor.addEventListener('click', e => {
  const wrap = e.target.closest('.ptb');
  if (!wrap) return;
  if (e.target.closest('.ptb-x'))       { wrap.remove(); updateStats(); scheduleSave(); return; }
  const tbl = wrap.querySelector('table');
  if (e.target.closest('.ptb-row-add')) { ptbAddRow(tbl); scheduleSave(); }
  else if (e.target.closest('.ptb-row-rem')) { ptbRemoveRow(tbl); scheduleSave(); }
  else if (e.target.closest('.ptb-col-add')) { ptbAddCol(tbl); scheduleSave(); }
  else if (e.target.closest('.ptb-col-rem')) { ptbRemoveCol(tbl); scheduleSave(); }
  updateStats();
});

function ptbCurrentColW(wrap) { return parseInt(wrap.dataset.colw) || 110; }
function ptbCurrentRowH(wrap) { return parseInt(wrap.dataset.rowh) || 32; }

function ptbApplyAllCols(wrap, w) {
  wrap.dataset.colw = w;
  wrap.querySelectorAll('table td').forEach(td => {
    td.style.width = w + 'px';
    td.style.minWidth = w + 'px';
    td.style.maxWidth = w + 'px';
  });
}
function ptbApplyAllRows(wrap, h) {
  wrap.dataset.rowh = h;
  wrap.querySelectorAll('table td').forEach(td => { td.style.height = h + 'px'; });
}

function ptbAddRow(tbl) {
  const wrap = tbl.closest('.ptb');
  const w = ptbCurrentColW(wrap), h = ptbCurrentRowH(wrap);
  const tr = document.createElement('tr');
  const cols = tbl.querySelector('tr').children.length;
  for (let c = 0; c < cols; c++) {
    const td = document.createElement('td');
    td.contentEditable = 'true';
    td.style.cssText = `border:1px solid var(--border2);padding:5px 8px;width:${w}px;min-width:${w}px;max-width:${w}px;height:${h}px;word-break:break-word;vertical-align:top;white-space:normal;`;
    td.innerHTML = '<br>';
    tr.appendChild(td);
  }
  tbl.querySelector('tbody').appendChild(tr);
}
function ptbRemoveRow(tbl) {
  const rows = tbl.querySelectorAll('tr');
  if (rows.length <= 1) return;
  rows[rows.length - 1].remove();
}
function ptbAddCol(tbl) {
  const wrap = tbl.closest('.ptb');
  const w = ptbCurrentColW(wrap), h = ptbCurrentRowH(wrap);
  tbl.querySelectorAll('tr').forEach((row, i) => {
    const td = document.createElement('td');
    td.contentEditable = 'true';
    const hdr = i === 0 ? 'background:var(--bg4);font-weight:500;' : '';
    td.style.cssText = `border:1px solid var(--border2);padding:5px 8px;width:${w}px;min-width:${w}px;max-width:${w}px;height:${h}px;word-break:break-word;vertical-align:top;white-space:normal;${hdr}`;
    td.innerHTML = '<br>';
    row.appendChild(td);
  });
}
function ptbRemoveCol(tbl) {
  const firstRow = tbl.querySelector('tr');
  if (firstRow.children.length <= 1) return;
  tbl.querySelectorAll('tr').forEach(row => row.lastElementChild && row.lastElementChild.remove());
}

/* Pointer-down dispatcher — drag (header), row-resize, col-resize, free corner-resize */
function ptbStart(e) {
  const wrap = e.target.closest('.ptb');
  if (!wrap) return;

  // Header drag (avoid the close × button)
  const bar = e.target.closest('.ptb-bar');
  if (bar && !e.target.closest('.ptb-x')) { e.preventDefault(); ptbDrag(e, wrap, bar); return; }

  if (e.target.closest('.ptb-btn')) return; // let click fire

  if (e.target.closest('.ptb-row-grip')) { e.preventDefault(); ptbResizeRows(e, wrap, e.target.closest('.ptb-row-grip')); return; }
  if (e.target.closest('.ptb-col-grip')) { e.preventDefault(); ptbResizeCols(e, wrap, e.target.closest('.ptb-col-grip')); return; }
  if (e.target.closest('.ptb-corner'))   { e.preventDefault(); ptbResizeCorner(e, wrap, e.target.closest('.ptb-corner')); return; }
}
editor.addEventListener('mousedown', ptbStart);
editor.addEventListener('touchstart', ptbStart, { passive: false });

/* Touch/click reveal: show controls on the touched table, hide others */
function ptbReveal(e) {
  const wrap = e.target.closest('.ptb');
  document.querySelectorAll('.ptb.ptb-show').forEach(el => { if (el !== wrap) el.classList.remove('ptb-show'); });
  if (wrap) wrap.classList.add('ptb-show');
}
document.addEventListener('touchstart', ptbReveal, { passive: true });
document.addEventListener('mousedown', ptbReveal);

/* Drag-to-move: store translate offset on inline style so it persists with HTML save */
function ptbDrag(e, wrap, bar) {
  const start = ptbPoint(e);
  const m = (wrap.style.transform || '').match(/translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)/);
  const x0 = m ? parseFloat(m[1]) : 0;
  const y0 = m ? parseFloat(m[2]) : 0;
  let moved = false;
  bar.classList.add('ptb-bar-active');

  ptbBindMove(ev => {
    const p = ptbPoint(ev);
    const dx = p.x - start.x, dy = p.y - start.y;
    if (!moved && Math.hypot(dx, dy) > 4) { moved = true; wrap.classList.add('ptb-dragging'); }
    if (moved) wrap.style.transform = `translate(${x0 + dx}px, ${y0 + dy}px)`;
  }, () => {
    wrap.classList.remove('ptb-dragging');
    bar.classList.remove('ptb-bar-active');
    if (moved) { updateStats(); scheduleSave(); }
  });
}

/* Row-resize: drag up = smaller, drag down = bigger; uniform across all rows */
function ptbResizeRows(e, wrap, grip) {
  const start = ptbPoint(e);
  const startH = ptbCurrentRowH(wrap);
  grip.classList.add('ptb-active');
  wrap.classList.add('ptb-resizing');
  ptbBindMove(ev => {
    const dy = ptbPoint(ev).y - start.y;
    const h = Math.max(PTB_LIMITS.rowMin, Math.min(PTB_LIMITS.rowMax, startH + dy));
    ptbApplyAllRows(wrap, Math.round(h));
  }, () => {
    grip.classList.remove('ptb-active');
    wrap.classList.remove('ptb-resizing');
    updateStats(); scheduleSave();
  });
}

function ptbResizeCols(e, wrap, grip) {
  const start = ptbPoint(e);
  const startW = ptbCurrentColW(wrap);
  grip.classList.add('ptb-active');
  wrap.classList.add('ptb-resizing');
  ptbBindMove(ev => {
    const dx = ptbPoint(ev).x - start.x;
    const w = Math.max(PTB_LIMITS.colMin, Math.min(PTB_LIMITS.colMax, startW + dx));
    ptbApplyAllCols(wrap, Math.round(w));
  }, () => {
    grip.classList.remove('ptb-active');
    wrap.classList.remove('ptb-resizing');
    updateStats(); scheduleSave();
  });
}

/* Corner free-resize: scales rows + columns proportionally based on
   the larger of horizontal / vertical drag distance. */
function ptbResizeCorner(e, wrap, corner) {
  const start = ptbPoint(e);
  const startW = ptbCurrentColW(wrap);
  const startH = ptbCurrentRowH(wrap);
  corner.classList.add('ptb-active');
  wrap.classList.add('ptb-resizing');
  ptbBindMove(ev => {
    const p = ptbPoint(ev);
    const dx = p.x - start.x, dy = p.y - start.y;
    // Average horizontal & vertical drag → uniform scaling factor
    const scale = 1 + ((dx / (startW * 3)) + (dy / (startH * 6))) / 2 * 2;
    const w = Math.max(PTB_LIMITS.colMin, Math.min(PTB_LIMITS.colMax, Math.round(startW * scale)));
    const h = Math.max(PTB_LIMITS.rowMin, Math.min(PTB_LIMITS.rowMax, Math.round(startH * scale)));
    ptbApplyAllCols(wrap, w);
    ptbApplyAllRows(wrap, h);
  }, () => {
    corner.classList.remove('ptb-active');
    wrap.classList.remove('ptb-resizing');
    updateStats(); scheduleSave();
  });
}

function toggleTbl() {
  const panel = $('tblPanel'), btn = $('btnTbl');
  if (panel.classList.contains('tbl-open')) {
    panel.classList.remove('tbl-open'); btn.classList.remove('on'); return;
  }
  $('calcPanel').classList.remove('calc-open'); $('btnCalc').classList.remove('on');
  $('calPanel').classList.remove('cal-open');   $('btnCal').classList.remove('on');
  const rect = btn.getBoundingClientRect();
  const pw   = 264;
  let   left = rect.left;
  if (left + pw > window.innerWidth - 8) left = window.innerWidth - pw - 8;
  panel.style.left = Math.max(8, left) + 'px';
  panel.style.top  = (rect.bottom + 6) + 'px';
  panel.classList.add('tbl-open'); btn.classList.add('on');
}

$('btnTbl').addEventListener('click', e => { e.stopPropagation(); toggleTbl(); });
document.addEventListener('click', e => {
  if (!e.target.closest('#tblPanel') && !e.target.closest('#btnTbl')) {
    $('tblPanel').classList.remove('tbl-open');
    $('btnTbl').classList.remove('on');
  }
});

