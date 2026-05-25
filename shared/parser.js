// ════════════════════════════════════════════════════════════
//  Shared boolean-expression parser used by every boole.tools page.
//  Globals (intentional — no module system; tools just include this script):
//    tokenize, Parser, eval_, getVars, pretty, esc
// ════════════════════════════════════════════════════════════

function tokenize(src) {
  const toks = [];
  let i = 0;
  while (i < src.length) {
    if (/\s/.test(src[i])) { i++; continue; }

    const rest = src.slice(i);

    if (/^XNOR\b/i.test(rest)) { toks.push({t:'XNOR'}); i+=4; continue; }
    if (/^XOR\b/i.test(rest))  { toks.push({t:'XOR'});  i+=3; continue; }
    if (/^AND\b/i.test(rest))  { toks.push({t:'AND'});  i+=3; continue; }
    if (/^NOT\b/i.test(rest))  { toks.push({t:'NOT'});  i+=3; continue; }
    if (/^NOR\b/i.test(rest))  { toks.push({t:'NOR'});  i+=3; continue; }
    if (/^OR\b/i.test(rest))   { toks.push({t:'OR'});   i+=2; continue; }
    if (/^NAND\b/i.test(rest)) { toks.push({t:'NAND'}); i+=4; continue; }

    const c = src[i];
    if (c === '&' || c === '∧' || c === '·')  { toks.push({t:'AND'});  i++; continue; }
    if (c === '|' || c === '∨' || c === '+')  { toks.push({t:'OR'});   i++; continue; }
    if (c === '!' || c === '~' || c === '¬')  { toks.push({t:'NOT'});  i++; continue; }
    if (c === '^' || c === '⊕')               { toks.push({t:'XOR'});  i++; continue; }
    if (c === "'")                             { toks.push({t:'PRIME'}); i++; continue; }
    if (c === '(')                             { toks.push({t:'LP'});   i++; continue; }
    if (c === ')')                             { toks.push({t:'RP'});   i++; continue; }
    if (/[A-Za-z]/.test(c))                   { toks.push({t:'VAR', n: c.toUpperCase()}); i++; continue; }

    throw new SyntaxError(`Unexpected character '${c}' at position ${i + 1}.`);
  }
  return toks;
}

// Precedence (low → high): OR → XOR → AND → NOT → postfix
class Parser {
  constructor(toks) { this.toks = toks; this.p = 0; }
  peek()    { return this.toks[this.p]; }
  consume() { return this.toks[this.p++]; }

  parse() {
    if (!this.toks.length) throw new SyntaxError('Empty expression.');
    const e = this.parseOr();
    if (this.p < this.toks.length)
      throw new SyntaxError(`Unexpected '${this.peek().t}' — missing an operator?`);
    return e;
  }

  parseOr() {
    let l = this.parseXor();
    while (this.peek()?.t === 'OR' || this.peek()?.t === 'NOR') {
      const op = this.consume().t;
      const r = this.parseXor();
      l = op === 'NOR' ? {t:'NOT', o:{t:'OR', l, r}} : {t:'OR', l, r};
    }
    return l;
  }

  parseXor() {
    let l = this.parseAnd();
    while (this.peek()?.t === 'XOR' || this.peek()?.t === 'XNOR') {
      const op = this.consume().t;
      const r = this.parseAnd();
      l = op === 'XNOR' ? {t:'NOT', o:{t:'XOR', l, r}} : {t:'XOR', l, r};
    }
    return l;
  }

  parseAnd() {
    let l = this.parseNot();
    while (true) {
      const nxt = this.peek()?.t;
      if (nxt === 'AND' || nxt === 'NAND') {
        const op = this.consume().t;
        const r = this.parseNot();
        l = op === 'NAND' ? {t:'NOT', o:{t:'AND', l, r}} : {t:'AND', l, r};
      } else if (nxt === 'VAR' || nxt === 'LP' || nxt === 'NOT') {
        // implicit AND (juxtaposition)
        const r = this.parseNot();
        l = {t:'AND', l, r};
      } else break;
    }
    return l;
  }

  parseNot() {
    if (this.peek()?.t === 'NOT') {
      this.consume();
      return {t:'NOT', o: this.parseNot()};
    }
    return this.parsePostfix();
  }

  parsePostfix() {
    let n = this.parsePrimary();
    while (this.peek()?.t === 'PRIME') { this.consume(); n = {t:'NOT', o: n}; }
    return n;
  }

  parsePrimary() {
    const tok = this.peek();
    if (!tok) throw new SyntaxError('Unexpected end of expression.');
    if (tok.t === 'LP') {
      this.consume();
      const e = this.parseOr();
      if (this.peek()?.t !== 'RP') throw new SyntaxError('Missing closing parenthesis ).');
      this.consume();
      return e;
    }
    if (tok.t === 'VAR') { this.consume(); return {t:'VAR', n: tok.n}; }
    throw new SyntaxError(`Unexpected '${tok.t}' — expected a variable or '('.`);
  }
}

function eval_(node, env) {
  switch (node.t) {
    case 'VAR': return env[node.n] | 0;
    case 'NOT': return eval_(node.o, env) ^ 1;
    case 'AND': return eval_(node.l, env) & eval_(node.r, env);
    case 'OR':  return eval_(node.l, env) | eval_(node.r, env);
    case 'XOR': return eval_(node.l, env) ^ eval_(node.r, env);
    default: throw new Error(`Unknown AST node type: ${node.t}`);
  }
}

function getVars(node) {
  const s = new Set();
  (function walk(n) {
    if (n.t === 'VAR') { s.add(n.n); return; }
    if (n.o) walk(n.o);
    if (n.l) walk(n.l);
    if (n.r) walk(n.r);
  })(node);
  return [...s].sort();
}

function pretty(n) {
  switch (n.t) {
    case 'VAR': return n.n;
    case 'NOT':
      if (n.o.t === 'VAR') return `¬${n.o.n}`;
      if (n.o.t === 'AND' || n.o.t === 'OR' || n.o.t === 'XOR') return `¬${pretty(n.o)}`;
      return `¬(${pretty(n.o)})`;
    case 'AND': return `(${pretty(n.l)} ∧ ${pretty(n.r)})`;
    case 'OR':  return `(${pretty(n.l)} ∨ ${pretty(n.r)})`;
    case 'XOR': return `(${pretty(n.l)} ⊕ ${pretty(n.r)})`;
    default: throw new Error(`Unknown AST node type: ${n.t}`);
  }
}

function esc(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
