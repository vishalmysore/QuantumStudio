import { ALGOS, GUIDE, SCAN_EXT, scanFiles, assess, patchFor } from './scout.js';
import { SAMPLE_FILES, SAMPLE_NAME } from './sampleRepo.js';
import { NOW, state, setState, onState } from './state.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const RANK = { safe: 0, low: 1, medium: 2, high: 3, critical: 4 };
const COLOR = { safe: '#2ecc8f', low: '#c9d36b', medium: '#ffb84d', high: '#ff7a45', critical: '#ff4d5e' };

let repo = { name: '', files: {} };
let findings = [];
let filter = null;

// ---------- loading ----------
async function loadGithub(url) {
  const m = url.trim().match(/github\.com\/([^/]+)\/([^/#?]+)(?:\/tree\/([^?#]+))?/);
  if (!m) throw new Error('Enter a URL like https://github.com/owner/repo');
  const [, owner, name0, branch0] = m;
  const name = name0.replace(/\.git$/, '');
  status(`Reading ${owner}/${name}…`);
  const meta = await fetch(`https://api.github.com/repos/${owner}/${name}`).then((r) => {
    if (!r.ok) throw new Error(r.status === 403 ? 'GitHub API rate limit reached (60 requests/hour without sign-in). Try again later.' : `Repository not found (${r.status}).`);
    return r.json();
  });
  const branch = branch0 || meta.default_branch;
  const tree = await fetch(`https://api.github.com/repos/${owner}/${name}/git/trees/${encodeURIComponent(branch)}?recursive=1`).then((r) => r.json());
  const blobs = (tree.tree || []).filter((t) => t.type === 'blob' && SCAN_EXT.test(t.path) && t.size < 300_000
    && !/(^|\/)(node_modules|vendor|dist|build|target|third_party|__pycache__|\.venv|test|tests|__tests__|examples?)\//i.test(t.path)
    && !/\.min\.js$|package-lock|yarn\.lock/.test(t.path));
  const MAX = 250;
  const pick = blobs.slice(0, MAX);
  const files = {};
  let done = 0;
  const queue = [...pick];
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (queue.length) {
      const b = queue.shift();
      try {
        const res = await fetch(`https://raw.githubusercontent.com/${owner}/${name}/${encodeURIComponent(branch)}/${b.path.split('/').map(encodeURIComponent).join('/')}`);
        if (res.ok) files[b.path] = await res.text();
      } catch { /* skip unreadable file */ }
      status(`Scanning ${owner}/${name}: ${++done}/${pick.length} files`);
    }
  }));
  const note = blobs.length > MAX ? ` (first ${MAX} of ${blobs.length} source files)` : '';
  return { name: `${owner}/${name}@${branch}${note}`, files };
}

function status(s) { $('scoutStatus').textContent = s; }

async function scan(useSample) {
  $('scanBtn').disabled = $('sampleBtn').disabled = true;
  try {
    repo = useSample ? { name: SAMPLE_NAME, files: SAMPLE_FILES } : await loadGithub($('repoUrl').value);
    findings = scanFiles(repo.files);
    filter = null;
    status(`${repo.name}: ${Object.keys(repo.files).length} files scanned, ${findings.length} crypto findings.`);
    $('scoutBody').hidden = false;
    $('qaOut').innerHTML = '';
    render();
  } catch (e) {
    status(e.message);
  } finally {
    $('scanBtn').disabled = $('sampleBtn').disabled = false;
  }
}

// ---------- rendering ----------
function scored() {
  return findings.map((f) => ({ f, a: assess(f, state) })).sort((x, y) => y.a.score - x.a.score);
}

function render() {
  if (!findings.length && !repo.name) return;
  const rows = scored();
  const counts = { critical: 0, high: 0, medium: 0, low: 0, safe: 0 };
  rows.forEach(({ a }) => counts[a.level]++);
  $('scoutSummary').innerHTML = Object.entries(counts).map(([k, v]) =>
    `<span class="pill" style="--c:${COLOR[k]}">${v} ${k === 'critical' ? 'harvest-now exposed' : k}</span>`).join('') +
    `<span class="muted small"> Q-Day ${state.qday}, migration ${state.migration}y (set in Act 2)</span>`;
  drawGraph(rows);
  const shown = filter ? rows.filter(({ f }) => f.service === filter || f.algo === filter || f.data.includes(filter)) : rows;
  $('findingFilter').innerHTML = filter ? `Showing <b>${esc(filter === 'pq' ? ALGOS.pq : ALGOS[filter] || filter)}</b> · <a href="#" id="clearFilter">show all</a>` : '';
  if (filter) $('clearFilter').onclick = (e) => { e.preventDefault(); filter = null; render(); };
  $('findings').innerHTML = shown.map(({ f, a }) => `
    <li class="finding" style="--c:${COLOR[a.level]}">
      <div class="fh"><span class="lvl">${a.level === 'critical' ? 'HARVEST-NOW' : a.level.toUpperCase()}</span>
        <b>${esc(f.what)}</b> <span class="muted">in ${esc(f.service)}</span></div>
      <div class="mono small">${esc(f.path)}:${f.line}</div>
      <pre class="code">${esc(f.code)}</pre>
      <div class="small">${esc(a.text)}</div>
      <div class="small muted">Protects: ${f.data.map(esc).join(', ')}</div>
      ${f.kind !== 'pq' && !f.patched ? `<button class="mini" data-patch="${esc(f.id)}">Write patch</button>` : ''}
      <div class="patch" id="p-${cssId(f.id)}"></div>
    </li>`).join('') || '<li class="muted">No cryptography found in the scanned files.</li>';
  document.querySelectorAll('[data-patch]').forEach((b) => { b.onclick = () => showPatch(b.dataset.patch); });
}
const cssId = (s) => s.replace(/[^a-z0-9]/gi, '_');

