import { Canvas, signal, View } from "nsh";
import { Typesetter } from "novelty-native";
import NotoSansJP from "../assets/fonts/NotoSansJP.ttf";

type Glyph = { ch: string; kind: "base" | "ruby"; x: number; y: number; size: number };
type PageLayout = { width: number; height: number; pages: Glyph[][] };

const SAMPLE = "吾輩は猫である。名前はまだ無い。\n｜吾輩《わがはい》は＃猫《ねこ》である。";

export function Reader() {
  const page = signal(0);
  return (
    <View style={{ flex: 1, backgroundColor: "#ffffff" }}>
      <Canvas
        style={{ flex: 1 }}
        draw={(cx, { width, height }) => {
          const columns = Math.max(1, Math.floor(width / (32 * 1.8)));
          const result: PageLayout = JSON.parse(
            Typesetter.layout(SAMPLE, 32, height, columns),
          );
          const glyphs = result.pages[page()] ?? [];
          cx.fillStyle = "#1f2328";
          cx.textAlign = "center";
          cx.textBaseline = "top";
          for (const g of glyphs) {
            cx.font = `${g.size}px ${NotoSansJP}`;
            cx.fillText(g.ch, g.x, g.y);
          }
        }}
      />
    </View>
  );
}
