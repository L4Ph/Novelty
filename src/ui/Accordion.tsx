import { View, type JSX, type ViewStyle } from "nsh";
import {
  Accordion as BaseAccordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "nsh/base";
import { Icon } from "./Icon";
import { RowText } from "./Rows";
import { divider, focusRing, pressed, row, space } from "./theme";

const styles = {
  trigger: {
    ...row,
    gap: space.sm,
    minHeight: 56,
    paddingHorizontal: space.page,
    paddingVertical: space.md,
  } as ViewStyle,
  arrow: (open: boolean): ViewStyle => ({ rotate: open ? "180deg" : "0deg" }),
  panel: { paddingHorizontal: space.page, paddingBottom: space.lg } as ViewStyle,
};

/** Questions that open under a press, one or several at a time. */
export function Accordion(props: {
  items: { title: string; content: JSX.Element }[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  return (
    <BaseAccordion value={props.value} onChange={({ value }) => props.onChange(value)}>
      {props.items.map((item) => (
        <AccordionItem value={item.title} style={divider()}>
          <AccordionHeader level={3}>
            <AccordionTrigger
              style={styles.trigger}
              activeStyle={pressed()}
              focusVisibleStyle={focusRing()}
            >
              <>
                <RowText title={item.title} />
                <View style={styles.arrow(props.value.includes(item.title))}>
                  <Icon name="chevron-down" size="sm" tone="muted" />
                </View>
              </>
            </AccordionTrigger>
          </AccordionHeader>
          <AccordionPanel style={styles.panel}>{item.content}</AccordionPanel>
        </AccordionItem>
      ))}
    </BaseAccordion>
  );
}
