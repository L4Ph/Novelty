import { Text, View, type JSX, type StyleProp, type ViewStyle } from "nsh";
import { color, radius, space, type } from "./theme";

/** Flat surface: background, hairline border and the theme radius. No shadow. */
export function Surface(props: {
  children?: JSX.Element;
  style?: StyleProp<ViewStyle>;
  tone?:
    | "card"
    | "muted"
    | "primary-subtle"
    | "destructive-subtle"
    | "success-subtle"
    | "warning-subtle";
}) {
  const bg = () => {
    switch (props.tone) {
      case "muted":
        return color.muted();
      case "primary-subtle":
        return color.primarySubtle();
      case "destructive-subtle":
        return color.destructiveSubtle();
      case "success-subtle":
        return color.successSubtle();
      case "warning-subtle":
        return color.warningSubtle();
      default:
        return color.card();
    }
  };
  return (
    <View
      style={[
        {
          backgroundColor: bg(),
          borderRadius: radius.md(),
          borderWidth: 1,
          borderColor: color.border(),
          padding: space.lg,
        },
        props.style,
      ]}
    >
      {props.children}
    </View>
  );
}

/** Hairline separator. */
export function Separator(props: { style?: StyleProp<ViewStyle>; inset?: number }) {
  return (
    <View
      style={[
        {
          height: 1,
          backgroundColor: color.border(),
          marginLeft: props.inset ?? 0,
        },
        props.style,
      ]}
    />
  );
}

/** Section heading (role=header level 2). */
export function SectionHeader(props: {
  title: string;
  level?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        { paddingHorizontal: space.lg, paddingTop: space.xl, paddingBottom: space.sm },
        props.style,
      ]}
    >
      <Text
        role="header"
        accessibilityLevel={props.level ?? 2}
        style={{ ...type.footnote, fontWeight: 600, color: color.mutedFg() }}
      >
        {props.title}
      </Text>
    </View>
  );
}

/** Page-level block of settings rows: flat list on the background. */
export function ListGroup(props: { children?: JSX.Element; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "column" }, props.style]}>{props.children}</View>;
}
