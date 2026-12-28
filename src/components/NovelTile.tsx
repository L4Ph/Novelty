import { Text, View, type JSX } from "nsh";
import { genreName, metaText, statusLabel, type Novel } from "../data";
import { openWork, titleKey, type Place } from "../store";
import { Icon } from "../ui/Icon";
import { RowButton } from "../ui/RowButton";
import { cardRow, color, flex1, row, space, type } from "../ui/theme";

const metaLine = (n: Novel, point?: number | null): string =>
  [n.writer, statusLabel(n), metaText(n, point ?? n.allPoint), genreName(n.source, n.genreId)]
    .filter((part) => part)
    .join("・");

/** One novel row of a list drawn as a card.
 * Reads `props.novel` only inside JSX bindings so recycled List cells follow their item. */
export function NovelTile(props: {
  novel: Novel;
  place: Place;
  first: boolean;
  last: boolean;
  rank?: number;
  /** What `rank` goes by, when it is not the work's points of all time. */
  point?: number | null;
  inLibrary?: boolean;
  /** In place of the writer, the status, the score and the genre. */
  note?: string;
  /** Opens the work's page when unset. */
  onPress?: () => void;
  action?: JSX.Element;
  children?: JSX.Element;
}) {
  const note = () => props.note ?? metaLine(props.novel, props.point);
  return (
    <View style={{ ...row, ...cardRow(props.first, props.last) }}>
      <RowButton
        onPress={() => (props.onPress ?? (() => openWork(props.novel, props.place)))()}
        accessibilityLabel={`${props.novel.title ?? "タイトルなし"}。${note()}`}
        style={{
          ...flex1,
          ...row,
          gap: space.md,
          paddingHorizontal: space.lg,
          paddingVertical: space.md,
          minHeight: 64,
        }}
      >
        <>
          {props.rank !== undefined ? (
            <Text style={{ ...type.bodyStrong, minWidth: space.xl, color: color.mutedFg() }}>
              {props.rank}
            </Text>
          ) : null}
          <View style={{ ...flex1, gap: space.xs }}>
            <Text
              testID={titleKey(props.novel, props.place)}
              sharedBounds={titleKey(props.novel, props.place)}
              style={{ ...type.bodyStrong, color: color.fg(), numberOfLines: 2 }}
            >
              {props.novel.title ?? "タイトルなし"}
            </Text>
            <Text style={{ ...type.footnote, color: color.mutedFg(), numberOfLines: 1 }}>
              {note()}
            </Text>
            {props.children}
          </View>
          {props.inLibrary === true ? (
            <View accessibilityLabel="ライブラリに追加済み">
              <Icon name="heart" size="sm" tone="primary" />
            </View>
          ) : null}
        </>
      </RowButton>
      {props.action}
    </View>
  );
}
