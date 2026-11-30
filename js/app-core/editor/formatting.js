/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/editor/formatting.js
 * execCommand formatting + toolbar state sync
 *
 * Layer     : app-core/editor
 * Old file  : index.html lines 5743–5870   (old line = new line + +5732)
 * Functions : execFmt, syncToolbar
 * React     : `<Toolbar/>` + `useFormatting(editorRef)`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L5743–L5870) ── */
/* ═══════════════════════════════
   FORMATTING COMMANDS
═══════════════════════════════ */
function execFmt(cmd) {
  editor.focus();

  /* Headings — with toggle */
  if (/^h[1-3]$/.test(cmd)) {
    const sel = window.getSelection();
    if (sel && sel.rangeCount) {
      let node = sel.getRangeAt(0).startContainer;
      while (node && node !== editor) {
        if (node.nodeType === 1 && node.tagName.toLowerCase() === cmd) {
          document.execCommand('formatBlock', false, 'p');
          return;
        }
        node = node.parentNode;
      }
    }
    document.execCommand('formatBlock', false, cmd);
    return;
  }

  /* Blockquote */
  if (cmd === 'blockquote') {
    const sel = window.getSelection();
    if (sel && sel.rangeCount) {
      let node = sel.getRangeAt(0).startContainer;
      while (node && node !== editor) {
        if (node.nodeType === 1 && node.tagName === 'BLOCKQUOTE') {
          document.execCommand('formatBlock', false, 'p');
          return;
        }
        node = node.parentNode;
      }
    }
    document.execCommand('formatBlock', false, 'blockquote');
    return;
  }

  /* Inline code */
  if (cmd === 'code') {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);

    // Check if inside code element already
    let cn = range.commonAncestorContainer;
    if (cn.nodeType === Node.TEXT_NODE) cn = cn.parentNode;
    if (cn.tagName === 'CODE') {
      const par = cn.parentNode;
      while (cn.firstChild) par.insertBefore(cn.firstChild, cn);
      par.removeChild(cn);
      return;
    }

    if (!sel.isCollapsed) {
      const text = range.toString();
      const code = document.createElement('code');
      code.textContent = text;
      range.deleteContents();
      range.insertNode(code);
      const nr = document.createRange();
      nr.setStartAfter(code); nr.collapse(true);
      sel.removeAllRanges(); sel.addRange(nr);
    }
    return;
  }

  /* Horizontal rule */
  if (cmd === 'hr') {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const hr = document.createElement('hr');
    const p  = document.createElement('p');
    p.innerHTML = '<br>';
    range.insertNode(p);
    range.insertNode(hr);
    const nr = document.createRange();
    nr.setStart(p, 0); nr.collapse(true);
    sel.removeAllRanges(); sel.addRange(nr);
    return;
  }

  /* Link */
  if (cmd === 'link') {
    const sel = window.getSelection();
    const selectedText = sel && sel.rangeCount && !sel.isCollapsed ? sel.toString() : '';
    const url = prompt('Enter URL:', 'https://');
    if (!url || url === 'https://') return;
    if (sel && !sel.isCollapsed) {
      document.execCommand('createLink', false, url);
      editor.querySelectorAll('a[href]').forEach(a => {
        if (!a.target) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      });
    } else {
      const label = prompt('Link text:', url);
      if (!label) return;
      const a = document.createElement('a');
      a.href = url; a.textContent = label;
      a.target = '_blank'; a.rel = 'noopener noreferrer';
      const range = sel.rangeCount ? sel.getRangeAt(0) : null;
      if (range) { range.insertNode(a); const nr = document.createRange(); nr.setStartAfter(a); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); }
    }
    return;
  }

  /* Standard execCommand */
  document.execCommand(cmd, false, null);
}

function syncToolbar() {
  document.querySelectorAll('.tb-btn[data-cmd]').forEach(btn => {
    const c = btn.dataset.cmd;
    const active = [
      'bold','italic','underline','strikethrough',
      'insertUnorderedList','insertOrderedList',
      'justifyLeft','justifyCenter','justifyRight'
    ];
    if (active.includes(c)) {
      try { btn.classList.toggle('on', document.queryCommandState(c)); } catch {}
    }
  });
  syncFontPickers(); // keep font labels in sync with the caret position
}

