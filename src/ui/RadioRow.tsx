import type { ViewStyle } from "nsh";
import { Radio, RadioGroup } from "nsh/base";
import { Icon } from "./Icon";
import { RowText } from "./Rows";
import { focusRing, pressed, row, space, touchTarget } from "./theme";

const styles = {
  row: {
    ...row,
    gap: space.md,
    minHeight: touchTarget,
    paddingHorizontal: space.page,
    paddingVertical: space.sm,
  } as ViewStyle,
};

/** One of several, the chosen one checked at its right. */
export function RadioRows(props: {
  label: string;
  options: { value: string; title: string; description?: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <RadioGroup accessibilityLabel={props.label} axis="vertical">
      {props.options.map((option) => (
        <Radio
          checked={props.value === option.value}
          onChange={() => props.onChange(option.value)}
          accessibilityLabel={option.title}
          style={styles.row}
          activeStyle={pressed()}
          focusVisibleStyle={focusRing()}
        >
          <>
            <RowText title={option.title} subtitle={option.description} />
            {props.value === option.value ? <Icon name="check" /> : null}
          </>
        </Radio>
      ))}
    </RadioGroup>
  );
}
