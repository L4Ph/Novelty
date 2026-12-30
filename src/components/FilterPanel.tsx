import {
  Button,
  Disclosure,
  Inset,
  type Layout,
  ListGroup,
  row,
  SelectField,
  space,
  SwitchRow,
  View,
} from "novelty-ui";

const actions = { ...row, justifyContent: "flex-end", gap: space.sm } satisfies Layout;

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
      <View>
        <ListGroup>
          <SwitchRow
            title="連載中のみ"
            checked={props.onlyOngoing}
            onChange={({ checked }) => props.onChange(checked, props.genreId)}
          />
        </ListGroup>
        <Inset>
          <SelectField
            label="ジャンル"
            value={props.genreId}
            onChange={({ value }) => props.onChange(props.onlyOngoing, value)}
            items={[
              { value: "", title: "指定なし" },
              ...props.genres.map((g) => ({ value: g.id, title: g.name })),
            ]}
          />
          <View style={actions}>
            <Button label="リセット" variant="text" onPress={() => props.onChange(false, "")} />
            <Button label="閉じる" variant="secondary" onPress={props.onClose} />
          </View>
        </Inset>
      </View>
    </Disclosure>
  );
}
