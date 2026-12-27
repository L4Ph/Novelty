import { View, type JSX } from "nsh";
import { Collapsible } from "nsh/base";

/** Expandable region used by filter panels; content is kept while open. */
export function Disclosure(props: {
  open: boolean;
  content: JSX.Element;
  children?: JSX.Element;
}) {
  return (
    <Collapsible open={props.open} reveal content={props.content}>
      {props.children ?? <View />}
    </Collapsible>
  );
}
