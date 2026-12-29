import nsh from "nsh-oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  ...nsh,
  ignorePatterns: [...(nsh.ignorePatterns ?? []), "packages/nsh-oxlint-config/test/**"],
  rules: {
    ...nsh.rules,
    "nsh/native-round-trip": ["error", { modules: ["novelty-reader", "novelty-works"] }],
    "nsh/no-nsh-base-import": [
      "error",
      {
        allow: [
          "(^|/)src/components/AppPage\\.tsx$",
          "(^|/)App\\.tsx$",
          "(^|/)src/store/nav\\.ts$",
        ],
      },
    ],
  },
});
