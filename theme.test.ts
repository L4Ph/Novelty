import { describe, expect, test } from "nsh/test";
import theme from "./theme.json";

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const ratio = (a: string, b: string): number => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

/** `share` of `front` in `back`. */
const mix = (front: string, back: string, share: number): string =>
  `#${[1, 3, 5]
    .map((i) => {
      const [f, b] = [front, back].map((hex) => Number.parseInt(hex.slice(i, i + 2), 16));
      return Math.round(f * share + b * (1 - share))
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`.toUpperCase();

const { light, dark } = theme.cssVars;

test("paper and ink only change places in the dark", () => {
  expect([dark.background, dark.foreground]).toEqual([light.foreground, light.background]);
  // As https://colorbase.app/ja/tools/contrast-checker measures the two.
  expect(ratio(light.background, light.foreground).toFixed(1)).toBe("14.5");
});

describe("the rest is mixed of them, and can be read", () => {
  for (const [mode, c] of Object.entries(theme.cssVars).filter(([name]) => name !== "theme") as [
    string,
    typeof light,
  ][]) {
    test(mode, () => {
      const ink = (share: number) => mix(c.foreground, c.background, share);
      expect([c["muted-foreground"], c.border, c.accent, c.card]).toEqual(
        [0.7, 0.18, 0.1, 0.05].map(ink),
      );
      const low = [c["muted-foreground"], c.foreground, c.destructive].filter(
        (text) => ratio(text, c.background) < 4.5 || ratio(text, c.accent) < 4.5,
      );
      expect(low).toEqual([]);
    });
  }
});
