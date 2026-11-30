/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/editor/auto-list.js
 * Auto-numbered / bulleted list behaviour
 *
 * Layer     : app-core/editor
 * Old file  : index.html lines 6736–7023   (old line = new line + +6723)
 * Functions : firstTextNode, caretOffsetInBlock, listLineInfo, nextListPrefix, caretToStart,
 *             clearBlock, resequenceLists
 * DOM ids   : btnExp, expMenu
 * React     : Editor plugin / `useAutoList(editorRef)`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L6736–L7023) ── */
/* ══════════════════════════════════════════════════
   AUTO-NUMBERED LIST
   Triggers when a line begins with  N.  (digit + dot + space).
   • Enter on a content line  → new line pre-filled with (N+1).
   • Enter on a bare  "N. "  → exit list, leave a blank line
   • Backspace at end of prefix → strip "N. ", exit list
   • Second space on bare "N. " → same exit behaviour
   • After any deletion, renumber all sequential list items
══════════════════════════════════════════════════ */

/** Recursively find the first Text node inside an element */
function firstTextNode(el) {
  if (el.nodeType === Node.TEXT_NODE) return el;
  for (const child of el.childNodes) {
    const hit = firstTextNode(child);
    if (hit) return hit;
  }
  return null;
}

/** Character offset of the caret from the start of a block element */
function caretOffsetInBlock(blockEl) {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return -1;
  const pre = document.createRange();
  pre.selectNodeContents(blockEl);
  pre.setEnd(sel.getRangeAt(0).startContainer, sel.getRangeAt(0).startOffset);
  return pre.toString().length;
}

/**
 * Return info about the list line the caret is on, or null.
 * Detects four styles:
 *   number  →  "1. "  "2. "  …
 *   alpha   →  "a. "  "b. "  …  (single letter)
 *   dash    →  "- "
 *   bullet  →  "• "
 */
function listLineInfo() {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || !sel.isCollapsed) return null;

  let node = sel.anchorNode;
  if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
  // First line may live as a bare text node directly inside the editor
  if (node !== editor) {
    while (node && node.parentNode !== editor) node = node.parentNode;
  }
  if (!node) return null;

  const text = node.textContent;

  // 1. Numbered  "1. " "12. "
  const numM = text.match(/^(\d+)\.\s/);
  if (numM) return { el: node, type: 'number', prefix: numM[0],
                     num: parseInt(numM[1]),
                     isEmpty: text.slice(numM[0].length).trim() === '' };

  // 2. Alphabetic  "a. " "b. "  (single letter, a-z case-insensitive)
  const alpM = text.match(/^([a-zA-Z])\.\s/);
  if (alpM) return { el: node, type: 'alpha', prefix: alpM[0],
                     char: alpM[1].toLowerCase(),
                     isEmpty: text.slice(alpM[0].length).trim() === '' };

  // 3. Dash  "- "
  if (text.match(/^-\s/)) return { el: node, type: 'dash', prefix: '- ',
                                    isEmpty: text.slice(2).trim() === '' };

  // 4. Bullet  "• "
  if (text.match(/^•\s/)) return { el: node, type: 'bullet', prefix: '• ',
                                    isEmpty: text.slice(2).trim() === '' };
  return null;
}

/**
 * Return the prefix the *next* line should receive.
 *   number  →  increments digit       "1. " → "2. "
 *   alpha   →  advances letter        "a. " → "b. "  (stops at z)
 *   dash    →  unchanged              "- "  → "- "
 *   bullet  →  unchanged              "• "  → "• "
 */
function nextListPrefix(info) {
  switch (info.type) {
    case 'number': return `${info.num + 1}. `;
    case 'alpha': {
      const nxt = String.fromCharCode(info.char.charCodeAt(0) + 1);
      return `${nxt <= 'z' ? nxt : info.char}. `;
    }
    case 'dash':   return '- ';
    case 'bullet': return '• ';
    default:       return '';
  }
}

/** Move the caret to the very start of a block element */
function caretToStart(el) {
  el.normalize();
  const sel = window.getSelection();
  const r   = document.createRange();
  const tn  = firstTextNode(el);
  tn ? r.setStart(tn, 0) : r.setStart(el, 0);
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
}

/**
 * Empty a block element and leave it in a clean, focusable state.
 * A lone <br> is required so the empty <p> keeps its height and
 * the caret has somewhere to land in all browsers.
 */
function clearBlock(el) {
  if (el === editor) {
    // Text was a direct child of the editor (no <p> wrapper yet — first line).
    // Inject a proper empty paragraph so the caret has a real block to land in.
    editor.innerHTML = '<p><br></p>';
    caretToStart(editor.firstElementChild);
    return;
  }
  while (el.firstChild) el.removeChild(el.firstChild);
  el.appendChild(document.createElement('br'));
  caretToStart(el);
}

/**
 * After any deletion, re-sequence every consecutive auto-list run so
 * numbering / lettering stays gapless.
 *   Numbers  →  1, 2, 3 …
 *   Letters  →  a, b, c …
 *   Dash / bullet items are all identical, so no resequencing needed.
 * Caret is saved and restored around DOM mutations.
 */
