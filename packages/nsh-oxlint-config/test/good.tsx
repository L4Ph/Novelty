import { Text, View } from "nsh";

export function Good() {
  return (
    <View
      accessibilityLabel="Open"
      onPress={() => undefined}
      style={{ marginTop: -1, top: 0, flex: 2 }}
    >
      <Text>Open</Text>
    </View>
  );
}
