import { Text, View, type JSX } from "nsh";
import {
  Accordion as BaseAccordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "nsh/base";
import { Icon } from "./Icon";
import {
  color,
  divider,
  flex1,
  focusRing,
  row,
  space,
  type,
} from "./theme";

/** A single FAQ-style accordion section. */
export function FaqSection(props: {
  value: string;
  title: string;
  children?: JSX.Element;
}) {
  return (
    <AccordionItem value={props.value} style={divider()}>
      <AccordionHeader level={2}>
        <AccordionTrigger
          class="group"
          style={{
            ...row,
            gap: space.sm,
            minHeight: 56,
            paddingHorizontal: space.lg,
            paddingVertical: space.md,
          }}
          hoverStyle={{ backgroundColor: color.rowHover() }}
          activeStyle={{ backgroundColor: color.rowPressed() }}
          focusVisibleStyle={focusRing()}
        >
          <>
            <Text style={{ ...type.body, ...flex1, color: color.fg() }}>{props.title}</Text>
            <View class="group-aria-expanded:rotate-180 transition-transform motion-reduce:transition-none">
              <Icon name="chevron-down" size="sm" tone="muted" />
            </View>
          </>
        </AccordionTrigger>
      </AccordionHeader>
      <AccordionPanel style={{ paddingHorizontal: space.lg, paddingBottom: space.md }}>
        {props.children}
      </AccordionPanel>
    </AccordionItem>
  );
}

/** The accordion root. */
export function FaqAccordion(props: {
  value: string[];
  onChange: (value: string[]) => void;
  children?: JSX.Element;
}) {
  return (
    <BaseAccordion
      value={props.value}
      onChange={({ value }) => props.onChange(value)}
      style={{ gap: 0 }}
    >
      {props.children}
    </BaseAccordion>
  );
}
