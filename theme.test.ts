import { describe, expect, test } from "nsh/test";
import theme from "./theme.json";
import { mix, SHARE } from "./src/ui/theme";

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

const { light, dark } = theme.cssVars;

test("paper and ink only change places in the dark", () => {
  expect([dark.background, dark.foreground]).toEqual([light.foreground, light.background]);
  // As https://colorbase.app/ja/tools/contrast-checker measures the two.
  expect(ratio(light.background, light.foreground).toFixed(1)).toBe("13.8");
});

describe("what is mixed of them can be read, and the system's dialogs have the same colors", () => {
  for (const [mode, c] of Object.entries(theme.cssVars).filter(([name]) => name !== "theme") as [
    string,
    typeof light,
  ][]) {
    test(mode, () => {
      const muted = mix(c.foreground, c.background, SHARE.muted);
      const pressed = mix(c.foreground, c.background, SHARE.pressed);
      const low = [muted, c.foreground, c.destructive].filter(
        (text) => ratio(text, c.background) < 4.5 || ratio(text, pressed) < 4.5,
      );
      expect(low).toEqual([]);
      expect([c.popover, c["popover-foreground"], c.primary, c["muted-foreground"]]).toEqual([
        c.background,
        c.foreground,
        c.foreground,
        muted.toUpperCase(),
      ]);
    });
  }
});
