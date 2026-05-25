// Logic Lab — truth-table builder, renderer, compare mode, UI wiring.
// Depends on globals from shared/parser.js: tokenize, Parser, eval_, getVars, pretty, esc.

// Returns intermediate compound subexpressions, innermost first, deduped
function getSubExprs(root) {
  const rootStr = pretty(root);
  const seen = new Set([rootStr]);
  const result = [];
  (function walk(n) {
    if (n.t === 'VAR') return;
    if (n.o) walk(n.o);
    if (n.l) walk(n.l);
    if (n.r) walk(n.r);
    const s = pretty(n);
    if (!seen.has(s)) { seen.add(s); result.push({node: n, label: s}); }
  })(root);
  return result;
}

function buildTable(ast) {
  const vars = getVars(ast);
  if (vars.length === 0) throw new Error('No variables found. Use letters like A, B, C.');
  if (vars.length > 8)   throw new Error(`Too many variables (${vars.length}). Max is 8 to keep the table readable.`);

  const subExprs   = getSubExprs(ast);
  const outputStr  = pretty(ast);
  const numVars    = vars.length;
  const numRows    = 1 << numVars;
  const rows       = [];

  for (let i = 0; i < numRows; i++) {
    const env = {};
    vars.forEach((v, j) => { env[v] = (i >> (numVars - 1 - j)) & 1; });

    const row = { vars: {}, subs: {}, out: 0 };
    vars.forEach(v => (row.vars[v] = env[v]));
    subExprs.forEach(s => (row.subs[s.label] = eval_(s.node, env)));
    row.out = eval_(ast, env);
    rows.push(row);
  }

  return { vars, subExprs, outputStr, rows };
}

function renderTable({ vars, subExprs, outputStr, rows }) {
  const tbl = document.getElementById('truth-table');

  let h = '<thead><tr>';
  vars.forEach(v     => h += `<th class="col-var">${v}</th>`);
  subExprs.forEach(s => h += `<th class="col-sub">${esc(s.label)}</th>`);
  h += `<th class="col-out">${esc(outputStr)}</th>`;
  h += '</tr></thead>';

  h += '<tbody>';
  rows.forEach(row => {
    const cls = row.out ? 'row-true' : 'row-false';
    h += `<tr class="${cls}">`;
    vars.forEach(v     => h += `<td class="col-var">${row.vars[v]}</td>`);
    subExprs.forEach(s => h += `<td class="col-sub">${row.subs[s.label]}</td>`);
    h += `<td class="col-out"><span class="badge badge-${row.out}">${row.out}</span></td>`;
    h += '</tr>';
  });
  h += '</tbody>';
  tbl.innerHTML = h;

  const trueCount  = rows.filter(r => r.out).length;
  const falseCount = rows.length - trueCount;
  const total      = rows.length;

  let classifier, clsClass;
  if (trueCount === total)  { classifier = 'Tautology';     clsClass = 'cls-tautology'; }
  else if (trueCount === 0) { classifier = 'Contradiction'; clsClass = 'cls-contradiction'; }
  else                      { classifier = 'Satisfiable';   clsClass = 'cls-satisfiable'; }

  document.getElementById('stats-bar').innerHTML = `
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <span class="stat-pill"><span class="dot-green"></span>${trueCount} row${trueCount!==1?'s':''} = 1</span>
      <span class="stat-pill"><span class="dot-gray"></span>${falseCount} row${falseCount!==1?'s':''} = 0</span>
      <span class="stat-pill">${total} total</span>
    </div>
    <span class="classifier ${clsClass}">${classifier}</span>
  `;
}

function showError(msg) {
  document.getElementById('error-container').innerHTML =
    `<div class="error-box">⚠ ${esc(msg)}</div>`;
  document.getElementById('output').style.display = 'none';
}

function clearError() {
  document.getElementById('error-container').innerHTML = '';
}

