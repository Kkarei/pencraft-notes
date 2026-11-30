/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/io/export.js
 * Export note (md/pdf/docx) + bulk zip export
 *
 * Layer     : app-core/io
 * Old file  : index.html lines 6176–6318   (old line = new line + +6164)
 * Functions : exportNote, buildPrintDoc, buildWordDoc, exportNotesAsZip, exportAllNotesAsZip,
 *             exportFolderAsZip
 * React     : `lib/export` + `<ExportMenu/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L6176–L6318) ── */
/* ═══════════════════════════════
   EXPORT
═══════════════════════════════ */
function exportNote(fmt, id) {
  const n = getNote(id || cur);
  if (!n) { toast('No note to export', 'err'); return; }
  const title = noteTitle(n);
  const fname = safeName(title);

  if (fmt === 'md') {
    const md = `# ${title}\n\n${toMarkdown(n.content)}`;
    download(`${fname}.md`, md, 'text/markdown;charset=utf-8');
    toast('Exported as Markdown ✓', 'ok');
  }

  else if (fmt === 'txt') {
    const bar = '='.repeat(Math.min(title.length, 60));
    const body = plain(n.content);
    download(`${fname}.txt`, `${title}\n${bar}\n\n${body}`, 'text/plain;charset=utf-8');
    toast('Exported as plain text ✓', 'ok');
  }

  else if (fmt === 'pdf') {
    const pw = window.open('', '_blank', 'width=880,height=700');
    if (!pw) { toast('Allow popups to export PDF', 'err'); return; }
    pw.document.write(buildPrintDoc(n));
    pw.document.close();
    toast('Print dialog opened — save as PDF', 'ok');
  }

  else if (fmt === 'doc') {
    const html = buildWordDoc(n);
    download(`${fname}.doc`, '\ufeff' + html, 'application/msword');
    toast('Exported as Word document ✓', 'ok');
  }
}

function buildPrintDoc(n) {
  const d = new Date(n.created).toLocaleDateString(undefined, { year:'numeric', month:'long', day:'numeric' });
  return `<!DOCTYPE html><html><head>
<meta charset="UTF-8"><title>${esc(noteTitle(n))}</title>
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,700;1,400&family=Lora:ital,wght@0,400;1,400&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Lora',Georgia,serif;font-size:11.5pt;line-height:1.8;color:#221c14;background:#fff;padding:2.2cm 2.5cm;max-width:none}
h1.nt{font-family:'Playfair Display',Georgia,serif;font-size:22pt;font-weight:700;margin-bottom:.25cm;color:#12100a;border-bottom:1.5pt solid #c89038;padding-bottom:.2cm}
.meta{font-size:9pt;color:#888;margin-bottom:.8cm}
h1{font-family:'Playfair Display',Georgia,serif;font-size:18pt;margin:.6cm 0 .25cm}
h2{font-family:'Playfair Display',Georgia,serif;font-size:14pt;margin:.5cm 0 .2cm}
h3{font-family:'Playfair Display',Georgia,serif;font-size:12pt;margin:.4cm 0 .18cm}
p{margin-bottom:.38cm}
ul,ol{padding-left:1.2cm;margin-bottom:.38cm}
blockquote{border-left:2.5pt solid #c89038;padding:.15cm .4cm;color:#554832;font-style:italic;margin:.4cm 0;background:#fdf8f1}
code{font-family:'Courier New',monospace;font-size:10pt;background:#f5efe4;padding:1pt 4pt;border-radius:2pt}
pre{background:#f5efe4;padding:.3cm;border-radius:4pt;margin:.4cm 0;overflow:hidden}
pre code{background:none;padding:0}
hr{border:none;border-top:.5pt solid #ccc;margin:.6cm 0}
a{color:#c89038}
@media print{body{padding:0}@page{margin:2cm 2.2cm}}
</style></head><body>
<h1 class="nt">${esc(noteTitle(n))}</h1>
<div class="meta">Created ${d} &nbsp;·&nbsp; ${words(plain(n.content))} words</div>
${sanitizeHtml(n.content)}
<script>window.onload=()=>{setTimeout(()=>{window.print();},600);};<\/script>
</body></html>`;
}

