import { Text, View, type JSX } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { genreName, metaText, type Novel } from "../data";
import { Badge } from "../ui/Badge";
import { Icon } from "../ui/Icon";
import { color, divider, flex1, focusRing, row, rowPress, rowTop } from "../ui/theme";

function statusLabel(novel: Novel): string {
  if (novel.novelType === 2) return "短編";
  if (novel.end === 1) return "連載";
  return "完結";
}

/** One novel row: title, status, writer/genre/points and an optional trailing action. */
export function NovelTile(props: {
  novel: Novel;
  rank?: number;
  inLibrary?: boolean;
  onPress: () => void;
  action?: JSX.Element;
}) {
  const n = props.novel;
  const point = metaText(n);
  const meta = `${n.writer ?? ""}・${genreName(n.source, n.genreId)}${point ? `・${point}` : ""}`;
  return (
    <View style={[{ ...row, backgroundColor: color.bg() }, divider()]}>
      <BaseButton
        onPress={props.onPress}
        style={{
          ...flex1,
          ...rowTop,
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 12,
        }}
        activeStyle={rowPress()}
        hoverStyle={rowPress()}
        focusVisibleStyle={focusRing()}
      >
        <>
          {props.rank !== undefined ? (
            <Text style={{ width: 28, fontSize: 16, fontWeight: 700, color: color.primary() }}>
              {props.rank}
            </Text>
          ) : null}
          <View style={{ ...flex1, gap: 4 }}>
            <View style={{ ...rowTop, gap: 8 }}>
              <Text
                style={{
                  ...flex1,
                  fontSize: 16,
                  fontWeight: 600,
                  color: color.fg(),
                  numberOfLines: 2,
                }}
              >
                {n.title ?? "タイトルなし"}
              </Text>
              {props.inLibrary === true ? (
                <View style={{ marginTop: 4 }}>
                  <Icon name="heart" size="sm" color={color.primary()} />
                </View>
              ) : null}
              <Badge label={statusLabel(n)} />
            </View>
            <Text style={{ fontSize: 12, color: color.mutedFg(), numberOfLines: 1 }}>
              {meta}
            </Text>
          </View>
        </>
      </BaseButton>
      {props.action ?? null}
    </View>
  );
}
