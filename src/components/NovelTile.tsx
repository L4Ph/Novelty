import type { JSX } from "nsh";
import { Entry, type EntryChoice, EntryTitle, Txt, View } from "novelty-ui";
import type { Novel } from "../data";
import { openWork, titleKey, type Place } from "../store";

/**
 * One work in a list: its title and who wrote it. What else there is to know of it is on its page.
 * Reads `props.novel` only inside JSX bindings so recycled cells follow their item.
 */
export function NovelTile(props: {
  novel: Novel;
  place: Place;
  /** False where the same work may stand in another list of the page: a name is there once. */
  named?: boolean;
  /** In place of the writer; nothing when it is empty. */
  about?: string;
  /** What is to be known of it at a glance. */
  note?: string;
  /** Opens the work's page when unset. */
  onPress?: () => void;
  menu?: readonly EntryChoice[];
  children?: JSX.Element;
}) {
  const title = () => props.novel.title ?? "タイトルなし";
  const about = () => props.about ?? props.novel.writer ?? "";
  const name = () => (props.named === false ? undefined : titleKey(props.novel, props.place));
  return (
    <Entry
      title={title()}
      label={[title(), about(), props.note].filter((part) => part).join("。")}
      note={props.note}
      menu={props.menu}
      onPress={() => (props.onPress ?? (() => openWork(props.novel, props.place)))()}
    >
      <View testID={name()} sharedBounds={name()}>
        <EntryTitle lines={3}>{title()}</EntryTitle>
      </View>
      <If when={about() !== ""}>
        <Txt kind="small" tone="muted" lines={1}>
          {about()}
        </Txt>
      </If>
      {props.children}
    </Entry>
  );
}
