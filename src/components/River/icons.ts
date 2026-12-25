/**
 * The icons the river forms. Each is drawn on a small canvas, then sampled into
 * one point per card. A card takes the color of the spot it lands on.
 */
export const ICONS = ["pen", "code", "megaphone", "profile", "target", "hired", "briefcase"] as const;
export type IconName = (typeof ICONS)[number];

type Pen = CanvasRenderingContext2D;

// Color slots, in the order the shader's uPalette lists them.
const CURRENT = 0;
const DEEP = 1;
const WHITE = 2;
const CORAL = 3;

const SIZE = 300;
const ink = (slot: number) => `rgb(${slot * 60} 0 0)`;

const fill = (c: Pen, slot: number, path: string) => {
  c.fillStyle = ink(slot);
  c.fill(new Path2D(path));
};
const stroke = (c: Pen, slot: number, width: number, path: string) => {
  c.strokeStyle = ink(slot);
  c.lineWidth = width;
  c.stroke(new Path2D(path));
};
const block = (c: Pen, slot: number, x: number, y: number, w: number, h: number, r: number) => {
  c.fillStyle = ink(slot);
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
};
const dot = (c: Pen, slot: number, x: number, y: number, r: number) => {
  c.fillStyle = ink(slot);
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
};
const cut = (c: Pen, draw: () => void) => {
  c.globalCompositeOperation = "destination-out";
  draw();
  c.globalCompositeOperation = "source-over";
};

// Drawn on a 100 x 100 grid.
const drawings: Record<IconName, (c: Pen) => void> = {
  // Senior Product Designer: a pen tool finishing a curve
  pen(c) {
    stroke(c, DEEP, 5, "M8 62 C8 88 30 94 52 92");
    block(c, CORAL, 1, 50, 14, 14, 2);
    c.save();
    c.translate(52, 92);
    c.rotate(Math.PI / 4.6);
    c.translate(-50, -96);
    fill(c, CURRENT, "M50 96 L26 52 L35 22 L50 22 Z");
    fill(c, DEEP, "M50 96 L74 52 L65 22 L50 22 Z");
    block(c, CORAL, 31, 2, 38, 15, 3);
    cut(c, () => {
      stroke(c, DEEP, 8, "M50 100 L50 54");
      dot(c, DEEP, 50, 50, 10);
    });
    c.restore();
  },
  // Staff Frontend Engineer: code in a browser window
  code(c) {
    block(c, DEEP, 3, 12, 94, 76, 10);
    fill(c, CURRENT, "M13 12 H87 A10 10 0 0 1 97 22 V30 H3 V22 A10 10 0 0 1 13 12 Z");
    [14, 25, 36].forEach((x) => dot(c, WHITE, x, 21, 3.6));
    stroke(c, WHITE, 7, "M33 44 L18 59 L33 74");
    stroke(c, WHITE, 7, "M67 44 L82 59 L67 74");
    stroke(c, CORAL, 7, "M56 40 L44 78");
  },
  // Product Marketing Lead: a megaphone
  megaphone(c) {
    fill(c, CORAL, "M25 60 L41 62 L48 88 Q49 92 45 92 H36 Q33 92 32 89 Z");
    block(c, DEEP, 3, 36, 18, 28, 7);
    fill(c, CURRENT, "M24 36 L62 14 V86 L24 64 Z");
    block(c, DEEP, 64, 8, 10, 84, 5);
    stroke(c, CORAL, 6, "M82 38 A17 17 0 0 1 82 62");
    stroke(c, CORAL, 6, "M88 22 A32 32 0 0 1 88 78");
  },
  // Create your profile: an ID card
  profile(c) {
    block(c, DEEP, 14, 6, 72, 90, 10);
    block(c, WHITE, 21, 20, 58, 69, 5);
    block(c, WHITE, 40, 10, 20, 5, 2.5);
    dot(c, CORAL, 50, 38, 11);
    fill(c, CURRENT, "M29 68 A21 16 0 0 1 71 68 Z");
    block(c, DEEP, 30, 74, 40, 6, 3);
  },
  // Match with precision: an arrow in a target
  target(c) {
    dot(c, DEEP, 46, 54, 44);
    dot(c, WHITE, 46, 54, 34);
    dot(c, CURRENT, 46, 54, 24);
    dot(c, WHITE, 46, 54, 13);
    cut(c, () => stroke(c, DEEP, 13, "M46 54 L86 14"));
    stroke(c, CORAL, 6, "M46 54 L84 16");
    fill(c, CORAL, "M74 26 V12 L86 0 V14 H100 L88 26 Z");
  },
  // Interview and get hired: a conversation that ends in yes
  hired(c) {
    fill(c, CORAL, "M60 6 H88 Q98 6 98 16 V36 Q98 46 90 46 V56 L78 46 H60 Q50 46 50 36 V16 Q50 6 60 6 Z");
    cut(c, () => block(c, DEEP, -2, 20, 80, 66, 16));
    fill(c, DEEP, "M14 25 H62 Q73 25 73 36 V68 Q73 79 62 79 H34 L18 95 V79 H14 Q3 79 3 68 V36 Q3 25 14 25 Z");
    stroke(c, WHITE, 8, "M22 53 L34 65 L56 40");
  },
  // Employers: an office suitcase
  briefcase(c) {
    stroke(c, DEEP, 8, "M33 32 V20 Q33 12 41 12 H59 Q67 12 67 20 V32");
    block(c, CURRENT, 3, 29, 94, 62, 9);
    fill(c, DEEP, "M12 29 H88 Q97 29 97 38 V50 Q74 60 50 60 Q26 60 3 50 V38 Q3 29 12 29 Z");
    block(c, WHITE, 16, 29, 8, 62, 0);
    block(c, WHITE, 76, 29, 8, 62, 0);
    block(c, CORAL, 41, 50, 18, 18, 4);
  },
};

/** Four numbers per card: x, y (-0.5 to 0.5), depth, color slot. */
export function sampleIcon(name: IconName, cards: number, out: Float32Array, start: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.scale(SIZE / 100, SIZE / 100);
  c.lineCap = c.lineJoin = "round";
  drawings[name](c);

  const { data } = c.getImageData(0, 0, SIZE, SIZE);
  const inked: number[] = [];
  for (let i = 0; i < SIZE * SIZE; i++) if (data[i * 4 + 3] > 200) inked.push(i);
  for (let n = 0; n < cards; n++) {
    const pixel = inked[Math.floor(Math.random() * inked.length)];
    const at = start + n * 4;
    out[at] = ((pixel % SIZE) + Math.random()) / SIZE - 0.5;
    out[at + 1] = 0.5 - (Math.floor(pixel / SIZE) + Math.random()) / SIZE;
    out[at + 2] = Math.random() - 0.5;
    out[at + 3] = Math.round(data[pixel * 4] / 60);
  }
}
