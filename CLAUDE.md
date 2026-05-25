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

## Layout

```
boole.tools/
  index.html              landing page (tool cards + header)
  shared/
    style.css             design tokens, header, .card, .btn, inputs, error, parsed-expr
    parser.js             tokenize, Parser, eval_, getVars, pretty, esc (globals)
  logic-lab/
    index.html · logic-lab.css · logic-lab.js
  kmap/
    index.html · kmap.css · kmap.js
```

Each tool subdir is self-contained. Every page sources `../shared/style.css` and
`../shared/parser.js`, then its own `<tool>.css` and `<tool>.js`.

## Shared parser API (`shared/parser.js`)

Globals exposed (no module system, classic scripts):

- `tokenize(src)` → token array. Accepts `AND/OR/NOT/XOR/NAND/NOR/XNOR`, symbols `& | + ! ~ ^ '`, juxtaposition for implicit AND, and unicode `∧ ∨ ¬ ⊕ ·`. Variables are single letters A–Z (uppercased).
- `class Parser(toks)` with `.parse()` → AST. Precedence low→high: OR · XOR · AND · NOT · postfix `'`.
- `eval_(node, env)` → 0 / 1. `env[varName]` is 0/1. Throws on unknown node type.
- `getVars(ast)` → sorted alphabetical array of variable names.
- `pretty(ast)` → string with unicode operators (∧ ∨ ¬ ⊕). Throws on unknown node type.
- `esc(s)` → HTML-escaped string. Escapes `& < > " '` (safe in element text *and* attribute values).

Always reuse these for new tools — do not write a second parser.

## Adding a new tool

The site is designed for this. Steps:

1. Create `newtool/` with `index.html`, `newtool.css`, `newtool.js`.
2. Copy the `<head>` and `<header>` from an existing tool's `index.html`. Update the title, the logo glyph, the H1, and add an `<a>` to the header `.header-nav` for the new tool. Add the same new `<a>` to the nav of every existing tool's index.html.
3. Link `../shared/style.css` first, then the tool's own CSS. Source `../shared/parser.js` as a regular `<script>`, then the tool's own `<script defer>`.
4. Add a `<a class="tool-card">` to the root `index.html` linking to `newtool/index.html`.
5. Use the same `.card`, `.btn`, `#expr-input`, `.example-chip`, `.syntax-hint`, `#error-container` patterns as the existing tools for visual consistency.

The "add tool" cost is intentionally one folder + one card + one nav-entry update per existing tool. If that ever feels heavy, that's a signal to introduce shared header *content* (currently shared only via shared/style.css).

## K-Map specifics

- `MAX_VARS = 4`. 1–4 variables only. Higher needs stacked grids; not implemented.
- `const PALETTE = [...]` near top of `kmap.js` is the single source of truth for group colours — used by overlay borders, wrap-edge markers, and legend swatches via inline style. Do not reintroduce `--gN` CSS variables.
- `minimize(minterms, numVars)` = Quine–McCluskey prime finding + iterative essential-prime extraction + brute-force subset enumeration of the cyclic remainder. Guaranteed minimum literal count at n ≤ 4. Greedy fallback only triggers when `remaining > 16` primes (unreachable at n ≤ 4).
- Wrap-around groups draw multiple rectangles of the same color plus small `.kmap-wrap-marker` dots on the wrap edges.
- `lastExpr` + debounced `resize` listener re-renders on window resize so overlays track cell dimensions across the 600px CSS breakpoint.

## onclick attribute gotcha

Inline `onclick="tryExample(...)"` is double-HTML-decoded by the time JS sees it. If the JS string contains `'`, wrap it in `"..."` and use `&quot;` for the outer quoting; if it contains `"`, do the inverse. **Do not** use `&apos;` inside a single-quoted JS string — `&apos;` decodes to `'` and terminates the string mid-arg, throwing `SyntaxError` at click time. Pattern that works:

```html
<span class="example-chip" onclick="tryExample(&quot;ABC + ABC' + A'BC&quot;)">ABC + ABC' + A'BC</span>
```

## Verification

There are no automated tests. To verify a change:

1. **JS syntax**: `node --check shared/parser.js && node --check <tool>/<tool>.js`.
2. **Pure-logic sanity** (parser, minimizer, etc.): run the relevant pure functions under Node by concat-piping `shared/parser.js` and the tool's JS into `node -e '...'`. The minimizer is the only piece complex enough to warrant this.
3. **DOM behavior**: write a temporary `<tool>/_test.html` that loads the same scripts, stubs in the elements the tool's JS expects (`#expr-input`, `#output`, etc.), runs a few generate-and-assert cases, and writes results to a `#TEST-RESULTS` div. Run it via headless Chrome:
   ```
   "/c/Program Files/Google/Chrome/Application/chrome.exe" \
     --headless=new --disable-gpu --no-sandbox \
     --virtual-time-budget=4000 \
     --dump-dom "file:///C:/Users/saus/boole.tools/<tool>/_test.html"
   ```
   Delete `_test.html` when done — these are scratch harnesses, not committed tests.
4. **Inline-onclick attributes**: extract `onclick="..."` strings with a regex, HTML-decode them, and run them through `new Function(...)` with stub callbacks. Catches the apostrophe-quote bug before it ships.
5. **Navigation**: render each page with `--dump-dom`, grep `href="..."`, confirm every link points at an explicit `index.html` (or external URL), not a bare directory.

## Non-goals

- No SPA routing. Page navigation = full page reload. That's a feature.
- No state persistence. Each tool starts blank.
- No analytics, no tracking, no service worker.
- No Tailwind or CSS framework — keep using `shared/style.css` tokens.
