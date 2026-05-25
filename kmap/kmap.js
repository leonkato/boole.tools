// K-Map tool — Quine–McCluskey minimization + Gray-coded grid renderer.
// Depends on globals from shared/parser.js: tokenize, Parser, eval_, getVars, pretty, esc.

const MAX_VARS = 4;
const PALETTE  = ['#ef4444', '#3b82f6', '#16a34a', '#f59e0b', '#a855f7', '#14b8a6'];

let lastExpr = '';

// ════════════════════════════════════════════════════════════
//  Helpers
// ════════════════════════════════════════════════════════════

function countLiterals(ast) {
  let n = 0;
  (function walk(node) {
    if (node.t === 'VAR') { n++; return; }
    if (node.o) walk(node.o);
    if (node.l) walk(node.l);
    if (node.r) walk(node.r);
  })(ast);
  return n;
}

function popcount(x) {
  let c = 0;
  while (x) { c += x & 1; x >>>= 1; }
  return c;
}

function buildMinterms(ast, vars) {
  const n = vars.length;
  const numRows = 1 << n;
  const minterms = [];
  for (let i = 0; i < numRows; i++) {
    const env = {};
    vars.forEach((v, j) => { env[v] = (i >> (n - 1 - j)) & 1; });
    if (eval_(ast, env)) minterms.push(i);
  }
  return minterms;
}

// ════════════════════════════════════════════════════════════
//  Quine–McCluskey minimization
//  Implicant shape: { value, mask } — mask bit=1 means "fixed", bit=0 means "don't care".
// ════════════════════════════════════════════════════════════

function coversMinterm(implicant, m) {
  return (m & implicant.mask) === (implicant.value & implicant.mask);
}

function minimize(minterms, numVars) {
  if (minterms.length === 0) return { primes: [], cover: [] };
  if (minterms.length === (1 << numVars)) {
    // Tautology: a single implicant with no fixed bits covers everything.
    const taut = { value: 0, mask: 0 };
    taut.covers = minterms.slice();
    return { primes: [taut], cover: [taut] };
  }

  const fullMask = (1 << numVars) - 1;
  let current = minterms.map(m => ({ value: m, mask: fullMask }));
  const primesMap = new Map();

  while (current.length > 0) {
    const combined = new Array(current.length).fill(false);
    const next = new Map();

    for (let i = 0; i < current.length; i++) {
      for (let j = i + 1; j < current.length; j++) {
        const a = current[i], b = current[j];
        if (a.mask !== b.mask) continue;
        const diff = (a.value ^ b.value) & a.mask;
        if (diff === 0 || (diff & (diff - 1)) !== 0) continue; // not exactly one differing bit
        const newMask = a.mask & ~diff;
        const newValue = a.value & newMask;
        const key = `${newValue}:${newMask}`;
        if (!next.has(key)) next.set(key, { value: newValue, mask: newMask });
        combined[i] = true;
        combined[j] = true;
      }
    }

    for (let i = 0; i < current.length; i++) {
      if (!combined[i]) {
        const key = `${current[i].value}:${current[i].mask}`;
        if (!primesMap.has(key)) primesMap.set(key, current[i]);
      }
    }
    current = [...next.values()];
  }

  const primes = [...primesMap.values()];
  primes.forEach(p => { p.covers = minterms.filter(m => coversMinterm(p, m)); });

  // Build cover: pull out essential primes first, then brute-force the cyclic remainder.
  // Iterate essentials because removing an essential's minterms can promote a non-essential
  // prime to essential in the next pass.
  const uncovered = new Set(minterms);
  const cover = [];

  while (uncovered.size > 0) {
    let essential = null;
    for (const m of uncovered) {
      const candidates = primes.filter(p => !cover.includes(p) && p.covers.includes(m));
      if (candidates.length === 1) { essential = candidates[0]; break; }
    }
    if (!essential) break;
    cover.push(essential);
    essential.covers.forEach(m => uncovered.delete(m));
  }

  // Anything left is the cyclic remainder. Enumerate subsets of the remaining primes
  // and pick the cover with minimum total literal count (popcount of mask).
  if (uncovered.size > 0) {
    const remaining     = primes.filter(p => !cover.includes(p));
    const remainingArr  = [...uncovered];
    if (remaining.length > 16) {
      // Safety hatch — should never trigger at n ≤ 4. Fall back to greedy.
      while (uncovered.size > 0) {
        let best = null, bestScore = -1, bestLits = Infinity;
        for (const p of remaining) {
          if (cover.includes(p)) continue;
          const score = p.covers.filter(m => uncovered.has(m)).length;
          if (score === 0) continue;
          const lits = popcount(p.mask);
          if (score > bestScore || (score === bestScore && lits < bestLits)) {
            best = p; bestScore = score; bestLits = lits;
          }
        }
        if (!best) break;
        cover.push(best);
        best.covers.forEach(m => uncovered.delete(m));
      }
    } else {
      let bestSubset = null, bestLits = Infinity, bestCount = Infinity;
      const N = 1 << remaining.length;
      for (let mask = 1; mask < N; mask++) {
        let lits = 0, count = 0;
        const covered = new Set();
        for (let i = 0; i < remaining.length; i++) {
          if (mask & (1 << i)) {
            const p = remaining[i];
            lits += popcount(p.mask);
            count++;
            p.covers.forEach(m => covered.add(m));
          }
        }
        if (!remainingArr.every(m => covered.has(m))) continue;
        if (lits < bestLits || (lits === bestLits && count < bestCount)) {
          bestSubset = mask; bestLits = lits; bestCount = count;
        }
      }
      if (bestSubset !== null) {
        for (let i = 0; i < remaining.length; i++) {
          if (bestSubset & (1 << i)) cover.push(remaining[i]);
        }
      }
    }
  }

  return { primes, cover };
}

