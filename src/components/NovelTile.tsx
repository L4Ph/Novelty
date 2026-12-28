import { Text, View, type JSX } from "nsh";
import { genreName, statusLabel, type Novel } from "../data";
import { openWork, titleKey, type Place } from "../store";
import { Icon } from "../ui/Icon";
import { RowButton } from "../ui/RowButton";
import { color, divider, figure, flex1, row, space, type } from "../ui/theme";

/** What stands at the right of a row: `未読` **250**, or **662** `話` over `連載中`. */
export interface Count {
  before?: string;
  value?: number;
  after?: string;
  below?: string;
}

/** How long a work is, for choosing one. */
export const lengthOf = (n: Novel): Count =>
  n.novelType === 2
    ? { after: "短編" }
    : { value: n.generalAllNo ?? 0, after: "話", below: statusLabel(n) };

const spoken = (c: Count) => [c.before, c.value, c.after, c.below].filter((p) => p !== undefined);

/** One work in a list: a line of paper, no frame.
 * Reads `props.novel` only inside JSX bindings so recycled List cells follow their item. */
export function NovelTile(props: {
  novel: Novel;
  place: Place;
  rank?: number;
  inLibrary?: boolean;
  /** In place of the writer and the genre. */
  note?: string;
  /** `lengthOf` the work when unset. */
  count?: Count;
  /** Opens the work's page when unset. */
  onPress?: () => void;
  action?: JSX.Element;
  children?: JSX.Element;
}) {
  const note = () =>
    props.note ??
    [props.novel.writer, genreName(props.novel.source, props.novel.genreId)]
      .filter((part) => part && part !== "不明")
      .join("　");
  const count = () => props.count ?? lengthOf(props.novel);
  return (
    <View style={{ ...row, ...divider() }}>
      <RowButton
        onPress={() => (props.onPress ?? (() => openWork(props.novel, props.place)))()}
        accessibilityLabel={`${props.novel.title ?? "タイトルなし"}。${note()}。${spoken(count()).join("")}`}
        style={{
          ...flex1,
          ...row,
          alignItems: "flex-start",
          gap: space.md,
          paddingHorizontal: space.page,
          paddingVertical: space.lg,
        }}
      >
        <>
          {props.rank !== undefined ? (
            <Text style={{ ...figure, minWidth: 28, color: color.fg() }}>{props.rank}</Text>
          ) : null}
          <View style={{ ...flex1, gap: space.xs }}>
            <Text
              testID={titleKey(props.novel, props.place)}
              sharedBounds={titleKey(props.novel, props.place)}
              // Works are chosen by their titles, which run long; those of the library are known.
              style={{
                ...type.name,
                color: color.fg(),
                numberOfLines: props.place === "library" ? 2 : 3,
              }}
            >
              {props.novel.title ?? "タイトルなし"}
            </Text>
            <View style={{ ...row, gap: space.xs }}>
              {props.inLibrary === true ? (
                <View accessibilityLabel="ライブラリに追加済み">
                  <Icon name="heart" size="xs" tone="primary" />
                </View>
              ) : null}
              <Text style={{ ...flex1, ...type.caption, color: color.mutedFg(), numberOfLines: 1 }}>
                {note()}
              </Text>
            </View>
            {props.children}
          </View>
          <View style={{ minWidth: 60, alignItems: "flex-end" }}>
            <View style={{ ...row, alignItems: "baseline", gap: 2 }}>
              {count().before ? (
                <Text style={{ ...type.caption, color: color.mutedFg() }}>{count().before}</Text>
              ) : null}
              {count().value !== undefined ? (
                <Text style={{ ...figure, color: color.primary() }}>{count().value}</Text>
              ) : null}
              {count().after ? (
                <Text style={{ ...type.caption, lineHeight: 26, color: color.mutedFg() }}>
                  {count().after}
                </Text>
              ) : null}
            </View>
            {count().below ? (
              <Text style={{ ...type.caption, color: color.mutedFg() }}>{count().below}</Text>
            ) : null}
          </View>
        </>
      </RowButton>
      {props.action}
    </View>
  );
}
