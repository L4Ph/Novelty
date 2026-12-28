import { Text, View, type JSX } from "nsh";
import { genreName, metaText, type Novel } from "../data";
import { openWork, titleKey, type Place } from "../store";
import { Badge } from "../ui/Badge";
import { Icon } from "../ui/Icon";
import { RowButton } from "../ui/RowButton";
import { color, divider, flex1, row, rowTop, space, type } from "../ui/theme";

function statusLabel(novel: Novel): string {
  if (novel.novelType === 2) return "短編";
  if (novel.end === 1) return "連載中";
  return "完結";
}

/** One novel row: title, status, writer/genre/points and an optional trailing action.
 * Reads `props.novel` only inside JSX bindings so recycled List cells follow their item. */
export function NovelTile(props: {
  novel: Novel;
  place: Place;
  rank?: number;
  inLibrary?: boolean;
  action?: JSX.Element;
}) {
  return (
    <View style={[{ ...row, backgroundColor: color.bg() }, divider()]}>
      <RowButton
        onPress={() => openWork(props.novel, props.place)}
        accessibilityLabel={`${props.novel.title ?? "タイトルなし"}。${props.novel.writer ?? ""}・${genreName(props.novel.source, props.novel.genreId)}${metaText(props.novel) ? `・${metaText(props.novel)}` : ""}`}
        style={{
          ...flex1,
          ...rowTop,
          gap: space.md,
          paddingHorizontal: space.lg,
          paddingVertical: space.md,
          minHeight: 64,
        }}
      >
        <>
          {props.rank !== undefined ? (
            <Text
              style={{
                width: 28,
                ...type.callout,
                fontWeight: 700,
                color: color.mutedFg(),
                textAlign: "center",
              }}
            >
              {props.rank}
            </Text>
          ) : null}
          <View style={{ ...flex1, gap: space.xs }}>
            <View style={{ ...rowTop, gap: space.sm }}>
              <Text
                testID={titleKey(props.novel, props.place)}
                sharedBounds={titleKey(props.novel, props.place)}
                style={{
                  ...flex1,
                  ...type.bodyStrong,
                  color: color.fg(),
                  numberOfLines: 2,
                }}
              >
                {props.novel.title ?? "タイトルなし"}
              </Text>
              {props.inLibrary === true ? (
                <View accessibilityLabel="ライブラリに追加済み" style={{ marginTop: 3 }}>
                  <Icon name="heart" size="sm" tone="primary" />
                </View>
              ) : null}
              <Badge label={statusLabel(props.novel)} />
            </View>
            <Text style={{ ...type.caption, color: color.mutedFg(), numberOfLines: 1 }}>
              {`${props.novel.writer ?? ""}・${genreName(props.novel.source, props.novel.genreId)}${metaText(props.novel) ? `・${metaText(props.novel)}` : ""}`}
            </Text>
          </View>
        </>
      </RowButton>
      {props.action}
    </View>
  );
}
