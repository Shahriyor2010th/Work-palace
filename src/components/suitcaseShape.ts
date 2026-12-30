type Point = [number, number, number];

const HALF: Point = [1, 0.66, 0.31];
const CLASP: Point = [0.15, 0.13, 0.05];
const ROUND = 0.13;
const SEAM = 0.14; // height of the line where the lid opens
const STRAP = 0.56; // distance of the two straps from the middle

/** Spreads points over a suitcase about two units wide: a place and a direction outwards for each. */
export function suitcaseShape(count: number) {
  const places = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  let made = 0;
  const put = (place: Point, normal: Point) => {
    if (made >= count) return;
    places.set(place, made * 3);
    normals.set(normal, made * 3);
    made++;
  };

  // A box with round edges: pick a spot on the plain box, then pull it onto the rounded one.
  // It runs far over 60,000 times, so it fills the same two lists again instead of making new ones.
  const place: Point = [0, 0, 0], normal: Point = [0, 0, 0];
  const box = (half: Point, round: number) => {
    const [w, h, d] = half;
    const pick = Math.random() * (h * d + w * d + w * h);
    const side = pick < h * d ? 0 : pick < h * d + w * d ? 1 : 2;
    let long = 0;
    for (let i = 0; i < 3; i++) {
      const spot = (i === side ? (Math.random() < 0.5 ? -1 : 1) : Math.random() * 2 - 1) * half[i];
      place[i] = Math.min(Math.max(spot, round - half[i]), half[i] - round);
      normal[i] = spot - place[i];
      long += normal[i] * normal[i];
    }
    long = Math.sqrt(long) || 1;
    for (let i = 0; i < 3; i++) {
      normal[i] /= long;
      place[i] += normal[i] * round;
    }
  };

  // Straps, with a sharp edge so they stand out from the body
  while (made < count * 0.17) {
    box(HALF, ROUND);
    if (Math.abs(normal[0]) > 0.5) continue;
    const across = Math.random() < 0.3 ? (Math.random() < 0.5 ? -1 : 1) : Math.random() * 2 - 1;
    put([(Math.random() < 0.5 ? -1 : 1) * STRAP + across * 0.075, place[1] + normal[1] * 0.035, place[2] + normal[2] * 0.035], normal);
  }
  // The clasp on the front
  while (made < count * 0.22) {
    box(CLASP, 0.03);
    if (normal[2] < -0.3) continue; // hidden against the body
    put([place[0], place[1] + SEAM - 0.03, place[2] + HALF[2] + 0.02], normal);
  }
  // The handle: a tube bent into an arch
  while (made < count * 0.31) {
    const [wide, tall, bend, thick] = [0.33, 0.27, 0.13, 0.05];
    const straight = tall - bend, arc = (Math.PI / 2) * bend, top = 2 * (wide - bend);
    let at = Math.random() * (2 * straight + 2 * arc + top);
    const mirror = at > straight + arc + top / 2 ? -1 : 1;
    if (mirror < 0) at = 2 * straight + 2 * arc + top - at;
    let x = -wide, y = at, nx = -1, ny = 0;
    if (at > straight + arc) {
      x = -wide + bend + at - straight - arc; y = tall; nx = 0; ny = 1;
    } else if (at > straight) {
      const turn = (at - straight) / bend;
      nx = -Math.cos(turn); ny = Math.sin(turn);
      x = -wide + bend + nx * bend; y = straight + ny * bend;
    }
    const round = Math.random() * Math.PI * 2;
    const normal: Point = [mirror * nx * Math.cos(round), ny * Math.cos(round), Math.sin(round)];
    put([mirror * x + normal[0] * thick, HALF[1] + y + normal[1] * thick, normal[2] * thick], normal);
  }
  // The body, with thin gaps along the seam and beside the straps
  while (made < count) {
    box(HALF, ROUND);
    const besideStrap = Math.abs(Math.abs(place[0]) - STRAP) < 0.1;
    if (Math.abs(place[1] - SEAM) < 0.014 || (besideStrap && Math.abs(normal[0]) < 0.5)) continue;
    put(place, normal);
  }
  return { places, normals };
}
