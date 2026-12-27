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
| Features compose `src/ui`, they do not import `nsh/base` directly | `nsh/no-nsh-base-import` |
| Never use text characters or emoji as icons in GUI targets | `nsh/no-text-icon` |
| Do not write signals inside effects; derive state with `computed` | `nsh/no-signal-write-in-effect` |
| Icon-only pressables/images need an accessible name; decorative images are hidden | `nsh/require-pressable-label` |
| Stable domain ids for keys, never list indices | `nsh/no-index-key` |
| Avoid broad allow/disable attributes | `nsh/no-broad-disable` |
| Type-only imports and clean TypeScript | `typescript/consistent-type-imports`, `typescript/no-explicit-any`, `typescript/switch-exhaustiveness-check` |
| Prefer controlled, predictable code; no browser alerts/eval/var/nested ternary | `no-alert`, `no-eval`, `no-var`, `prefer-const`, `no-nested-ternary` |

Rules that cannot be checked statically (motion inventory, visual hierarchy, contrast,
44pt/48dp targets, keyboard focus order, screen-reader speech) remain review checklist
items in the app's `DESIGN.md`.
