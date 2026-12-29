#!/usr/bin/env bash
# Changes the Rust code in ways a test should notice, one at a time, and lists what none noticed:
# in the lines that are committed and not on main yet, or, with the name of a crate, in all of it.
set -euo pipefail

cd "$(dirname "$0")/.."
crates=("$@")
[[ $# -gt 0 ]] || crates=(novelty-reader novelty-works)

# A tree of its own to change: the tests of a crate read files from outside of it.
work=$(mktemp -d)
trap 'git worktree remove --force "$work/tree"; rm -rf "$work"' EXIT
git worktree add --quiet --detach "$work/tree" HEAD

status=0
for crate in "${crates[@]}"; do
  only=()
  if [[ $# -eq 0 ]]; then
    git diff "--relative=ext/$crate" origin/main...HEAD -- '*.rs' > "$work/$crate.diff"
    [[ -s "$work/$crate.diff" ]] || continue
    only=(--in-diff "$work/$crate.diff")
  fi
  (cd "$work/tree/ext/$crate" && PROPTEST_CASES=96 cargo mutants --in-place --timeout 90 "${only[@]}") || status=$?
done
exit "$status"
