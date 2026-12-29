# nsh-oxlint-config

Shared Oxlint configuration encoding the Native Shell (NSH) documentation rules for
TSX and TypeScript code. Modeled after `cloudflare/oxlint-config`: import the preset
from the root `oxlint.config.ts` and extend it with project-specific rules.

## Usage

```ts
import nsh from "nsh-oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  ...nsh,
  ignorePatterns: [...(nsh.ignorePatterns ?? []), "**/generated/**"],
});
```

The package also ships the `nsh` JS plugin at `nsh-oxlint-config/plugin`.

## Mapping from NSH docs to rules

| NSH documentation rule | Oxlint rule |
|---|---|
| Theme colors come from semantic tokens; raw hex/rgb/hsl belongs in the theme source | `nsh/no-raw-color` |
| No palette classes (`bg-blue-500`) or arbitrary color classes | `nsh/no-palette-class` |
| Use spacing/type/radius scales, not arbitrary values (`p-[13px]`) | `nsh/no-arbitrary-class` |
| Sizes in a style object come from the scale too; a plain number is 0, or 1 for a line | `nsh/no-raw-size` |
| Features compose `src/ui`, they do not import `nsh/base` directly | `nsh/no-nsh-base-import` |
| Never use text characters or emoji as icons in GUI targets | `nsh/no-text-icon` |
| Do not write signals inside effects; derive state with `computed` | `nsh/no-signal-write-in-effect` |
| Icon-only pressables/images need an accessible name; decorative images are hidden | `nsh/require-pressable-label` |
| Stable domain ids for keys, never list indices | `nsh/no-index-key` |
| Avoid broad allow/disable attributes | `nsh/no-broad-disable` |
| State changes one way: Rust is asked in the store alone, once for each thing to do, and its answer is used (`modules`: what is Rust's, `store`: where it is asked) | `nsh/native-round-trip`, off until `modules` are named |
| Type-only imports and clean TypeScript | `typescript/consistent-type-imports`, `typescript/no-explicit-any`, `typescript/switch-exhaustiveness-check` |
| Prefer controlled, predictable code; no browser alerts/eval/var/nested ternary | `no-alert`, `no-eval`, `no-var`, `prefer-const`, `no-nested-ternary` |

Rules that cannot be checked statically are not covered here. Test contrast and 44pt/48dp
targets with `nsh test`; visual hierarchy, keyboard focus order and screen-reader speech
stay with the reviewer.
