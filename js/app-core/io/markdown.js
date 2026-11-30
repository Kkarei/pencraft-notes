/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/io/markdown.js
 * HTML → Markdown converter
 *
 * Layer     : app-core/io
 * Old file  : index.html lines 6123–6175   (old line = new line + +6112)
 * Functions : toMarkdown
 * React     : Pure `lib/htmlToMarkdown()`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L6123–L6175) ── */
/* ═══════════════════════════════
   HTML → MARKDOWN
═══════════════════════════════ */
function toMarkdown(html) {
  const wrap = document.createElement('div');
  wrap.innerHTML = html;

  function walk(node) {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent;
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = node.tagName.toLowerCase();
    const kids = () => Array.from(node.childNodes).map(walk).join('');

    switch (tag) {
      case 'b': case 'strong': return `**${kids()}**`;
      case 'i': case 'em':     return `*${kids()}*`;
      case 'u':                return `<u>${kids()}</u>`;
      case 's': case 'del': case 'strike': return `~~${kids()}~~`;
      case 'h1': return `\n\n# ${kids().trim()}\n\n`;
      case 'h2': return `\n\n## ${kids().trim()}\n\n`;
      case 'h3': return `\n\n### ${kids().trim()}\n\n`;
      case 'h4': return `\n\n#### ${kids().trim()}\n\n`;
      case 'p':  return `\n\n${kids().trim()}\n\n`;
      case 'br': return '\n';
      case 'hr': return '\n\n---\n\n';
      case 'ul': {
        const items = Array.from(node.children).map(li => `- ${walk(li).trim()}`).join('\n');
        return `\n\n${items}\n\n`;
      }
      case 'ol': {
        const items = Array.from(node.children).map((li, i) => `${i+1}. ${walk(li).trim()}`).join('\n');
        return `\n\n${items}\n\n`;
      }
      case 'li': return kids();
      case 'blockquote': {
        const lines = kids().trim().split('\n');
        return `\n\n${lines.map(l => `> ${l}`).join('\n')}\n\n`;
      }
      case 'code': return `\`${node.textContent}\``;
      case 'pre': {
        const c = node.querySelector('code');
        return `\n\n\`\`\`\n${c ? c.textContent : node.textContent}\n\`\`\`\n\n`;
      }
      case 'a':   return `[${kids()}](${node.getAttribute('href') || ''})`;
      case 'img': return `![${node.alt || ''}](${node.src || ''})`;
      case 'div': case 'section': return `\n${kids()}\n`;
      default: return kids();
    }
  }

  return walk(wrap).replace(/\n{3,}/g, '\n\n').trim();
}

