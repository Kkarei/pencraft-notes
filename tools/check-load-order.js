#!/usr/bin/env node
/* Load-order lint.   node tools/check-load-order.js        (needs: npm i -D acorn acorn-walk)
   The old single-file app relied on function-declaration *hoisting*: code that ran at load could call
   a function defined hundreds of lines further down. Files now run in manifest order, so a load-time
   call into a function that lives in a LATER file throws "x is not defined" (this exact bug shipped once:
   boot crashed when the saved view pointed at a deleted folder). This tool finds those cases:
     1. load-time references/calls to names defined in later files;
     2. load-time calls whose call chain (through function bodies, up to the first `await`) reaches one.
   Heuristic (name based, over-approximates branches) — reports are warnings to inspect, exit code 1 if any. */
const fs = require('fs'), path = require('path');
const acorn = require('acorn'), walk = require('acorn-walk');
const root = path.join(__dirname, '..'); global.self = global; require(path.join(root, 'js/manifest.js'));
const files = self.PENCRAFT_MANIFEST.js;
const EAGER_CB = new Set(['forEach', 'map', 'filter', 'some', 'every', 'reduce', 'find', 'sort', 'flatMap']);

const asts = files.map(f => acorn.parse(fs.readFileSync(path.join(root, f), 'utf8'), { ecmaVersion: 'latest', locations: true }));
const fnDef = new Map(), varDef = new Map(), fnNode = new Map();
asts.forEach((ast, i) => ast.body.forEach(s => {
  if (s.type === 'FunctionDeclaration') { fnDef.set(s.id.name, i); fnNode.set(s.id.name, s); }
  if (s.type === 'VariableDeclaration') s.declarations.forEach(d => d.id.type === 'Identifier' && varDef.set(d.id.name, i));
}));

const isEagerFn = (anc, k) => {   // is function ancestor anc[k] executed immediately (IIFE / forEach-style callback)?
  const a = anc[k], p = anc[k - 1];
  return !!p && p.type === 'CallExpression' && (p.callee === a || (p.callee.type === 'MemberExpression' && EAGER_CB.has(p.callee.property.name) && p.arguments.includes(a)));
};
const isCallEdge = (n, anc) => {
  const p = anc[anc.length - 2];
  return !!p && (((p.type === 'CallExpression' || p.type === 'NewExpression') && p.callee === n) ||
    (p.type === 'CallExpression' && p.callee.type === 'MemberExpression' && EAGER_CB.has(p.callee.property.name) && p.arguments.includes(n)));
};
const isPropName = (n, anc) => { const p = anc[anc.length - 2]; return p && ((p.type === 'MemberExpression' && p.property === n && !p.computed) || (p.type === 'Property' && p.key === n && !p.computed && !p.shorthand)); };

/* call graph: function -> functions it calls (ignoring everything after its first await) */
const graph = new Map();
for (const [name, node] of fnNode) {
  let firstAwait = Infinity;
  if (node.async) walk.ancestor(node.body, { AwaitExpression(n, _, anc) { if (!anc.some((a, k) => k > 0 && /Function/.test(a.type))) firstAwait = Math.min(firstAwait, n.start); } });
  const out = new Set();
  walk.ancestor(node.body, { Identifier(n, _, anc) { if (n.start < firstAwait && fnDef.has(n.name) && isCallEdge(n, anc) && !isPropName(n, anc)) out.add(n.name); } });
  graph.set(name, out);
}

const problems = [];
asts.forEach((ast, i) => ast.body.forEach(s => {
  if (s.type === 'FunctionDeclaration') return;
  const entry = new Set();
  walk.ancestor(s, { Identifier(n, _, anc) {
    if (isPropName(n, anc)) return;
    for (let k = 0; k < anc.length - 1; k++) if (/Function/.test(anc[k].type) && !isEagerFn(anc, k)) return;   // deferred body
    const later = (fnDef.has(n.name) && fnDef.get(n.name) > i) ? 'function' : (varDef.has(n.name) && varDef.get(n.name) > i) ? 'let/const' : null;
    if (later) problems.push(`${files[i]}:${n.loc.start.line}  load-time use of ${later} '${n.name}' defined later in ${files[fnDef.get(n.name) ?? varDef.get(n.name)]}`);
    if (fnDef.has(n.name) && isCallEdge(n, anc)) entry.add(n.name);
  } });
  const prev = new Map(); const q = [...entry]; entry.forEach(e => prev.set(e, null));
  while (q.length) { const c = q.shift(); (graph.get(c) || []).forEach(nx => { if (!prev.has(nx)) { prev.set(nx, c); q.push(nx); } }); }
  for (const [f] of prev) if (fnDef.get(f) > i) {
    const chain = []; for (let c = f; c; c = prev.get(c)) chain.unshift(c);
    problems.push(`${files[i]}:${s.loc.start.line}  load-time call chain ${chain.join(' → ')} reaches '${f}' defined later in ${files[fnDef.get(f)]}`);
  }
}));
const uniq = [...new Set(problems)];
uniq.forEach(p => console.error('✖ ' + p));
console.log(uniq.length ? `\n${uniq.length} load-order problem(s)` : `✔ load order ok — ${files.length} files, ${fnDef.size} functions, no load-time use of later definitions`);
process.exit(uniq.length ? 1 : 0);
