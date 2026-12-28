import type { CanvasRenderingContext2D } from "nsh";
import GenEiKoburi from "../../assets/fonts/GenEiKoburiMin6-R.ttf";

interface TextOp {
  t: string;
  text: string;
  x: number;
  y: number;
  size: number;
  rotate?: boolean;
  scale?: number;
  boxWidth?: number;
}

/** What `Typesetter.layout` answers. */
export interface LayoutResult {
  width: number;
  height: number;
  contentWidth: number;
  contentHeight: number;
  pages: TextOp[][];
}

/** Writes a page of set text in `ink`, its corner at (`ox`, `oy`). */
export const drawOps = (
  cx: CanvasRenderingContext2D,
  ops: TextOp[],
  ink: string,
  ox: number,
  oy: number,
) => {
  cx.fillStyle = ink;
  cx.textAlign = "left";
  cx.textBaseline = "top";
  for (const op of ops) {
    cx.font = `${op.size}px ${GenEiKoburi}`;
    if (op.rotate) {
      const scale = op.scale ?? 1;
      const box = op.boxWidth ?? op.size * scale;
      cx.save();
      cx.translate(ox + op.x + box, oy + op.y);
      cx.rotate(Math.PI / 2);
      cx.scale(scale, scale);
      cx.fillText(op.text, 0, 0);
      cx.restore();
    } else {
      cx.fillText(op.text, ox + op.x, oy + op.y);
    }
  }
};
