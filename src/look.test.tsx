import { expect, test } from "nsh/test";
import {
  Button,
  card,
  type Layout,
  type Look,
  ReadButton,
  screen,
  space,
  Txt,
  View,
} from "novelty-ui";

const none = () => undefined;
const kept = { gap: space.md, padding: space.md };
const ground = { flex: 1, backgroundColor: "red" };

/** What `nsh check` has to refuse: it fails when one of these is no mistake any more. */
export const refused = () => [
  // @ts-expect-error a screen gives no room at an edge
  <View style={{ padding: space.md }} />,
  // @ts-expect-error nor by way of a variable, which TypeScript lets have more than is asked for
  <View style={kept} />,
  // @ts-expect-error it has no ground of its own
  <View style={ground} />,
  // @ts-expect-error nor among others
  <View style={[{ flex: 1 }, ground]} />,
  // @ts-expect-error a look is not to be changed
  <View style={{ ...card(), padding: space.md }} />,
  // @ts-expect-error a component keeps the room around it
  <ReadButton label="読む" onPress={none} style={{ marginTop: space.md }} />,
  // @ts-expect-error nor by way of a variable
  <Button label="読む" onPress={none} style={kept} />,
  // @ts-expect-error a button does something
  <Button label="読む" />,
  // @ts-expect-error how strong text is follows from what it is
  <Txt weight="medium">題</Txt>,
];

test("a screen places things, and the design system alone says how they look", () => {
  const layout: Layout = { flex: 1, gap: space.md };
  const look: Look = screen();
  expect(<View style={[look, layout]} />).toBeDefined();
});
