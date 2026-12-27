import { Text, View } from "nsh";

export function Good() {
  return (
    <View accessibilityLabel="Open" onPress={() => undefined}>
      <Text>Open</Text>
    </View>
  );
}
