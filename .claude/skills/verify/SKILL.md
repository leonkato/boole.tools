---
name: verify
description: How to verify a change to boole.tools, which has no automated tests — JS syntax check, pure-logic sanity under Node, headless-Chrome DOM harness, inline-onclick attribute check, and navigation link check. Use before pushing any change.
---

# Verification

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
4. **Inline-onclick attributes**: extract `onclick="..."` strings with a regex, HTML-decode them, and run them through `new Function(...)` with stub callbacks. Catches the apostrophe-quote bug before it ships (see the onclick gotcha in the root `CLAUDE.md`).
5. **Navigation**: render each page with `--dump-dom`, grep `href="..."`, confirm every link points at an explicit `index.html` (or external URL), not a bare directory.