// ════════════════════════════════════════════════════════════
//  Term formatting
// ════════════════════════════════════════════════════════════

function formatTerm(implicant, vars) {
  if (implicant.mask === 0) return '1';
  const n = vars.length;
  let s = '';
  for (let i = 0; i < n; i++) {
    const bit = 1 << (n - 1 - i);
    if (implicant.mask & bit) {
      s += vars[i];
      if (!(implicant.value & bit)) s += "'";
    }
  }
  return s;
}

function formatSOP(cover, vars) {
  if (cover.length === 0) return '0';
  return cover.map(p => formatTerm(p, vars)).join(' + ');
}

// ════════════════════════════════════════════════════════════
//  K-map layout
// ════════════════════════════════════════════════════════════

function kmapLayout(numVars) {
  if (numVars === 1) return { rowBits: 0, colBits: 1, rowVarIdx: [],     colVarIdx: [0] };
  if (numVars === 2) return { rowBits: 1, colBits: 1, rowVarIdx: [0],    colVarIdx: [1] };
  if (numVars === 3) return { rowBits: 1, colBits: 2, rowVarIdx: [0],    colVarIdx: [1, 2] };
  if (numVars === 4) return { rowBits: 2, colBits: 2, rowVarIdx: [0, 1], colVarIdx: [2, 3] };
  throw new Error(`Unsupported variable count: ${numVars}`);
}

function gray(i) { return i ^ (i >> 1); }

function cellMinterm(r, c, layout) {
  return (gray(r) << layout.colBits) | gray(c);
}

function bitsLabel(value, bits) {
  let s = '';
  for (let i = 0; i < bits; i++) s += (value >> (bits - 1 - i)) & 1;
  return s;
}

function contiguousRuns(sortedArr) {
  if (sortedArr.length === 0) return [];
  const runs = [];
  let start = sortedArr[0], end = sortedArr[0];
  for (let i = 1; i < sortedArr.length; i++) {
    if (sortedArr[i] === end + 1) end = sortedArr[i];
    else { runs.push([start, end]); start = end = sortedArr[i]; }
  }
  runs.push([start, end]);
  return runs;
}

// ════════════════════════════════════════════════════════════
//  Renderer
// ════════════════════════════════════════════════════════════

