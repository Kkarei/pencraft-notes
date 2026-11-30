/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/state/dom-refs.js
 * Cached DOM element references (`$`, editor, titleInp, …)
 *
 * Layer     : app-core/state
 * Old file  : index.html lines 4618–4632   (old line = new line + +4604)
 * State     : $, notesList, searchInp, welcome, editorUI, titleInp, editor, wcEl, ccEl, saveInd,
 *             saveTxt, dtInp, dtToggle
 * DOM ids   : cc, dtInp, dtToggle, editor, editorUI, notesList, saveInd, saveTxt, searchInp,
 *             titleInp, wc, welcome
 * React     : Disappears — each component owns its `useRef()`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L4618–L4632) ── */
/* ── DOM ── */
const $ = id => document.getElementById(id);
const notesList  = $('notesList');
const searchInp  = $('searchInp');
const welcome    = $('welcome');
const editorUI   = $('editorUI');
const titleInp   = $('titleInp');
const editor     = $('editor');
const wcEl       = $('wc');
const ccEl       = $('cc');
const saveInd    = $('saveInd');
const saveTxt    = $('saveTxt');
const dtInp      = $('dtInp');
const dtToggle   = $('dtToggle');

