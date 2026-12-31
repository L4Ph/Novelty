import nsh from "nsh-oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  ...nsh,
  ignorePatterns: [...(nsh.ignorePatterns ?? [])],
  rules: {
    ...nsh.rules,
    // Those of novelty-ui have no look to give: a screen that takes NSH's own could draw a part anew.
    "no-restricted-imports": [
      "error",
      {
        paths: [
          {
            name: "nsh",
            importNames: [
              "Image",
              "Input",
              "List",
              "Scroll",
              "Text",
              "TextStyle",
              "View",
              "ViewStyle",
            ],
            message: "Take it from novelty-ui, which decides how it looks.",
          },
        ],
      },
    ],
    "nsh/native-round-trip": ["error", { modules: ["novelty-reader", "novelty-works"] }],
    "nsh/no-polling": ["error", { modules: ["novelty-reader", "novelty-works"] }],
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