function renderKmap({ vars, minterms, layout, cover }) {
  const numRows = 1 << layout.rowBits;
  const numCols = 1 << layout.colBits;
  const mintermSet = new Set(minterms);

  const rowVarLabel = layout.rowVarIdx.map(i => vars[i]).join('');
  const colVarLabel = layout.colVarIdx.map(i => vars[i]).join('');
  const cornerLabel = rowVarLabel
    ? `${rowVarLabel} \\ ${colVarLabel}`
    : colVarLabel;

  let h = '<div class="kmap-wrap"><table class="kmap-table"><thead><tr>';
  h += `<th class="kmap-corner">${esc(cornerLabel)}</th>`;
  for (let c = 0; c < numCols; c++) {
    h += `<th class="kmap-col-label">${bitsLabel(gray(c), layout.colBits)}</th>`;
  }
  h += '</tr></thead><tbody>';
  for (let r = 0; r < numRows; r++) {
    h += '<tr>';
    h += `<th class="kmap-row-label">${bitsLabel(gray(r), layout.rowBits)}</th>`;
    for (let c = 0; c < numCols; c++) {
      const m = cellMinterm(r, c, layout);
      const isOne = mintermSet.has(m);
      const cls = `kmap-cell ${isOne ? 'cell-one' : 'cell-zero'}`;
      h += `<td class="${cls}" data-r="${r}" data-c="${c}" data-m="${m}">${isOne ? 1 : 0}<span class="cell-idx">${m}</span></td>`;
    }
    h += '</tr>';
  }
  h += '</tbody></table><div class="kmap-overlays" id="kmap-overlays"></div></div>';

  document.getElementById('kmap-grid').innerHTML = h;

  // After the table is in the DOM, compute overlay rectangles per prime in cover.
  const wrap = document.querySelector('.kmap-wrap');
  const overlays = document.getElementById('kmap-overlays');
  const wrapRect = wrap.getBoundingClientRect();

  const drawRect = (r1, r2, c1, c2, color, inset) => {
    const tl = wrap.querySelector(`td[data-r="${r1}"][data-c="${c1}"]`);
    const br = wrap.querySelector(`td[data-r="${r2}"][data-c="${c2}"]`);
    if (!tl || !br) return null;
    const tlRect = tl.getBoundingClientRect();
    const brRect = br.getBoundingClientRect();
    const left   = tlRect.left - wrapRect.left + inset;
    const top    = tlRect.top  - wrapRect.top  + inset;
    const width  = brRect.right  - tlRect.left - inset * 2;
    const height = brRect.bottom - tlRect.top  - inset * 2;
    const el = document.createElement('div');
    el.className = 'kmap-group';
    el.style.left   = `${left}px`;
    el.style.top    = `${top}px`;
    el.style.width  = `${width}px`;
    el.style.height = `${height}px`;
    el.style.borderColor = color;
    overlays.appendChild(el);
    return { left, top, width, height };
  };

  const drawWrapMarker = (cx, cy, color) => {
    const el = document.createElement('div');
    el.className = 'kmap-wrap-marker';
    el.style.left = `${cx - 5}px`;
    el.style.top  = `${cy - 5}px`;
    el.style.background = color;
    overlays.appendChild(el);
  };

  cover.forEach((p, idx) => {
    const color = PALETTE[idx % PALETTE.length];
    const inset = 4 + idx * 2;

    if (p.mask === 0) {
      // Tautology — wraps the whole grid.
      drawRect(0, numRows - 1, 0, numCols - 1, color, inset);
      return;
    }

    // Find the cells this implicant covers (only 1-cells, by construction).
    const rowsHit = new Set();
    const colsHit = new Set();
    for (let r = 0; r < numRows; r++) {
      for (let c = 0; c < numCols; c++) {
        const m = cellMinterm(r, c, layout);
        if (mintermSet.has(m) && coversMinterm(p, m)) {
          rowsHit.add(r); colsHit.add(c);
        }
      }
    }
    const rowRuns = contiguousRuns([...rowsHit].sort((a, b) => a - b));
    const colRuns = contiguousRuns([...colsHit].sort((a, b) => a - b));

    // Detect Gray-code wrap: both first and last index present, but contiguousRuns split them.
    const rowWraps = rowsHit.has(0) && rowsHit.has(numRows - 1) && rowRuns.length > 1;
    const colWraps = colsHit.has(0) && colsHit.has(numCols - 1) && colRuns.length > 1;

    rowRuns.forEach(rr => colRuns.forEach(cr => {
      const rect = drawRect(rr[0], rr[1], cr[0], cr[1], color, inset);
      if (!rect) return;
      // Place a wrap marker on each edge that connects via wrap-around.
      if (rowWraps && rr[0] === 0) {
        drawWrapMarker(rect.left + rect.width / 2, rect.top, color);
      }
      if (rowWraps && rr[1] === numRows - 1) {
        drawWrapMarker(rect.left + rect.width / 2, rect.top + rect.height, color);
      }
      if (colWraps && cr[0] === 0) {
        drawWrapMarker(rect.left, rect.top + rect.height / 2, color);
      }
      if (colWraps && cr[1] === numCols - 1) {
        drawWrapMarker(rect.left + rect.width, rect.top + rect.height / 2, color);
      }
    }));
  });
}

