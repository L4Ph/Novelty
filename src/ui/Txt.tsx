import { Text, type JSX, type TextProps, type TextStyle } from "nsh";
import { color, type } from "./theme";

const TONES = {
  default: color.fg,
  muted: color.mutedFg,
  inverse: color.bg,
  destructive: color.destructive,
};

/** All text on the screens: a step of the scale in one of the tones. */
export function Txt(
  props: Pick<
    TextProps,
    | "testID"
    | "sharedBounds"
    | "role"
    | "accessibilityLevel"
    | "accessibilityLiveRegion"
    | "accessibilityElementsHidden"
    | "maxFontSizeMultiplier"
  > & {
    kind?: keyof typeof type;
    tone?: keyof typeof TONES;
    weight?: 400 | 500 | 600;
    /** The most lines it takes. */
    lines?: number;
    /** Where it stands; how it looks is `kind` and `tone`. */
    style?: Omit<TextStyle, "color" | "fontSize" | "lineHeight" | "fontWeight" | "fontFamily">;
    children?: JSX.Element;
  },
) {
  return (
    <Text
      testID={props.testID}
      sharedBounds={props.sharedBounds}
      role={props.role}
      accessibilityLevel={props.accessibilityLevel}
      accessibilityLiveRegion={props.accessibilityLiveRegion}
      accessibilityElementsHidden={props.accessibilityElementsHidden}
      maxFontSizeMultiplier={props.maxFontSizeMultiplier}
      style={[
        type[props.kind ?? "body"],
        { color: TONES[props.tone ?? "default"](), numberOfLines: props.lines },
        props.weight === undefined ? null : { fontWeight: props.weight },
        props.style,
      ]}
    >
      {props.children}
    </Text>
  );
}
