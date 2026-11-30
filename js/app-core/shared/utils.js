/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/shared/utils.js
 * uid, ago, plain, words, download, toast, …
 *
 * Layer     : app-core/shared
 * Old file  : index.html lines 4724–4779   (old line = new line + +4712)
 * Functions : uid, ago, plain, words, safeName, noteTitle, download, toast
 * DOM ids   : toasts
 * React     : Plain `lib/utils`; `toast()` → `<ToastProvider/>` + `useToast()`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L4724–L4779) ── */
/* ═══════════════════════════════
   UTILS
═══════════════════════════════ */
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function ago(ts) {
  const d = Date.now() - ts,
        m = 60e3, h = 3600e3, dy = 86400e3;
  if (d < m)       return 'just now';
  if (d < h)       return Math.floor(d/m) + 'm ago';
  if (d < dy)      return Math.floor(d/h) + 'h ago';
  if (d < 7*dy)    return Math.floor(d/dy) + 'd ago';
  return new Date(ts).toLocaleDateString(undefined, { month:'short', day:'numeric' });
}

/* HTML → plain text.
   Parsed inside an inert <template>: scripts don't run, images don't load and event handlers
   never fire (the old detached-<div>.innerHTML version did all three for imported/synced HTML).
   Block boundaries become newlines, so "<p>a</p><p>b</p>" is "a\nb" — not "ab" — which keeps
   noteTitle(), search and previews correct for multi-paragraph notes. */
const _plainTpl = document.createElement('template');
const _PLAIN_BREAKS = /<\/?(?:p|div|br|li|ul|ol|h[1-6]|tr|table|blockquote|pre|hr|section|article)\b[^>]*>/gi;
function plain(html) {
  if (!html) return '';
  _plainTpl.innerHTML = String(html).replace(_PLAIN_BREAKS, '$&\n');
  return _plainTpl.content.textContent || '';
}
/* Per-note memo of plain(n.content) — list/home/search renders ran a full HTML parse of every
   note on every render. Keyed by the note object, invalidated when its content string changes. */
const _plainCache = new WeakMap();
function _plainEntry(n) {
  const src = n.content || '';
  let e = _plainCache.get(n);
  if (!e || e.src !== src) { e = { src, text: plain(src), lower: null }; _plainCache.set(n, e); }
  return e;
}
function notePlain(n)      { return _plainEntry(n).text; }
function notePlainLower(n) { const e = _plainEntry(n); return e.lower === null ? (e.lower = e.text.toLowerCase()) : e.lower; }

/* Defence-in-depth sanitiser for HTML that did not originate from this editor session
   (imports, cloud pulls, Drive restores, stored notes about to be shown/printed).
   Removes active content: script/frame/object/… elements, on* handlers, srcdoc,
   javascript:/vbscript:/non-image data: URLs and script-bearing inline styles. Formatting is kept. */
function sanitizeHtml(html) {
  if (!html) return '';
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html);
  const root = tpl.content;
  root.querySelectorAll('script,style,iframe,frame,frameset,object,embed,applet,link,meta,base,noscript').forEach(e => e.remove());
  const URL_ATTR = /^(href|src|xlink:href|action|formaction|poster|background|data|srcset)$/i;
  root.querySelectorAll('*').forEach(el => {
    Array.from(el.attributes).forEach(a => {
      const name = a.name.toLowerCase();
      if (name.startsWith('on') || name === 'srcdoc') { el.removeAttribute(a.name); return; }
      if (URL_ATTR.test(name)) {
        const u = a.value.replace(/[\u0000-\u0020\u00a0]+/g, '').toLowerCase();
        if (/^(javascript|vbscript):/.test(u) || (/^data:/.test(u) && !/^data:image\/(png|jpe?g|gif|webp|bmp)[;,]/.test(u))) el.removeAttribute(a.name);
      } else if (name === 'style' && /expression\s*\(|javascript:|behavior\s*:|-moz-binding/i.test(a.value)) {
        el.removeAttribute(a.name);
      }
    });
  });
  return tpl.innerHTML;
}

function words(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function safeName(s) {
  return (s || 'note').replace(/[^\w\s\-]/g, '').trim() || 'note';
}

/* Derive a display title from content when no explicit title is set */
function noteTitle(n) {
  if (n.title && n.title.trim()) return n.title.trim();
  const text = notePlain(n).trim();
  if (!text) return 'New note';
  const first = text.split(/\n/)[0].trim().replace(/\s+/g, ' ');
  return first.length > 52 ? first.slice(0, 52).trimEnd() + '…' : first || 'New note';
}

function download(name, content, mime) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

