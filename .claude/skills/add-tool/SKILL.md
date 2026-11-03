---
name: add-tool
description: Steps for adding a new boolean-logic tool page to boole.tools (new folder, header nav entries, landing-page card). Use when creating a new tool or when asked how tools are wired together.
---

# Adding a new tool

The site is designed for this. Steps:

1. Create `newtool/` with `index.html`, `newtool.css`, `newtool.js`.
2. Copy the `<head>` and `<header>` from an existing tool's `index.html`. Update the title, the logo glyph, the H1, and add an `<a>` to the header `.header-nav` for the new tool. Add the same new `<a>` to the nav of every existing tool's index.html.
3. Link `../shared/style.css` first, then the tool's own CSS. Source `../shared/parser.js` as a regular `<script>`, then the tool's own `<script defer>`.
4. Add a `<a class="tool-card">` to the root `index.html` linking to `newtool/index.html`.
5. Use the same `.card`, `.btn`, `#expr-input`, `.example-chip`, `.syntax-hint`, `#error-container` patterns as the existing tools for visual consistency.

The "add tool" cost is intentionally one folder + one card + one nav-entry update per existing tool. If that ever feels heavy, that's a signal to introduce shared header *content* (currently shared only via shared/style.css).

Remember the constraints in the root `CLAUDE.md`: no build step, no dependencies, `file://` must work (explicit `index.html` in every link), relative paths only. Run the `verify` skill before pushing.
