import { View, type JSX, type ViewStyle } from "nsh";
import { divider, flex1, Icon, row, RowButton, space, Txt } from "novelty-ui";
import { genreName, statusLabel, type Novel } from "../data";
import { openWork, titleKey, type Place } from "../store";

const styles = {
  tile: (): ViewStyle => ({ ...row, ...divider() }),
  content: {
    ...row,
    alignItems: "flex-start",
    gap: space.md,
    paddingHorizontal: space.page,
    paddingVertical: space.lg,
  } satisfies ViewStyle,
  names: { ...flex1, gap: space.xs } satisfies ViewStyle,
  note: { ...row, gap: space.xs } satisfies ViewStyle,
  count: { minWidth: 60, alignItems: "flex-end" } satisfies ViewStyle,
  number: { ...row, alignItems: "baseline", gap: 2 } satisfies ViewStyle,
  rank: { minWidth: 28 } satisfies ViewStyle,
};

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
  /** False where the same work may stand in another list of the page: a name is there once. */
  named?: boolean;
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
  const name = () => (props.named === false ? undefined : titleKey(props.novel, props.place));
  const count = () => props.count ?? lengthOf(props.novel);
  return (
    <View style={styles.tile()}>
      <RowButton
        onPress={() => (props.onPress ?? (() => openWork(props.novel, props.place)))()}
        label={`${props.novel.title ?? "タイトルなし"}。${note()}。${spoken(count()).join("")}`}
        style={flex1}
      >
        <View style={styles.content}>
          {props.rank !== undefined ? (
            <Txt kind="title" digits style={styles.rank}>
              {`${props.rank}`}
            </Txt>
          ) : null}
          <View style={styles.names}>
            <View testID={name()} sharedBounds={name()}>
              <Txt
                weight="medium"
                // Works are chosen by their titles, which run long; those of the library are known.
                lines={props.place === "library" ? 2 : 3}
              >
                {props.novel.title ?? "タイトルなし"}
              </Txt>
            </View>
            <View style={styles.note}>
              {props.inLibrary === true ? (
                <Icon name="heartFill" size="sm" label="ライブラリに追加済み" />
              ) : null}
              <Txt kind="small" tone="muted" lines={1} style={flex1}>
                {note()}
              </Txt>
            </View>
            {props.children}
          </View>
          <View style={styles.count}>
            <View style={styles.number}>
              {count().before ? (
                <Txt kind="small" tone="muted">
                  {count().before ?? ""}
                </Txt>
              ) : null}
              {count().value !== undefined ? (
                <Txt kind="title" digits>
                  {`${count().value}`}
                </Txt>
              ) : null}
              {count().after ? (
                <Txt kind="small" tone="muted">
                  {count().after ?? ""}
                </Txt>
              ) : null}
            </View>
            {count().below ? (
              <Txt kind="small" tone="muted">
                {count().below ?? ""}
              </Txt>
            ) : null}
          </View>
        </View>
      </RowButton>
      {props.action}
    </View>
  );
}
