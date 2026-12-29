import { expect, test } from "nsh/test";
import { CARD } from "novelty-ui";
import { stackOn } from "./EpisodeRow";

test("in the stack the name of every episode is in sight, on a small screen as on a large one", () => {
  for (const [x, y] of [
    [320, 568],
    [411, 914],
    [1280, 800],
  ]) {
    const up = stackOn("y", { x, y }, 0);
    const heads = up.sizes.map((size) => size * CARD.head);
    const inSight = up.starts.slice(1).map((next, i) => next - up.starts[i] - heads[i]);
    expect({ size: [x, y], hidden: inSight.filter((more) => more < -0.01) }).toEqual({
      size: [x, y],
      hidden: [],
    });
    expect(up.starts[0] > 0).toBe(true);
    // Each is in the middle, and none is larger than the one over it.
    expect(up.sizes.every((size, i) => Math.abs(up.across[i] * 2 + size * x - x) < 0.01)).toBe(
      true,
    );
    expect(up.sizes).toEqual([...up.sizes].sort((a, b) => a - b));
    // Sideways, the one in the middle ends where the screen does.
    const side = stackOn("x", { x, y }, 0);
    expect(Math.abs(side.starts[3] + CARD.scale * x - x) < 0.01).toBe(true);
  }
});
