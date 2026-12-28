import { describe, expect, test } from "nsh/test";
import theme from "./theme.json";
import { knob } from "./src/ui/theme";

type Token = keyof typeof theme.cssVars.light;

const GROUNDS: Token[] = ["background", "card", "muted", "row-hover", "row-pressed"];

/** What is written on what: WCAG 2.2 AA asks 4.5:1 of text. */
const TEXT: Partial<Record<Token, Token[]>> = {
  foreground: [...GROUNDS, "secondary"],
  "muted-foreground": GROUNDS,
  primary: [...GROUNDS, "popover", "primary-subtle"],
  "card-foreground": ["card"],
  "popover-foreground": ["popover"],
  "selected-foreground": ["selected"],
  "fill-foreground": ["fill", "fill-hover", "fill-active"],
  "primary-foreground": ["primary"],
  "secondary-foreground": ["secondary"],
  "accent-foreground": ["accent"],
  destructive: ["background", "card", "popover", "destructive-subtle"],
  "destructive-foreground": ["destructive", "destructive-hover", "destructive-active"],
  success: ["background", "card", "success-subtle"],
  "success-foreground": ["success"],
  warning: ["background", "card", "warning-subtle"],
  "warning-foreground": ["warning"],
  "ink-foreground": ["ink"],
  "ink-muted": ["ink"],
  "reader-foreground": ["reader-background"],
  "reader-ruby": ["reader-background"],
};

/** What shows a state or an edge: 3:1. */
const MARKS: Partial<Record<Token, Token[]>> = {
  indicator: ["background", "card", "muted", "selected"],
  input: ["background", "card"],
  off: ["background", "card"],
  ring: ["background", "card", "muted"],
  icon: GROUNDS,
  "icon-muted": GROUNDS,
  "icon-primary": [...GROUNDS, "secondary", "selected"],
  "icon-on-primary": ["fill", "accent"],
  "icon-destructive": ["background", "card", "popover"],
  "icon-success": ["background", "card"],
  "icon-warning": ["background", "card"],
};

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

describe("contrast", () => {
  test("is measured as colorbase.app does", () => {
    // oxlint-disable-next-line nsh/no-raw-color -- a measurement, not a style
    expect(ratio("#14252a", "#66b9d2").toFixed(2)).toBe("7.11");
  });

  for (const mode of ["light", "dark"] as const) {
    test(mode, () => {
      const colors = theme.cssVars[mode];
      const low: string[] = [];
      for (const [pairs, least] of [
        [TEXT, 4.5],
        [MARKS, 3],
      ] as const) {
        for (const [front, backs] of Object.entries(pairs) as [Token, Token[]][]) {
          for (const back of backs) {
            const got = ratio(colors[front], colors[back]);
            if (got < least) low.push(`${front} on ${back} is ${got.toFixed(2)}, needs ${least}`);
          }
        }
      }
      expect(low).toEqual([]);
    });

    test(`the knob's edge, ${mode}`, () => {
      const edge = String(knob.borderColor);
      const { fill } = theme.cssVars[mode];
      expect(ratio(edge, String(knob.backgroundColor)) >= 3).toBe(true);
      expect(ratio(edge, fill) >= 3).toBe(true);
    });
  }
});
