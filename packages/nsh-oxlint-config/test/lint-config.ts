import nsh from "../index.ts";

export default {
  ...nsh,
  ignorePatterns: [],
  rules: {
    ...nsh.rules,
    "nsh/native-round-trip": ["error", { modules: ["works"], store: ["test/store\\.ts$"] }],
  },
};
