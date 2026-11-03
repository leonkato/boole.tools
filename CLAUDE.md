# boole.tools

A small collection of static, single-page boolean-logic playgrounds. Currently:
**Logic Lab** (truth-table generator with equivalence compare) and **K-Map**
(Karnaugh map with Quine–McCluskey minimization). Hosted as plain files on
GitHub Pages.

## Constraints (do not violate without discussion)

- **No build step.** No npm, no bundler, no transpilation. Edit a file → push → done.
- **No dependencies.** Vanilla HTML/CSS/JS only. No frameworks, no CDN scripts.
- **`file://` must work.** All inter-page links use explicit `index.html`, never bare directories — a browser opening `file:///.../logic-lab/` shows a directory listing rather than serving the index.
- **Relative paths only.** No leading `/` on any href/src — the repo deploys to a GitHub Pages project subpath.

## Shared parser API (`shared/parser.js`)

Globals exposed (no module system, classic scripts):

- `tokenize(src)` → token array. Accepts `AND/OR/NOT/XOR/NAND/NOR/XNOR`, symbols `& | + ! ~ ^ '`, juxtaposition for implicit AND, and unicode `∧ ∨ ¬ ⊕ ·`. Variables are single letters A–Z (uppercased).
- `class Parser(toks)` with `.parse()` → AST. Precedence low→high: OR · XOR · AND · NOT · postfix `'`.
- `eval_(node, env)` → 0 / 1. `env[varName]` is 0/1. Throws on unknown node type.
- `getVars(ast)` → sorted alphabetical array of variable names.
- `pretty(ast)` → string with unicode operators (∧ ∨ ¬ ⊕). Throws on unknown node type.
- `esc(s)` → HTML-escaped string. Escapes `& < > " '` (safe in element text *and* attribute values).

Always reuse these for new tools — do not write a second parser.

## Workflows (lazy-loaded)

- **Adding a new tool**: use the `add-tool` skill (`.claude/skills/add-tool/SKILL.md`).
- **Verifying a change**: there are no automated tests. Use the `verify` skill (`.claude/skills/verify/SKILL.md`) before pushing.
- **K-Map internals**: documented in `kmap/CLAUDE.md`, loaded automatically when working under `kmap/`.

## onclick attribute gotcha

Inline `onclick="tryExample(...)"` is double-HTML-decoded by the time JS sees it. If the JS string contains `'`, wrap it in `"..."` and use `&quot;` for the outer quoting; if it contains `"`, do the inverse. **Do not** use `&apos;` inside a single-quoted JS string — `&apos;` decodes to `'` and terminates the string mid-arg, throwing `SyntaxError` at click time. Pattern that works:

```html
<span class="example-chip" onclick="tryExample(&quot;ABC + ABC' + A'BC&quot;)">ABC + ABC' + A'BC</span>
```

## Non-goals

- No SPA routing. Page navigation = full page reload. That's a feature.
- No state persistence. Each tool starts blank.
- No analytics, no tracking, no service worker.
- No Tailwind or CSS framework — keep using `shared/style.css` tokens.
