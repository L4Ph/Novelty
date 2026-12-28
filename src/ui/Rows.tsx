import { View, type JSX, type ViewStyle } from "nsh";
import { ArrowSquareOut, CaretRight, WarningCircle } from "nsh-icon-phosphor";
import { Button } from "./Button";
import { RowButton } from "./RowButton";
import { Icon } from "nsh-icon";
import { Txt } from "./Txt";
import { divider, flex1, row, space, iconSize, tint } from "./theme";

const styles = {
  line: (): ViewStyle => ({
    ...row,
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.page,
    paddingVertical: space.sm,
  }),
  heading: {
    paddingHorizontal: space.page,
    paddingTop: space.xl,
    paddingBottom: space.sm,
  } as ViewStyle,
};

/** What a row of settings says, whatever stands at its right. */
export function RowText(props: { title: string; subtitle?: string }) {
  return (
    <View style={flex1}>
      <Txt>{props.title}</Txt>
      {props.subtitle ? (
        <Txt kind="small" tone="muted">
          {props.subtitle}
        </Txt>
      ) : null}
    </View>
  );
}

/** A row that opens something. */
export function ListItem(props: {
  title: string;
  subtitle?: string;
  icon?: string;
  onPress: () => void;
  /** Leaves the app. */
  external?: boolean;
}) {
  return (
    <View style={divider()}>
      <RowButton onPress={props.onPress} link={props.external} style={styles.line()}>
        <>
          {props.icon ? <Icon icon={props.icon} size={iconSize.md} style={tint("muted")} /> : null}
          <RowText title={props.title} subtitle={props.subtitle} />
          <Icon
            icon={props.external === true ? ArrowSquareOut : CaretRight}
            size={iconSize.sm}
            style={tint("muted")}
          />
        </>
      </RowButton>
    </View>
  );
}

/** A row that only tells. */
export function Stat(props: { label: string; value: string }) {
  return (
    <View style={[styles.line(), divider()]}>
      <RowText title={props.label} />
      <Txt tone="muted">{props.value}</Txt>
    </View>
  );
}

export function SectionHeader(props: { title: string }) {
  return (
    <View style={styles.heading}>
      <Txt kind="small" tone="muted" weight={600} role="header" accessibilityLevel={2}>
        {props.title}
      </Txt>
    </View>
  );
}

/** Rows that belong together, under their title. */
export function ListGroup(props: { title: string; children?: JSX.Element }) {
  return (
    <View>
      <SectionHeader title={props.title} />
      {props.children}
    </View>
  );
}

/** Something the page has to tell first, and what can be done about it. */
export function Notice(props: { text: string; retry?: () => void }) {
  return (
    <View style={[styles.line(), divider()]}>
      <Icon icon={WarningCircle} size={iconSize.md} style={tint("muted")} />
      <Txt kind="small" role="alert" style={flex1}>
        {props.text}
      </Txt>
      {props.retry ? <Button label="再試行" variant="text" onPress={props.retry} /> : null}
    </View>
  );
}
