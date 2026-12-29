import { View, type ViewStyle } from "nsh";
import { Button, Disclosure, divider, row, SelectField, space, SwitchRow } from "novelty-ui";

const styles = {
  panel: (): ViewStyle => ({ ...divider(), paddingBottom: space.lg }),
  genre: { paddingHorizontal: space.page, paddingVertical: space.md } satisfies ViewStyle,
  actions: {
    ...row,
    justifyContent: "flex-end",
    gap: space.sm,
    paddingHorizontal: space.page,
  } satisfies ViewStyle,
};

/** What a tab's list is narrowed to. */
export function FilterPanel(props: {
  open: boolean;
  onClose: () => void;
  onlyOngoing: boolean;
  genreId: string;
  genres: { id: string; name: string }[];
  onChange: (onlyOngoing: boolean, genreId: string) => void;
}) {
  return (
    <Disclosure open={props.open}>
      <View style={styles.panel()}>
        <SwitchRow
          title="連載中のみ"
          checked={props.onlyOngoing}
          onChange={({ checked }) => props.onChange(checked, props.genreId)}
        />
        <View style={styles.genre}>
          <SelectField
            label="ジャンル"
            value={props.genreId}
            onChange={({ value }) => props.onChange(props.onlyOngoing, value)}
            items={[
              { value: "", title: "指定なし" },
              ...props.genres.map((g) => ({ value: g.id, title: g.name })),
            ]}
          />
        </View>
        <View style={styles.actions}>
          <Button label="リセット" variant="text" onPress={() => props.onChange(false, "")} />
          <Button label="閉じる" variant="outline" onPress={props.onClose} />
        </View>
      </View>
    </Disclosure>
  );
}
