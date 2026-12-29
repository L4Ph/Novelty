// Shared Oxlint config derived from the Native Shell (NSH) documentation.
// See README.md for the mapping from NSH docs to rules.

import type { OxlintConfig } from "oxlint";

const pluginPath = decodeURIComponent(new URL("./plugin.ts", import.meta.url).pathname);

const typeScriptFiles = ["**/*.{ts,tsx,mts,cts}"];
const testFiles = ["**/*.{test,spec}.{ts,tsx,mts,cts}", "**/__tests__/**/*.{ts,tsx,mts,cts}"];

const config: OxlintConfig = {
  env: { browser: true, es2024: true, node: true },
  ignorePatterns: [
    "**/node_modules/**",
    "**/.nsh/**",
    "**/target/**",
    "**/dist/**",
    "**/crates/**",
    "**/ext/**",
    "**/lean/**",
    "**/docs/**",
  ],
  jsPlugins: [pluginPath],
  plugins: ["eslint", "typescript", "unicorn", "oxc", "import", "promise"],
  rules: {
    // Language-level correctness (NSH Coding Guides: clean, declarative TSX).
    eqeqeq: "error",
    "no-alert": "error",
    "no-eval": "error",
    "no-var": "error",
    "prefer-const": "error",
    "no-nested-ternary": "error",
    "no-promise-executor-return": "error",
    "promise/no-new-statics": "error",
    "typescript/consistent-type-imports": "error",
    "typescript/no-explicit-any": "error",
    "typescript/switch-exhaustiveness-check": [
      "error",
      { allowDefaultCaseForExhaustiveSwitch: true, considerDefaultExhaustiveForUnions: true },
    ],
    "typescript/no-non-null-assertion": "error",
    "typescript/no-confusing-non-null-assertion": "error",
    "unicorn/prefer-set-has": "error",
    "import/no-duplicates": ["error", { considerQueryString: true }],
    "import/no-self-import": "error",

    // NSH-specific rules (see plugin.ts and README.md).
    "nsh/no-raw-color": "error",
    "nsh/no-palette-class": "error",
    "nsh/no-arbitrary-class": "error",
    "nsh/no-nsh-base-import": "error",
    "nsh/no-text-icon": "error",
    "nsh/no-signal-write-in-effect": "error",
    "nsh/require-pressable-label": "error",
    "nsh/no-index-key": "error",
    "nsh/no-broad-disable": "error",
    "nsh/no-raw-size": "error",
  },
  overrides: [
    {
      files: typeScriptFiles,
      rules: {
        "no-throw-literal": "off",
      },
    },
    {
      files: testFiles,
      rules: {
        "nsh/no-raw-size": "off",
        "typescript/no-explicit-any": "off",
        "typescript/no-non-null-assertion": "off",
      },
    },
  ],
};

export default config;