function generate() {
  const raw1 = document.getElementById('expr-input').value.trim();
  const raw2 = document.getElementById('expr-input2').value.trim();
  const compareMode = document.getElementById('compare-section').classList.contains('visible') && raw2;
  clearError();
  if (!raw1) return;

  try {
    const ast1 = new Parser(tokenize(raw1)).parse();

    if (compareMode) {
      const ast2 = new Parser(tokenize(raw2)).parse();
      const vars = [...new Set([...getVars(ast1), ...getVars(ast2)])].sort();
      if (vars.length > 8) throw new Error(`Too many variables combined (${vars.length}). Max is 8.`);
      renderCompare(ast1, ast2, vars);
    } else {
      const data = buildTable(ast1);
      document.getElementById('parsed-label').innerHTML =
        `<span class="label">Parsed as</span><strong>${esc(data.outputStr)}</strong>`;
      renderTable(data);
    }

    document.getElementById('output').style.display = 'block';
  } catch (e) {
    showError(e.message);
  }
}

function renderCompare(ast1, ast2, vars) {
  const str1 = pretty(ast1), str2 = pretty(ast2);
  const numRows = 1 << vars.length;
  const tbl = document.getElementById('truth-table');

  document.getElementById('parsed-label').innerHTML =
    `<span class="label">Comparing</span><strong>${esc(str1)}</strong> &nbsp;≡?&nbsp; <strong>${esc(str2)}</strong>`;

  let mismatches = 0;
  let h = '<thead><tr>';
  vars.forEach(v => h += `<th class="col-var">${v}</th>`);
  h += `<th class="col-out">${esc(str1)}</th>`;
  h += `<th class="col-out2">${esc(str2)}</th>`;
  h += `<th class="col-diff">≡</th>`;
  h += '</tr></thead><tbody>';

  for (let i = 0; i < numRows; i++) {
    const env = {};
    vars.forEach((v, j) => { env[v] = (i >> (vars.length - 1 - j)) & 1; });
    const o1 = eval_(ast1, env), o2 = eval_(ast2, env);
    const match = o1 === o2;
    if (!match) mismatches++;
    const cls = match ? 'row-match' : 'row-mismatch';
    h += `<tr class="${cls} ${o1 ? 'row-true' : 'row-false'}">`;
    vars.forEach(v => h += `<td class="col-var">${env[v]}</td>`);
    h += `<td class="col-out"><span class="badge badge-${o1}">${o1}</span></td>`;
    h += `<td class="col-out2"><span class="badge badge-${o2}">${o2}</span></td>`;
    h += `<td class="col-diff">${match
      ? '<span class="badge-match">✓</span>'
      : '<span class="badge-mismatch">✗</span>'}</td>`;
    h += '</tr>';
  }
  h += '</tbody>';
  tbl.innerHTML = h;

  const equivalent = mismatches === 0;
  document.getElementById('stats-bar').innerHTML = `
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <span class="stat-pill">${numRows} rows</span>
      <span class="stat-pill">${mismatches} mismatch${mismatches !== 1 ? 'es' : ''}</span>
    </div>
    <span class="classifier ${equivalent ? 'cls-equivalent' : 'cls-notequivalent'}">
      ${equivalent ? 'Equivalent ✓' : 'Not equivalent ✗'}
    </span>
  `;
}

function toggleCompare() {
  const sec = document.getElementById('compare-section');
  const btn = document.getElementById('compare-btn');
  const visible = sec.classList.toggle('visible');
  btn.classList.toggle('active', visible);
  btn.textContent = visible ? '－ Compare' : '＋ Compare';
  if (visible) {
    document.getElementById('expr-input2').focus();
  } else {
    generate();
  }
}

function tryExample(expr) {
  document.getElementById('expr-input').value = expr;
  generate();
}

function toggleCol(type, visible) {
  const tbl = document.getElementById('truth-table');
  tbl.classList.toggle('hide-' + type, !visible);
}

function wireTextarea(el, minHeight) {
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); generate(); return; }
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = el.selectionStart, end = el.selectionEnd;
      el.value = el.value.slice(0, s) + '  ' + el.value.slice(end);
      el.selectionStart = el.selectionEnd = s + 2;
      resize(el, minHeight);
    }
  });
  el.addEventListener('input', () => {
    resize(el, minHeight);
    if (el.id === 'expr-input2') {
      clearTimeout(el._debounce);
      el._debounce = setTimeout(() => { if (el.value.trim()) generate(); }, 600);
    }
  });
}

function resize(el, minHeight) {
  el.style.height = 'auto';
  el.style.height = Math.max(minHeight, el.scrollHeight) + 'px';
}

wireTextarea(document.getElementById('expr-input'),  90);
wireTextarea(document.getElementById('expr-input2'), 60);
