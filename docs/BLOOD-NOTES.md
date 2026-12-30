# Blood notes

The simulation is a Blood 0.0.26 package in `sim/`, compiled to WebAssembly. For the language, read
`.claude/skills/blood/SKILL.md` (copied from the v0.0.26 tag; copy it again when Blood is upgraded).

## Commands

```sh
mise trust && mise install   # once per checkout
mise run sim:check           # blood check + blood lint
mise run sim:test            # blood test
mise run sim:build           # build/sim.wasm (build/sim.raw.wasm is the output before wasm-opt)
mise run smoke               # sim:build, then call the wasm from Node
mise x -- blood map --sig 'std.f32.*'   # look up signatures; run blood commands from sim/
```

## Exports and memory

- `sim/exports.blood` holds the wasm surface. Each function has `@export("sim_...")`, can't be generic
  and can't have `fails`. `package.blood` allows the names with `ffi: Ffi { symbols: ["sim_*"] }`.
- `[T]` and `mut [T]` parameters each become two arguments: pointer, then **item** count (not bytes).
- The host owns the buffers: `blood_alloc(bytes, 16) >>> 0` (0 means it failed), `blood_free(ptr, bytes)`.
  An input buffer must not overlap a `mut` one.
- Call `__wasm_call_ctors()` once after instantiating. The module has no imports.
- Any call can grow memory, which detaches old typed arrays. Make views of `memory.buffer` after the call.
- `u32` results arrive signed (`x >>> 0`), and `u64` is a `BigInt`.
- There are no mutable globals. To keep state between calls, put it in `std.hot.box_new(state)`, return
  the `u64` handle and use `std.hot.with_box_mut`. Tried on wasm; the counter kept its value.
- I found no safe way to get the address of a `Vec` Blood owns. Have the host allocate the buffer and Blood
  fill it, as `sim_fill_distances` does and as Blood's own `pkg/ui/web` does.
- Traps (overflow, bounds, a broken `requires`) reach JavaScript as `RuntimeError: unreachable`. Discard
  the instance after one. `__blood_last_trap_ptr()` points to four `u32`s: kind, expression id, function
  name pointer (or id) and name length.

## Size

Milestone 2's rules and tables are 125 KB after `wasm-opt -O3`. The seed was 8,634 bytes, or 6,714 after `wasm-opt -O3`. Most of that was the allocator and runtime.
For comparison: `--opt s` gives 7,127 / 5,284 and `--lto full` gives 6,967 / 6,211.
Two builds from an empty cache gave identical files.

## Floats and SIMD on wasm

Tried in a throwaway package, run in Node 26:

- `f32` `sqrt`, `sin`, `exp` and `atan2` work without imports: the maths is compiled into the module, so
  it doesn't depend on the browser's `Math`. Results matched `Math.fround(Math.*)` on the five inputs tried.
- `a * b + c` is not fused into one rounding. `std.f32.fma` is, but wasm has no such instruction, so
  expect it to be slow.
- SIMD is on by default. `std.simd.f32x4` load, multiply, add and store work. `f32x4.sqrt` gave correct
  results but compiled to one lane at a time.

## Gotchas

- **Names resolve from the current namespace only.** In `namespace sim`, `game.Game` works; in `namespace sim.tick`
  it has to be `sim.game.Game`.
- **A `with_box_mut` closure can write to a captured `mut` slice, but can't pass it on** to another function
  (`block_expand`). Write the buffer inside the closure, as `sim_route` does.
- Slices and arrays have no `.contains`; loop over them.
- Lint flags `@derive(Copy)` structs over 64 bytes.
- **Clang 23.1.0 to 23.1.6 miscompile vectorized loops**, and Arch has 23.1.5. Blood warns about it. mise
  pins conda's Clang 23.1.7, which has the fix, and `BLOOD_CC` points to it. Keep `conda:lld` on the same version.
- **`BLOOD_CACHE_DIR` refuses any folder inside the git tree.** The default, `$XDG_CACHE_HOME/blood`, is only
  checked against the Blood package, so `mise.toml` sets `XDG_CACHE_HOME` to `.cache`. This breaks if
  `package.blood` or `workspace.blood` moves to the repo root. Other programs started through mise here
  also cache in `.cache/`.
- Running `blood` without mise writes to `~/.cache/blood`. Use `mise run` or `mise x --`.
- Blood strips the wasm feature list, so `wasm-opt` fails validation unless it gets the `--enable-*` flags in
  `mise.toml`.
- mise matches Binaryen versions loosely: asking for 134 installs the oddly tagged `version_134.a`. 133 is
  an ordinary release.
- Integer arithmetic traps on overflow, in release builds too. Use `@overflow(wrap)` for hashes and random
  number generators.
- **Rows of a big `const` table needn't be `Copy`.** Read them in place (`KINDS[kind].range`) or lend them to a
  function (`affected(g, slot, KINDS[kind])`).
- `Vec.swap_remove` fails instead of trapping: `let _ = (try v.swap_remove(i)).ok()`. There is a `try_remove`, but no
  `try_swap_remove`.
- An array literal in a `for` header has no type to go by: `for i in [0u64, 2, 3]`.
- `for .. { break } else { .. }` works, and its `else` runs when the loop ends without `break`.
- `match` accepts constants as patterns, so command numbers don't need a chain of `if`.
- `@budget(max_heap_allocs: 0)` on a `priv fn` called from a test checks that ticks don't allocate.
- `std.f32.pow` compiles into the module, like the other maths, so the module still has no imports.
- In a struct of columns, mark a tower or creature by slot **and** serial. Slots are reused.
