# K-Map specifics

- `MAX_VARS = 4`. 1–4 variables only. Higher needs stacked grids; not implemented.
- `const PALETTE = [...]` near top of `kmap.js` is the single source of truth for group colours — used by overlay borders, wrap-edge markers, and legend swatches via inline style. Do not reintroduce `--gN` CSS variables.
- `minimize(minterms, numVars)` = Quine–McCluskey prime finding + iterative essential-prime extraction + brute-force subset enumeration of the cyclic remainder. Guaranteed minimum literal count at n ≤ 4. Greedy fallback only triggers when `remaining > 16` primes (unreachable at n ≤ 4).
- Wrap-around groups draw multiple rectangles of the same color plus small `.kmap-wrap-marker` dots on the wrap edges.
- `lastExpr` + debounced `resize` listener re-renders on window resize so overlays track cell dimensions across the 600px CSS breakpoint.
