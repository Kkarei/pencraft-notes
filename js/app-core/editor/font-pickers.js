/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/editor/font-pickers.js
 * Font family / font size pickers
 *
 * Layer     : app-core/editor
 * Old file  : index.html lines 5871–6122   (old line = new line + +5855)
 * Functions : positionFontPanel, closeFontFamilyPanel, closeFontSizePanel, closeAllFontPanels,
 *             openFontFamilyPanel, openFontSizePanel, applyFontFamily, applyFontSize,
 *             syncFontPickers
 * State     : FONT_FAMILIES, FONT_SIZES
 * DOM ids   : btnFontFamily, btnFontSize, fontFamilyLabel, fontFamilyPanel, fontFamilyWrap,
 *             fontSizeLabel, fontSizePanel, fontSizeWrap
 * React     : `<FontFamilyPicker/>`, `<FontSizePicker/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L5871–L6122) ── */
/* ═══════════════════════════════════════════════════════════════
   FONT FAMILY & FONT SIZE PICKERS
   ───────────────────────────────────────────────────────────────
   Design notes:
   • Font list is curated: a few categories (sans-serif, serif,
     monospace, handwriting) with labels shown in their own face
     so the user sees an immediate preview.
   • Sizes are px values (8 – 72) rendered via an inline span so
     the editor stores clean markup instead of <font size="4">.
   • Both panels are fixed-position so they escape the toolbar's
     overflow:hidden clipping without needing a portal.
   • Closing: click outside OR pressing Escape OR opening the
     other picker closes any open panel.
═══════════════════════════════════════════════════════════════ */

const FONT_FAMILIES = [
  /* Sans-serif */
  { label: 'Default',           value: '',                   stack: '' },
  { label: 'Inter',             value: 'Inter',              stack: 'Inter, sans-serif' },
  { label: 'System UI',         value: 'system-ui',          stack: 'system-ui, sans-serif' },
  { label: 'Arial',             value: 'Arial',              stack: 'Arial, sans-serif' },
  { label: 'Helvetica Neue',    value: 'Helvetica Neue',     stack: '"Helvetica Neue", Helvetica, sans-serif' },
  { label: 'Trebuchet MS',      value: 'Trebuchet MS',       stack: '"Trebuchet MS", sans-serif' },
  { label: 'Verdana',           value: 'Verdana',            stack: 'Verdana, sans-serif' },
  { label: 'Tahoma',            value: 'Tahoma',             stack: 'Tahoma, sans-serif' },
  /* Serif */
  { label: 'Georgia',           value: 'Georgia',            stack: 'Georgia, serif' },
  { label: 'Palatino',          value: 'Palatino Linotype',  stack: '"Palatino Linotype", Palatino, serif' },
  { label: 'Times New Roman',   value: 'Times New Roman',    stack: '"Times New Roman", Times, serif' },
  { label: 'Garamond',          value: 'Garamond',           stack: 'Garamond, serif' },
  /* Monospace */
  { label: 'Courier New',       value: 'Courier New',        stack: '"Courier New", Courier, monospace' },
  { label: 'Consolas',          value: 'Consolas',           stack: 'Consolas, monospace' },
  { label: 'Lucida Console',    value: 'Lucida Console',     stack: '"Lucida Console", monospace' },
  /* Handwriting / display */
  { label: 'Comic Sans MS',     value: 'Comic Sans MS',      stack: '"Comic Sans MS", cursive' },
  { label: 'Impact',            value: 'Impact',             stack: 'Impact, sans-serif' },
];

const FONT_SIZES = [
  { label: '8',  px: 8  },
  { label: '10', px: 10 },
  { label: '12', px: 12 },
  { label: '14', px: 14 },
  { label: '16', px: 16 },
  { label: '18', px: 18 },
  { label: '20', px: 20 },
  { label: '24', px: 24 },
  { label: '28', px: 28 },
  { label: '32', px: 32 },
  { label: '36', px: 36 },
  { label: '48', px: 48 },
  { label: '60', px: 60 },
  { label: '72', px: 72 },
];

/* Build option elements once on load */
(function buildFontPanels() {
  const familyPanel = $('fontFamilyPanel');
  FONT_FAMILIES.forEach(f => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tb-font-opt';
    btn.dataset.fontFamily = f.value;
    btn.dataset.fontStack  = f.stack;
    btn.textContent = f.label;
    if (f.value) btn.style.fontFamily = f.stack;
    familyPanel.appendChild(btn);
  });

  const sizePanel = $('fontSizePanel');
  FONT_SIZES.forEach(s => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tb-font-opt';
    btn.dataset.fontPx = s.px;
    btn.textContent = s.label;
    sizePanel.appendChild(btn);
  });
})();

/* Position a panel flush with its trigger button, anchored below */
function positionFontPanel(triggerBtn, panel) {
  const r = triggerBtn.getBoundingClientRect();
  panel.style.top  = (r.bottom + 4) + 'px';
  panel.style.left = r.left + 'px';
  /* Flip left if it would clip the right edge */
  const pw = panel.offsetWidth || 170;
  if (r.left + pw > window.innerWidth - 8) {
    panel.style.left = Math.max(4, r.right - pw) + 'px';
  }
}

/* Open / close helpers */
function closeFontFamilyPanel() {
  $('fontFamilyPanel').classList.remove('open');
  $('btnFontFamily').classList.remove('open');
  $('btnFontFamily').setAttribute('aria-expanded', 'false');
}
function closeFontSizePanel() {
  $('fontSizePanel').classList.remove('open');
  $('btnFontSize').classList.remove('open');
  $('btnFontSize').setAttribute('aria-expanded', 'false');
}
function closeAllFontPanels() { closeFontFamilyPanel(); closeFontSizePanel(); }

function openFontFamilyPanel() {
  closeFontSizePanel();
  const panel = $('fontFamilyPanel');
  const btn   = $('btnFontFamily');
  panel.classList.add('open');
  btn.classList.add('open');
  btn.setAttribute('aria-expanded', 'true');
  positionFontPanel(btn, panel);
}
function openFontSizePanel() {
  closeFontFamilyPanel();
  const panel = $('fontSizePanel');
  const btn   = $('btnFontSize');
  panel.classList.add('open');
  btn.classList.add('open');
  btn.setAttribute('aria-expanded', 'true');
  positionFontPanel(btn, panel);
}

/* Apply font family to the current editor selection */
function applyFontFamily(stack) {
  editor.focus();
  if (!stack) {
    /* "Default" — remove any explicit fontFamily from selection */
    const sel = window.getSelection();
    if (sel && sel.rangeCount && !sel.isCollapsed) {
      /* Unwrap any <font face="..."> and strip font-family inline styles */
      document.execCommand('removeFormat', false, null);
    }
    return;
  }
  /* Use execCommand fontName; the browser inserts a <font face="..."> span
     which we immediately upgrade to a <span style="font-family:..."> */
  const sentinel = '___PCFONT___' + Date.now();
  document.execCommand('fontName', false, sentinel);
  editor.querySelectorAll(`font[face="${sentinel}"]`).forEach(el => {
    const span = document.createElement('span');
    span.style.fontFamily = stack;
    while (el.firstChild) span.appendChild(el.firstChild);
    el.parentNode.replaceChild(span, el);
  });
  scheduleSave();
}

/* Apply font size (px) to the current editor selection */
function applyFontSize(px) {
  editor.focus();
  /* Same sentinel trick: execCommand inserts <font size="N">,
     we replace it with a <span style="font-size:Npx"> immediately. */
  const sentinel = '___PCSIZE___' + Date.now();
  document.execCommand('fontName', false, sentinel);
  editor.querySelectorAll(`font[face="${sentinel}"]`).forEach(el => {
    const span = document.createElement('span');
    span.style.fontSize = px + 'px';
    while (el.firstChild) span.appendChild(el.firstChild);
    el.parentNode.replaceChild(span, el);
  });
  scheduleSave();
}

/* Sync picker labels + selected highlights to the caret's current font */
function syncFontPickers() {
  /* Resolve the computed fontFamily and fontSize at the caret */
  const sel = window.getSelection();
  let caretNode = null;
  if (sel && sel.rangeCount) {
    const r = sel.getRangeAt(0);
    caretNode = r.startContainer.nodeType === Node.TEXT_NODE
      ? r.startContainer.parentElement
      : r.startContainer;
  }
  /* Only sync when caret is inside the editor */
  if (!caretNode || !editor.contains(caretNode)) return;

  const cs = window.getComputedStyle(caretNode);
  const rawFamily = (cs.fontFamily || '').replace(/['"]/g, '').split(',')[0].trim();
  const rawSize   = parseFloat(cs.fontSize) || 0;

  /* Update family label */
  const familyLabel = $('fontFamilyLabel');
  const familyBtn   = $('btnFontFamily');
  /* Find the best matching family option */
  let bestFamily = null;
  FONT_FAMILIES.forEach(f => {
    if (f.value && rawFamily.toLowerCase().includes(f.value.toLowerCase())) bestFamily = f;
  });
  if (bestFamily) {
    familyLabel.textContent = bestFamily.label;
    familyLabel.style.fontFamily = bestFamily.stack;
    familyBtn.classList.add('active');
  } else {
    familyLabel.textContent = 'Font';
    familyLabel.style.fontFamily = '';
    familyBtn.classList.remove('active');
  }
  $('fontFamilyPanel').querySelectorAll('.tb-font-opt').forEach(opt => {
    const fv = opt.dataset.fontFamily || '';
    opt.classList.toggle('selected', bestFamily ? fv === bestFamily.value : fv === '');
  });

  /* Update size label */
  const sizeLabel = $('fontSizeLabel');
  const sizeBtn   = $('btnFontSize');
  const pxRound   = Math.round(rawSize);
  sizeLabel.textContent = pxRound ? String(pxRound) : 'Size';
  const hasCustomSize = FONT_SIZES.some(s => s.px === pxRound);
  sizeBtn.classList.toggle('active', hasCustomSize);
  $('fontSizePanel').querySelectorAll('.tb-font-opt').forEach(opt => {
    opt.classList.toggle('selected', parseInt(opt.dataset.fontPx) === pxRound);
  });
}

/* ── Event wiring ── */
$('btnFontFamily').addEventListener('click', () => {
  if ($('fontFamilyPanel').classList.contains('open')) closeFontFamilyPanel();
  else openFontFamilyPanel();
});
$('btnFontSize').addEventListener('click', () => {
  if ($('fontSizePanel').classList.contains('open')) closeFontSizePanel();
  else openFontSizePanel();
});

$('fontFamilyPanel').addEventListener('click', e => {
  const opt = e.target.closest('.tb-font-opt');
  if (!opt) return;
  applyFontFamily(opt.dataset.fontStack || '');
  closeFontFamilyPanel();
  editor.focus();
});
$('fontSizePanel').addEventListener('click', e => {
  const opt = e.target.closest('.tb-font-opt');
  if (!opt) return;
  applyFontSize(parseInt(opt.dataset.fontPx, 10));
  closeFontSizePanel();
  editor.focus();
});

/* Close panels on outside click or Escape */
document.addEventListener('click', e => {
  if (!$('fontFamilyWrap').contains(e.target)) closeFontFamilyPanel();
  if (!$('fontSizeWrap').contains(e.target))   closeFontSizePanel();
}, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeAllFontPanels();
});