function originalLine(f) { return (repo.files[f.path] || '').split(/\r?\n/)[f.line - 1] ?? f.code; }

function diffText(f) {
  const p = patchFor(f, originalLine(f));
  if (!p) return null;
  return { p, text: `--- a/${f.path}\n+++ b/${f.path}\n@@ -${f.line},1 +${f.line},${p.after.length} @@\n-${originalLine(f)}\n${p.after.map((l) => '+' + l).join('\n')}\n` };
}

function showPatch(id) {
  const f = findings.find((x) => x.id === id);
  const d = diffText(f);
  const box = $('p-' + cssId(id));
  if (!d) { box.innerHTML = '<p class="muted small">No automatic patch for this one.</p>'; return; }
  box.innerHTML = `<pre class="diff">${d.text.split('\n').map((l) => `<span class="${l[0] === '+' && !l.startsWith('+++') ? 'add' : l[0] === '-' && !l.startsWith('---') ? 'del' : ''}">${esc(l)}</span>`).join('\n')}</pre>
    <p class="small">${esc(d.p.note)} Suggested change: review and test before you commit it.</p>
    <button class="mini ok" id="apply-${cssId(id)}">Accept patch</button>`;
  $('apply-' + cssId(id)).onclick = () => { f.patched = true; render(); };
}

