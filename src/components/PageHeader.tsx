import type { JSX } from "nsh";
import { TitleBar } from "novelty-ui";
import { nav } from "../store";

/** The header of desktops and the web, and of the reader (mobile uses the system header elsewhere). */
export function PageHeader(props: { title: string; headerRight?: JSX.Element }) {
  return (
    <TitleBar title={props.title} onBack={nav.routes().length > 1 ? () => nav.pop() : undefined}>
      {props.headerRight}
    </TitleBar>
  );
}
