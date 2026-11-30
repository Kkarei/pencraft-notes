/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/editor/calculator.js
 * Calculator tool
 *
 * Layer     : app-core/editor
 * Old file  : index.html lines 7114–7289   (old line = new line + +7100)
 * Functions : calcKey, tokDisp, calcRefresh, calcInsert, toggleCalc
 * State     : cIn, cTokens, cDone, cFullExpr, C_OPS
 * DOM ids   : btnCal, btnCalc, btnTbl, calPanel, calcClose, calcExpr, calcPanel, calcVal, ciExpr,
 *             ciRes, tblPanel
 * React     : `<CalculatorPanel/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L7114–L7289) ── */
/* ═══════════════════════════════
   CALCULATOR
═══════════════════════════════ */
let cIn       = '';    // number being typed
let cTokens   = [];    // ["3", "+", "4", "-", …] alternating numbers / operators
let cDone     = false; // true right after = was pressed
let cFullExpr = '';    // e.g. "3 + 4 = 7"  (set on =, cleared when new digit typed)

const C_OPS = { '+':'+', '-':'−', '*':'×', '/':'÷' };

function calcKey(k) {

  /* ── Clear ── */
  if (k === 'C') {
    cIn = ''; cTokens = []; cDone = false; cFullExpr = '';
    calcRefresh('0', ''); return;
  }

  /* ── Backspace ── */
  if (k === 'backspace') {
    if (cDone) { calcKey('C'); return; }
    if (cIn) {
      cIn = cIn.slice(0, -1);
    } else if (cTokens.length >= 2) {
      cTokens.splice(-1, 1);               // remove operator
      cIn = cTokens.splice(-1, 1)[0] || ''; // restore previous number
    }
    calcRefresh(cIn || '0', null); return;
  }

  /* ── Percent ── */
  if (k === '%') {
    const n = parseFloat(cIn || '0') / 100;
    cIn = '' + +n.toFixed(10);
    calcRefresh(cIn, null); return;
  }

  /* ── Operator ── */
  if (['+', '-', '*', '/'].includes(k)) {
    if (cDone) cDone = false;
    if (cIn || cTokens.length === 0) {
      cTokens.push(cIn || '0');
      cTokens.push(k);
      cIn = '';
    } else if (cTokens.length) {
      cTokens[cTokens.length - 1] = k; // replace last operator
    }
    calcRefresh(C_OPS[k], tokDisp()); return;
  }

  /* ── Equals ── */
  if (k === '=') {
    const lastNum = cIn || (cTokens.length >= 2 ? cTokens[cTokens.length - 2] : '0');
    const allTok  = [...cTokens, lastNum];
    if (allTok.length === 1) {
      cFullExpr = allTok[0];
      cIn = allTok[0]; cTokens = []; cDone = true;
      calcRefresh(allTok[0], allTok[0] + ' ='); return;
    }
    const evalStr = allTok.join('');
    const dispStr = tokDisp(allTok);
    try {
      if (!/^[\d+\-*/.]+$/.test(evalStr)) throw new Error();
      // eslint-disable-next-line no-new-func
      const result = Function('"use strict";return(' + evalStr + ')')();
      if (!isFinite(result)) throw new Error();
      const res = '' + +result.toFixed(10);
      cFullExpr = dispStr + ' = ' + res;
      cDone = true; cIn = res; cTokens = [];
      calcRefresh(res, dispStr + ' =');
    } catch {
      calcRefresh('Error', dispStr + ' =');
      cIn = ''; cTokens = []; cDone = false;
    }
    return;
  }

  /* ── Decimal ── */
  if (k === '.') {
    if (cDone) { cIn = '0'; cTokens = []; cDone = false; cFullExpr = ''; }
    if (!cIn.includes('.')) cIn = (cIn || '0') + '.';
    calcRefresh(cIn, null); return;
  }

  /* ── Digit ── */
  if ('0123456789'.includes(k)) {
    if (cDone) { cIn = ''; cTokens = []; cDone = false; cFullExpr = ''; }
    if (cIn.length >= 15) return;
    cIn = cIn === '0' ? k : cIn + k;
    calcRefresh(cIn, null);
  }
}

/* Build a human-readable expression from the tokens array */
function tokDisp(toks) {
  const t = toks || cTokens;
  return t.map((v, i) => i % 2 === 0 ? v : (' ' + C_OPS[v] + ' ')).join('');
}

/* Update display; pass null to leave that line unchanged */
function calcRefresh(val, expr) {
  if (val  !== null) $('calcVal').textContent  = val;
  if (expr !== null) $('calcExpr').textContent = expr;
}

/* Insert into the active note */
function calcInsert(mode) {
  if (!cur) { toast('Open a note first to insert', 'err'); return; }
  const val = $('calcVal').textContent;
  if (!val || val === 'Error') { toast('Nothing to insert', 'err'); return; }
  let text;
  if (mode === 'result') {
    text = val;
  } else {
    if (cDone) {
      /* = was pressed — join the top display ("3 + 4 =") with the result ("7") */
      const exprLine = $('calcExpr').textContent.trimEnd(); // e.g. "3 + 4 ="
      text = exprLine + ' ' + val;                          // "3 + 4 = 7"
    } else {
      /* Mid-expression, no = yet — insert what's built so far */
      const partial = (tokDisp() + cIn).trim();
      text = partial || val;
    }
  }
  editor.focus();
  document.execCommand('insertText', false, text);
  updateStats();
  scheduleSave();
  toast('Inserted: ' + text, 'ok');
}

/* Open / close the panel anchored below the toolbar button */
function toggleCalc() {
  const panel = $('calcPanel');
  const btn   = $('btnCalc');
  if (panel.classList.contains('calc-open')) {
    panel.classList.remove('calc-open');
    btn.classList.remove('on');
    return;
  }
  // Close calendar and table panels if open
  $('calPanel').classList.remove('cal-open');
  $('btnCal').classList.remove('on');
  $('tblPanel').classList.remove('tbl-open');
  $('btnTbl').classList.remove('on');
  const rect = btn.getBoundingClientRect();
  const pw   = 216;
  let   left = rect.left;
  if (left + pw > window.innerWidth - 8) left = window.innerWidth - pw - 8;
  panel.style.left = Math.max(8, left) + 'px';
  panel.style.top  = (rect.bottom + 6) + 'px';
  panel.classList.add('calc-open');
  btn.classList.add('on');
}

/* ── Calculator events ── */
$('btnCalc').addEventListener('click',  e => { e.stopPropagation(); toggleCalc(); });
$('calcClose').addEventListener('click', () => {
  $('calcPanel').classList.remove('calc-open');
  $('btnCalc').classList.remove('on');
});
$('calcPanel').querySelector('.calc-grid').addEventListener('click', e => {
  const btn = e.target.closest('[data-ck]');
  if (btn) calcKey(btn.dataset.ck);
});
$('ciExpr').addEventListener('click', () => calcInsert('expr'));
$('ciRes').addEventListener('click',  () => calcInsert('result'));

/* Close calc when clicking outside */
document.addEventListener('click', e => {
  if (!e.target.closest('#calcPanel') && !e.target.closest('#btnCalc')) {
    $('calcPanel').classList.remove('calc-open');
    $('btnCalc').classList.remove('on');
  }
});