function buildWordDoc(n) {
  const d = new Date(n.created).toLocaleDateString();
  return `<html xmlns:o='urn:schemas-microsoft-com:office:office'
xmlns:w='urn:schemas-microsoft-com:office:word'
xmlns='http://www.w3.org/TR/REC-html40'>
<head><meta charset="UTF-8"><title>${esc(noteTitle(n))}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->
<style>
body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.6;color:#2c2c2c;margin:2cm}
h1{font-size:20pt;color:#12100a;margin-bottom:8pt}
h2{font-size:15pt;margin-bottom:6pt}
h3{font-size:12pt;margin-bottom:4pt}
p{margin-bottom:7pt}
ul,ol{padding-left:1.2cm;margin-bottom:7pt}
blockquote{border-left:3pt solid #c89038;padding-left:9pt;color:#554832;font-style:italic;margin:8pt 0}
code{font-family:'Courier New',monospace;font-size:10pt;background:#f5efe4;padding:1pt 4pt}
pre{background:#f5efe4;padding:9pt;margin-bottom:8pt}
hr{border:none;border-top:1pt solid #ccc;margin:12pt 0}
a{color:#c89038}
</style></head><body>
<h1>${esc(noteTitle(n))}</h1>
<p style="color:#888;font-size:9pt;">Created: ${d} &nbsp;&nbsp; ${words(plain(n.content))} words</p>
<hr>
${sanitizeHtml(n.content)}
</body></html>`;
}

/* ═══════════════════════════════
   BULK EXPORT — Multiple notes as a .zip of Markdown files
═══════════════════════════════ */
async function exportNotesAsZip(ids) {
  if (typeof JSZip === 'undefined') { toast('ZIP library not loaded — check connection', 'err'); return; }
  const want = new Set(ids);
  /* Locked Vault content must never leave the device via a bulk export */
  const list = notes.filter(n => want.has(n.id) && !(noteIsVaulted(n) && !vault.unlocked));
  if (!list.length) { toast('No notes to export', 'err'); return; }

  const zip  = new JSZip();
  const used = new Set();
  list.forEach(n => {
    const title = noteTitle(n);
    const base  = safeName(title);
    let name = base, i = 2;
    while (used.has(name.toLowerCase())) name = `${base} (${i++})`;
    used.add(name.toLowerCase());
    const md = `# ${title}\n\n${toMarkdown(n.content)}`;
    zip.file(`${name}.md`, md);
  });

  try {
    const blob  = await zip.generateAsync({ type: 'blob' });
    const stamp = new Date().toISOString().slice(0, 10);
    download(`pencraft-notes-${stamp}.zip`, blob, 'application/zip');
    toast(`Exported ${list.length} note${list.length === 1 ? '' : 's'} as ZIP ✓`, 'ok');
  } catch (e) {
    console.error(e);
    toast(`Export failed: ${e.message}`, 'err');
  }
}

function exportAllNotesAsZip() {
  const live = notes.filter(n => !n.deletedAt);          /* trashed notes are deleted — don't resurrect them in an export */
  if (!live.length) { toast('No notes to export', 'err'); return; }
  exportNotesAsZip(live.map(n => n.id));
}

/* Export all notes inside a folder (recursively) as a ZIP */
async function exportFolderAsZip(folderId) {
  const f = getFolder(folderId);
  if (!f) return;
  /* Collect note ids from this folder and all descendants */
  const allFolderIds = new Set([folderId, ...folderDescendantIds(folderId)]);
  const ids = notes
    .filter(n => allFolderIds.has(n.folderId) && !n.deletedAt)
    .map(n => n.id);
  if (!ids.length) { toast('This folder has no notes to export', 'err'); return; }
  await exportNotesAsZip(ids);
}