function resequenceLists() {
  const sel = window.getSelection();
  let anc = null, ancOff = 0;
  if (sel && sel.rangeCount) { anc = sel.anchorNode; ancOff = sel.anchorOffset; }

  let runType    = null;  // 'number' | 'alpha' | null
  let runCounter = 0;     // number: 1,2,3…   alpha: 0,1,2… (0 = 'a')

  Array.from(editor.childNodes).forEach(n => {
    // Skip invisible nodes — don't let them reset a running sequence
    if (n.nodeType === Node.TEXT_NODE && !n.textContent.trim()) return;
    if (n.nodeType === Node.ELEMENT_NODE && n.tagName === 'BR') return;
    if (n.nodeType !== Node.ELEMENT_NODE && n.nodeType !== Node.TEXT_NODE) return;

    const t    = n.textContent;
    const numM = t.match(/^(\d+)\.\s/);
    const alpM = t.match(/^([a-zA-Z])\.\s/);

    if (numM) {
      if (runType !== 'number') { runType = 'number'; runCounter = 1; }
      const actual = parseInt(numM[1]);
      if (actual !== runCounter) {
        const tn = firstTextNode(n);
        if (tn && /^\d+\./.test(tn.nodeValue))
          tn.nodeValue = tn.nodeValue.replace(/^\d+/, String(runCounter));
      }
      runCounter++;
    } else if (alpM) {
      if (runType !== 'alpha') { runType = 'alpha'; runCounter = 0; }
      const actual = alpM[1].toLowerCase().charCodeAt(0) - 97;
      if (actual !== runCounter) {
        const expected = String.fromCharCode(97 + runCounter);
        const tn = firstTextNode(n);
        if (tn && /^[a-zA-Z]\./.test(tn.nodeValue))
          tn.nodeValue = tn.nodeValue.replace(/^[a-zA-Z]/, expected);
      }
      runCounter++;
    } else {
      runType = null; runCounter = 0;  // any other content breaks the run
    }
  });

  // Restore caret
  if (anc) {
    try {
      const r = document.createRange();
      r.setStart(anc, Math.min(ancOff, anc.length ?? 0));
      r.collapse(true);
      sel.removeAllRanges(); sel.addRange(r);
    } catch { /* anchor gone – ignore */ }
  }
}

/* ── keydown: handle Enter, Backspace, and the double-Space exit ── */
editor.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey) return; // never intercept shortcut keys

  const info = listLineInfo(); // null when not on a list line

  /* ── ENTER ────────────────────────────────── */
  if (e.key === 'Enter') {
    if (!info) return; // normal Enter for non-list lines
    e.preventDefault();

    if (info.isEmpty) {
      /* Bare "N. " line → user wants out of the list */
      clearBlock(info.el);
    } else {
      /* Line has content → continue list with next number.
         When the cursor is still in a bare text node (first line, no <p> yet),
         browsers may produce  "text + <br> + <p>"  after insertParagraph.
         Explicitly wrapping the loose content first guarantees a clean
         "<p>1. …</p><p>2. …</p>" structure that renumberLists can scan. */
      if (info.el === editor) {
        const p = document.createElement('p');
        // Move every loose child (text nodes + lone BRs) into the new <p>
        Array.from(editor.childNodes)
          .filter(n => n.nodeType === Node.TEXT_NODE ||
                       (n.nodeType === Node.ELEMENT_NODE && n.tagName === 'BR'))
          .forEach(n => p.appendChild(n));
        editor.insertBefore(p, editor.firstElementChild || null);
        // Place caret at the end of the freshly-wrapped text
        const r0 = document.createRange();
        r0.selectNodeContents(p); r0.collapse(false);
        const s0 = window.getSelection(); s0.removeAllRanges(); s0.addRange(r0);
      }
      document.execCommand('insertParagraph', false, null);
      document.execCommand('insertText',      false, nextListPrefix(info));
    }
    updateStats(); scheduleSave();
    return;
  }

  /* ── BACKSPACE ─────────────────────────────── */
  if (e.key === 'Backspace') {
    if (!info) return;
    // Only intercept when caret sits right at the end of the prefix
    // e.g. "2. |" (cursor directly after the space following the dot)
    const offset = caretOffsetInBlock(info.el);
    if (offset !== info.prefix.length) return;

    e.preventDefault();
    const tn = firstTextNode(info.el);
    if (tn) {
      // Slice off "N. " from the start, keep any following text
      tn.nodeValue = tn.nodeValue.slice(info.prefix.length);
    } else {
      clearBlock(info.el);
    }
    caretToStart(info.el);
    setTimeout(resequenceLists, 0); // let DOM settle first
    updateStats(); scheduleSave();
    return;
  }

  /* ── SPACE (second space cancels the bare prefix) ───────────── */
  if (e.key === ' ' && info && info.isEmpty) {
    /* "N. " + another Space → remove the number, leave blank line */
    e.preventDefault();
    clearBlock(info.el);
    updateStats(); scheduleSave();
  }
});

/* ── input: renumber after paste, drag-drop, or keyboard delete ── */
editor.addEventListener('input', e => {
  // inputType is undefined in some mobile browsers, so guard for it
  const t = e.inputType || '';
  if (t.startsWith('delete') || t === 'deleteByCut') {
    setTimeout(resequenceLists, 0);
  }
});

/* Toolbar buttons */
document.querySelectorAll('.tb-btn[data-cmd]').forEach(btn => {
  btn.addEventListener('mousedown', e => {
    e.preventDefault();
    execFmt(btn.dataset.cmd);
    setTimeout(syncToolbar, 40);
    setTimeout(() => { updateStats(); scheduleSave(); }, 80);
  });
});

/* Export */
$('btnExp').addEventListener('click', e => {
  e.stopPropagation();
  $('expMenu').classList.toggle('open');
});
document.addEventListener('click', () => $('expMenu').classList.remove('open'));
$('expMenu').addEventListener('click', e => {
  const item = e.target.closest('.exp-item');
  if (!item) return;
  $('expMenu').classList.remove('open');
  exportNote(item.dataset.fmt);
});