function renderResult({ ast, vars, minterms, cover }) {
  const origExpr     = pretty(ast);
  const origLiterals = countLiterals(ast);
  const minExpr      = formatSOP(cover, vars);
  const minLiterals  = cover.reduce((s, p) => s + popcount(p.mask), 0);

  document.getElementById('parsed-label').innerHTML =
    `<span class="label">Parsed as</span><strong>${esc(origExpr)}</strong>`;

  // Show literal-count details only when there is an actual SOP cover with literals.
  // Contradictions (cover empty) and tautologies (cover = single mask-0 implicant) just
  // need the cell-count summary — counting literals there is misleading.
  const hasRealCover = cover.length > 0 && cover[0].mask !== 0;

  let html = '';
  html += `<div class="result-section">`;
  html += `<div class="result-label">Minimized sum of products</div>`;
  html += `<div class="result-expr">${esc(minExpr)}</div>`;
  html += `<div class="result-stats">`;
  if (hasRealCover) {
    html += `<span class="stat-pill">${cover.length} prime${cover.length !== 1 ? 's' : ''} in cover</span>`;
    html += `<span class="stat-pill">${minLiterals} literal${minLiterals !== 1 ? 's' : ''}</span>`;
    if (origLiterals > minLiterals) {
      const saved = origLiterals - minLiterals;
      html += `<span class="stat-pill saved">−${saved} literal${saved !== 1 ? 's' : ''}</span>`;
    }
  }
  html += `<span class="stat-pill">${minterms.length} / ${1 << vars.length} cells = 1</span>`;
  html += `</div></div>`;

  if (hasRealCover) {
    html += `<div class="legend-section"><div class="result-label">Groups</div><div class="group-legend">`;
    cover.forEach((p, idx) => {
      const term  = formatTerm(p, vars);
      const color = PALETTE[idx % PALETTE.length];
      html += `<div class="group-item"><span class="group-swatch" style="background:${color}"></span><code>${esc(term)}</code></div>`;
    });
    html += `</div></div>`;
  }

  document.getElementById('result-section').innerHTML = html;
}

// ════════════════════════════════════════════════════════════
//  UI wiring
// ════════════════════════════════════════════════════════════

function showError(msg) {
  document.getElementById('error-container').innerHTML =
    `<div class="error-box">⚠ ${esc(msg)}</div>`;
  document.getElementById('output').style.display = 'none';
}

function clearError() {
  document.getElementById('error-container').innerHTML = '';
}

function generate() {
  const raw = document.getElementById('expr-input').value.trim();
  clearError();
  if (!raw) return;

  try {
    const ast = new Parser(tokenize(raw)).parse();
    const vars = getVars(ast);
    if (vars.length < 1) throw new Error('No variables found. Use letters like A, B, C.');
    if (vars.length > MAX_VARS) throw new Error(`K-maps in this tool support up to ${MAX_VARS} variables (got ${vars.length}). Try Logic Lab for larger expressions.`);

    const minterms = buildMinterms(ast, vars);
    const layout   = kmapLayout(vars.length);
    const { cover } = minimize(minterms, vars.length);

    document.getElementById('output').style.display = 'block';
    renderKmap({ vars, minterms, layout, cover });
    renderResult({ ast, vars, minterms, cover });
    lastExpr = raw;
  } catch (e) {
    lastExpr = '';
    showError(e.message);
  }
}

function tryExample(expr) {
  document.getElementById('expr-input').value = expr;
  generate();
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
  el.addEventListener('input', () => resize(el, minHeight));
}

function resize(el, minHeight) {
  el.style.height = 'auto';
  el.style.height = Math.max(minHeight, el.scrollHeight) + 'px';
}

wireTextarea(document.getElementById('expr-input'), 90);

// Re-render the K-map on window resize so overlay rectangles track the cells.
// The @media (max-width:600px) breakpoint in kmap.css changes cell dimensions, so
// without this the overlay positions desync from the table after a resize.
let _resizeT;
window.addEventListener('resize', () => {
  clearTimeout(_resizeT);
  _resizeT = setTimeout(() => { if (lastExpr) generate(); }, 150);
});
