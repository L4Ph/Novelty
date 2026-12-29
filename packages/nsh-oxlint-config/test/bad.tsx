import { Image, View, Text, effect, signal } from "nsh";
import { Button } from "nsh/base";

const x = signal(0);
effect(() => {
  x.set(1);
});

export function Bad() {
  return (
    <View
      style={{ backgroundColor: "#ff0000", paddingTop: 12 }}
      class="bg-blue-500 p-[13px]"
      onPress={() => undefined}
    >
      <Text>✓</Text>
      <Image src="icon.svg" />
      <Button label="ok" onPress={() => undefined} />
    </View>
  );
}
