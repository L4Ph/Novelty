import nsh from "../index.ts";

export default {
  ...nsh,
  ignorePatterns: [],
  rules: nsh.rules,
};
