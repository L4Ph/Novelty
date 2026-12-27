import nsh from "nsh-oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  ...nsh,
  ignorePatterns: [...(nsh.ignorePatterns ?? []), "packages/nsh-oxlint-config/test/**"],
  rules: {
    ...nsh.rules,
    "nsh/no-nsh-base-import": [
      "error",
      {
        allow: [
          "(^|/)src/ui/",
          "(^|/)src/components/",
          "(^|/)App\\.tsx$",
          "(^|/)src/store/(nav|toasts)\\.ts$",
        ],
      },
    ],
  },
});