function downloadDiff() {
  const all = scored().map(({ f }) => (f.kind !== 'pq' ? diffText(f) : null)).filter(Boolean).map((d) => d.text).join('\n');
  const blob = new Blob([all || '# no patches\n'], { type: 'text/x-diff' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'quantumsafe-scout.patch';
  a.click();
}

// ---------- exposure graph: service -> algorithm -> data ----------
function drawGraph(rows) {
  const svg = $('graph');
  const W = svg.clientWidth || 900;
  const cols = { svc: new Map(), algo: new Map(), data: new Map() };
  const edges = new Map();
  const bump = (map, key, level) => { const cur = map.get(key); if (!cur || RANK[level] > RANK[cur]) map.set(key, level); };
  for (const { f, a } of rows) {
    bump(cols.svc, f.service, a.level);
    bump(cols.algo, f.algo, a.level);
    bump(edges, `svc:${f.service}|algo:${f.algo}`, a.level);
    if (f.kind !== 'pq') for (const d of f.data) { bump(cols.data, d, a.level); bump(edges, `algo:${f.algo}|data:${d}`, a.level); }
  }
  const sizes = [cols.svc.size, cols.algo.size, cols.data.size];
  const H = Math.max(260, Math.max(...sizes) * 46 + 40);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.style.height = H + 'px';
  const xs = [W * 0.14, W * 0.5, W * 0.86];
  const pos = {};
  const place = (map, prefix, x) => {
    const keys = [...map.keys()].sort((a, b) => RANK[map.get(b)] - RANK[map.get(a)]);
    keys.forEach((k, i) => { pos[`${prefix}:${k}`] = { x, y: (H / (keys.length + 1)) * (i + 1), level: map.get(k), key: k, prefix }; });
  };
  place(cols.svc, 'svc', xs[0]); place(cols.algo, 'algo', xs[1]); place(cols.data, 'data', xs[2]);
  let out = `<text x="${xs[0]}" y="18" class="colh">service</text><text x="${xs[1]}" y="18" class="colh">cryptography</text><text x="${xs[2]}" y="18" class="colh">data it protects</text>`;
  for (const [k, level] of edges) {
    const [s, t] = k.split('|');
    const A = pos[s], B = pos[t];
    if (!A || !B) continue;
    const mx = (A.x + B.x) / 2;
    out += `<path d="M${A.x + 70},${A.y} C${mx},${A.y} ${mx},${B.y} ${B.x - 70},${B.y}" stroke="${COLOR[level]}" class="edge"/>`;
  }
  for (const n of Object.values(pos)) {
    const label = n.prefix === 'algo' ? ALGOS[n.key] : n.key;
    const active = filter === n.key ? ' active' : '';
    out += `<g class="node${active}" data-key="${esc(n.key)}"><rect x="${n.x - 70}" y="${n.y - 15}" width="140" height="30" rx="${n.prefix === 'algo' ? 4 : 15}" fill="${COLOR[n.level]}22" stroke="${COLOR[n.level]}"/>
      <text x="${n.x}" y="${n.y + 4}">${esc(label.length > 22 ? label.slice(0, 21) + '…' : label)}</text></g>`;
  }
  svg.innerHTML = out;
  svg.querySelectorAll('.node').forEach((g) => { g.onclick = () => { filter = filter === g.dataset.key ? null : g.dataset.key; render(); }; });
}

// ---------- GraphRAG-style Q&A: graph facts + retrieved guidance, no LLM ----------
function retrieve(q, k = 2) {
  const words = q.toLowerCase().match(/[a-z0-9.\-]+/g) || [];
  return GUIDE.map((g) => {
    const hay = (g.tags + ' ' + g.text).toLowerCase();
    return { g, s: words.reduce((s, w) => s + (w.length > 2 && hay.includes(w) ? (g.tags.includes(w) ? 2 : 1) : 0), 0) };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, k).map((x) => x.g);
}

function ask(q) {
  if (!findings.length) { $('qaOut').innerHTML = '<p class="muted">Scan a repository first.</p>'; return; }
  const ql = q.toLowerCase();
  const year = ql.match(/\b(20[2-6]\d)\b/);
  if (year) setState({ qday: Math.max(NOW + 1, +year[1]) });
  const rows = scored().filter(({ a }) => a.level !== 'safe');
  const algoHit = Object.entries({ rsa: /rsa/, ecdsa: /ecdsa|\bec\b/, ecdh: /ecdh|x25519|key exchange|key agreement/, tls: /tls|nginx/, eddsa: /eddsa|ed25519/, aes128: /aes/, hash: /sha-?1|md5|hash/ })
    .filter(([, re]) => re.test(ql)).map(([k]) => k);
  if (/jwt|token|signature|sign/.test(ql) && !algoHit.length) algoHit.push('rsa', 'ecdsa', 'eddsa', 'dsa');
  let facts = rows;
  if (algoHit.length) facts = rows.filter(({ f }) => algoHit.includes(f.algo));
  const svcHit = [...new Set(findings.map((f) => f.service))].filter((s) => ql.includes(s.toLowerCase()));
  if (svcHit.length) facts = facts.filter(({ f }) => svcHit.includes(f.service));

  let head;
  if (year || /first|priorit|urgent|breaks|order|worst/.test(ql)) {
    head = `With Q-Day in <b>${state.qday}</b> and ${state.migration} years of migration, fix in this order:`;
  } else if (/replace|instead|switch|migrate|swap|use/.test(ql)) {
    head = 'Where it is used, and what replaces it:';
  } else {
    head = 'From the exposure graph:';
  }
  const list = facts.slice(0, 6).map(({ f, a }) => {
    const p = patchFor(f, originalLine(f));
    return `<li><span class="lvl" style="--c:${COLOR[a.level]}">${a.level === 'critical' ? 'HARVEST-NOW' : a.level}</span>
      <b>${esc(f.service)}</b>: ${esc(f.what)} protecting ${f.data.map(esc).join(', ')} <span class="mono small">(${esc(f.path)}:${f.line})</span>
      <div class="small">${esc(a.text)}${p ? ' <b>Fix:</b> ' + esc(p.note) : ''}</div></li>`;
  }).join('');
  const docs = retrieve(q + ' ' + algoHit.join(' ') + (year ? ' deadline hndl' : ''));
  $('qaOut').innerHTML = `<p>${head}</p><ol>${list || '<li>No open findings match that question.</li>'}</ol>
    ${docs.map((d) => `<blockquote><b>${esc(d.id)}.</b> ${esc(d.text)}</blockquote>`).join('')}
    <p class="muted small">Answer built from ${facts.length} graph finding(s) and ${docs.length} guidance passage(s). No language model is involved, so nothing is made up.</p>`;
}

export function initAct3() {
  $('scanBtn').onclick = () => scan(false);
  $('sampleBtn').onclick = () => scan(true);
  $('repoUrl').onkeydown = (e) => { if (e.key === 'Enter') scan(false); };
  $('qaBtn').onclick = () => ask($('qaIn').value);
  $('qaIn').onkeydown = (e) => { if (e.key === 'Enter') ask($('qaIn').value); };
  document.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => { $('qaIn').value = b.dataset.q; ask(b.dataset.q); }; });
  $('dlPatch').onclick = downloadDiff;
  onState(() => findings.length && render());
  window.addEventListener('resize', () => findings.length && drawGraph(scored()));
}
