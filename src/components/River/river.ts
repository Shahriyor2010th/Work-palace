import * as THREE from "three";
import { animate } from "animejs";
import { reportReady } from "../../loading/ready";
import { createCity } from "./city";
import type { Journey } from "./journey";
import { ICONS, sampleIcon, type IconName } from "./icons";

/** One thing the cards do. They flow into it as `section` scrolls into view. */
export interface Scene {
  shape: "river" | "bins" | "waves" | IconName;
  section: HTMLElement;
  /** For icons: the square the icon fills. */
  slot?: HTMLElement | null;
}

export interface RiverOptions {
  /** Element the canvas fills. */
  host: HTMLElement;
  /** Cards per field, in the same order as `bins`. */
  counts: number[];
  /** Total cards. Anything beyond the sum of `counts` belongs to no listed field. */
  total: number;
  /** Elements whose boxes the cards sort themselves into. */
  bins: HTMLElement[];
  /** In page order. */
  scenes: Scene[];
  /** The camera's trip through the page, or null to leave everything in its section. */
  journey: Journey | null;
  reducedMotion: boolean;
  /** Called when the city could not be built. */
  onFail: () => void;
  /** Called when the graphics card has dropped everything, for example when its memory is full. */
  onLost: () => void;
}

export interface River {
  setActive(field: number): void;
  setPaused(paused: boolean): void;
  /** Lights some of the tower's windows red for a field, or none for null. */
  highlight(field: number | null): void;
  dispose(): void;
}

const CAMERA_Z = 10;
const FOV = 40;
const POINTS = 8;
const BINS = 8;
const TEXTURE_WIDTH = 128;

const RIVER = 0;
const BIN = 1;
const WAVES = 2;
const ICON = 3;

// The river's course as [screen x, screen y, depth]. Screen units run -1 to 1,
// so the same course holds at every aspect ratio.
const WIDE_COURSE = [
  [-1.2, 0.9, -15], [-0.2, 0.98, -12], [0.75, 0.94, -9], [1.06, 0.42, -6],
  [0.86, -0.12, -3], [0.5, -0.5, -0.5], [0.82, -0.86, 2], [1.7, -1.25, 3.5],
];
const TALL_COURSE = [
  [-1.4, 0.86, -15], [0.1, 0.9, -12], [1.5, 0.7, -9], [1.5, 0.1, -6],
  [0.2, -0.12, -4], [-0.55, -0.4, -2], [0.2, -0.8, 0.5], [1.7, -1.15, 2],
];

const vertexShader = /* glsl */ `
  attribute vec4 aSeed;   // four random numbers
  attribute vec2 aAlong;  // position along the river, role in an icon
  attribute float aField; // which field the job is in
  attribute vec2 aSpot;   // evenly spread spot inside its bin

  uniform float uTime, uIntro, uAspect, uPointerPower, uSpread, uBinCard, uMix;
  uniform vec2 uPointer, uHalf;
  uniform vec3 uCourse[${POINTS}];
  uniform vec4 uBins[${BINS}]; // left, bottom, width, height
  uniform float uGlow[${BINS}];
  uniform vec3 uPalette[4];    // three card colors, highlight
  uniform sampler2DArray uIcons;

  // The formation the cards are leaving, and the one they are joining
  uniform int uKind[2];
  uniform int uRow[2];
  uniform vec3 uBox[2]; // icon center and size

  varying vec2 vUv;
  varying vec3 vColor;
  varying float vFog, vLight, vInk;

  struct Pose { vec3 p; mat3 face; float size; vec3 color; };

  vec3 course(float s) {
    float x = clamp(s, 0.0, 0.9999) * float(${POINTS - 1});
    int i = int(x);
    float t = fract(x);
    vec3 a = uCourse[max(i - 1, 0)], b = uCourse[i];
    vec3 c = uCourse[i + 1], d = uCourse[min(i + 2, ${POINTS - 1})];
    return 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t
      + (3.0 * b - a - 3.0 * c + d) * t * t * t);
  }

  mat3 tumble(vec3 r) {
    vec3 s = sin(r), c = cos(r);
    return mat3(c.y * c.z, c.y * s.z, -s.y,
      s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y,
      c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y);
  }

  Pose river(vec3 color, float glow) {
    float s = fract(aAlong.x + uTime * (0.012 + 0.008 * aSeed.x));
    float reach = s * mix(0.12, 1.0, uIntro);
    vec3 ahead = normalize(course(reach + 0.01) - course(reach - 0.01) + vec3(1e-5));
    vec3 across = normalize(cross(ahead, vec3(0.0, 0.55, 0.83)));
    vec3 up = cross(across, ahead);
    float lane = aSeed.y + aSeed.z - 1.0;
    float width = uSpread * (0.8 + 0.35 * sin(s * 9.0 - uTime * 0.25)) * mix(2.6, 1.0, uIntro);
    float wave = sin(s * 26.0 + lane * 3.0 - uTime * 0.9) * 0.22
      + sin(s * 61.0 - lane * 5.0 - uTime * 1.3) * 0.08;
    vec3 p = course(reach) + across * lane * width
      + up * (wave + (aSeed.w - 0.5) * 0.5 + glow * 0.12);
    vec3 spin = (aSeed.xyz - 0.5) * vec3(1.1, 1.1, 0.7)
      + vec3(sin(uTime * 0.7 + aSeed.w * 40.0), cos(uTime * 0.6 + aSeed.y * 40.0), 0.0) * 0.28;
    float size = (0.8 + 0.45 * aSeed.w) * (1.0 + glow * 0.12)
      * smoothstep(0.0, 0.05, s) * smoothstep(1.0, 0.95, s);
    return Pose(p, mat3(ahead, across, up) * tumble(spin), size, color);
  }

  Pose bins(int field, vec3 color) {
    vec4 bin = uBins[min(field, ${BINS - 1})];
    vec2 inset = min(vec2(0.135, 0.105) * uBinCard, bin.zw * 0.5); // whole cards stay inside
    vec3 p = vec3(bin.xy + inset + aSpot * (bin.zw - 2.0 * inset), aSeed.w * 0.12);
    p.y += sin(uTime * 0.8 + p.x * 2.0 + aSpot.y * 5.0) * 0.012;
    float size = field < ${BINS} ? uBinCard * (0.85 + 0.3 * aSeed.w) : 0.0;
    return Pose(p, tumble((aSeed.xyz - 0.5) * vec3(0.5, 0.5, 0.35)), size, color);
  }

  // A sea of cards running from the viewer to the horizon
  Pose waves(vec3 color) {
    float away = 2.7 * pow(4.2, aSeed.y);
    float x = (aSeed.x * 2.0 - 1.0) * 1.3 * uHalf.x * max(away, 6.0) / ${CAMERA_Z.toFixed(1)};
    float z = ${CAMERA_Z.toFixed(1)} - away;
    float a = x * 0.55 + z * 0.4 - uTime * 0.75;
    float b = x * 0.9 - z * 0.65 - uTime * 0.95;
    float c = z * 1.5 + x * 0.35 + uTime * 1.2;
    float slope = 0.27 * cos(a) + 0.22 * cos(b) + 0.03 * cos(c);
    float y = -away * 0.32 + (0.2 * sin(a) + 0.11 * sin(b) + 0.04 * sin(c)) * away * 0.12 + pow(aSeed.w, 12.0) * 0.35;
    vec3 side = normalize(vec3(1.0, slope, 0.0));
    vec3 back = normalize(cross(vec3(-slope, 0.62, 0.78), side));
    return Pose(vec3(x, y, z), mat3(side, back, cross(side, back)) * tumble((aSeed.zwx - 0.5) * 0.7),
      (0.36 + 0.18 * aSeed.z) * step(0.5, aAlong.y), color);
  }

  Pose icon(int row, vec3 box, vec3 color) {
    vec4 spot = texelFetch(uIcons,
      ivec3(gl_InstanceID % ${TEXTURE_WIDTH}, gl_InstanceID / ${TEXTURE_WIDTH}, row), 0);
    mat3 sway = tumble(vec3(
      sin(uTime * 0.43) * 0.08 - uPointer.y * uPointerPower * 0.14,
      sin(uTime * 0.55) * 0.3 + uPointer.x * uPointerPower * 0.22, 0.0));
    float size = box.z * 0.125 * (0.75 + 0.5 * aSeed.w);
    vec3 local = vec3(spot.xy, spot.z * 0.1 + sin(uTime * 0.9 + spot.x * 7.0 + spot.y * 5.0) * 0.012);
    if (row == ${ICONS.indexOf("briefcase")} && aAlong.y > 0.6 && aAlong.y < 0.74) {
      // Cards keep streaming in from the left and into the suitcase
      float s = fract(aAlong.x + uTime * (0.045 + 0.02 * aSeed.x));
      float spread = mix(0.34, 0.1, s);
      vec3 p = vec3(mix(-2.5, -0.2, s),
        sin(s * 5.5 - uTime * 0.5) * 0.17 * (1.0 - s) + (aSeed.y + aSeed.z - 1.0) * spread, -0.22);
      size *= 1.3 * smoothstep(0.0, 0.1, s) * smoothstep(1.0, 0.92, s);
      return Pose(vec3(box.xy, 0.0) + p * box.z, tumble((aSeed.xyz - 0.5) * 1.1), size, color);
    } else if (aAlong.y > 0.6 && aAlong.y < 0.66) {
      // A pool of loose cards turning beneath the icon
      float angle = aAlong.x * 6.2832 + uTime * (0.2 + 0.12 * aSeed.x);
      float ring = 0.2 + 0.36 * sqrt(aSeed.y);
      local = vec3(cos(angle), 0.0, sin(angle)) * ring;
      local.y = -0.56 - local.z * 0.1 + sin(angle * 3.0 + uTime) * 0.012;
      return Pose(vec3(box.xy, 0.0) + local * box.z,
        tumble(vec3(-0.9, 0.0, 0.0) + (aSeed.xyz - 0.5) * 0.7), size, color);
    } else {
      color = uPalette[int(spot.w + 0.5)];
      size *= step(aAlong.y, 0.6);
    }
    return Pose(vec3(box.xy, 0.0) + sway * local * box.z,
      sway * tumble((aSeed.xyz - 0.5) * 0.5), size, color);
  }

  Pose pose(int i, int field, vec3 base, float glow) {
    vec3 lit = mix(base, uPalette[3], glow);
    if (uKind[i] == ${RIVER}) return river(lit, glow);
    if (uKind[i] == ${BIN}) return bins(field, lit);
    if (uKind[i] == ${WAVES}) return waves(base);
    return icon(uRow[i], uBox[i], base);
  }

  void main() {
    vUv = uv;
    int field = int(aField + 0.5);
    float glow = field < ${BINS} ? uGlow[field] : 0.0;
    float tone = aSeed.z;
    vec3 base = tone < 0.42 ? uPalette[0] : tone < 0.66 ? uPalette[1] : tone < 0.9 ? uPalette[2]
      : mix(uPalette[0], uPalette[2], 0.55);

    Pose from = pose(0, field, base, glow);
    Pose to = pose(1, field, base, glow);

    // Cards leave one after another, so the group pours across like water.
    float late = mix(aSeed.x, aAlong.x, 0.5) * 0.45;
    float go = clamp((uMix - late) / 0.55, 0.0, 1.0);
    go = go * go * go * (go * (go * 6.0 - 15.0) + 10.0);
    float air = sin(go * 3.14159);

    vec3 p = mix(from.p, to.p, go);
    p += air * vec3(
      sin(p.y * 0.9 + uTime * 0.5 + aSeed.y * 2.0) * 0.35,
      sin(p.x * 0.8 - uTime * 0.6 + aSeed.y * 2.5) * 0.7 + (aSeed.w - 0.5) * 0.9,
      aSeed.z * 1.5 - 0.4);
    float size = mix(from.size, to.size, go);
    vColor = mix(from.color, to.color, go);

    mat3 face = from.face * (1.0 - go) + to.face * go;
    vec3 fx = normalize(face[0] + vec3(1e-4, 0.0, 0.0));
    vec3 fy = normalize(face[1] - fx * dot(face[1], fx) + vec3(0.0, 1e-4, 0.0));
    face = mat3(fx, fy, cross(fx, fy)) * tumble((aSeed.yzx - 0.5) * air * 1.6);

    // Part around the pointer: widely in the open, gently inside a formed shape
    float open = float(uKind[0] == ${RIVER}) * (1.0 - go) + float(uKind[1] == ${RIVER}) * go;
    vec4 eye = modelViewMatrix * vec4(p, 1.0);
    vec4 clip = projectionMatrix * eye;
    vec2 away = (clip.xy / clip.w - uPointer) * vec2(uAspect, 1.0);
    float push = exp(-dot(away, away) * mix(26.0, 9.0, open)) * uPointerPower;
    eye.xy += normalize(away + 1e-4) * push * mix(0.03, 0.085, open) * -eye.z;
    eye.z += push * mix(0.35, 0.8, open);
    face = face * tumble((aSeed.yzx - 0.5) * push * mix(2.0, 5.0, open));

    eye.xyz += face * vec3(position.xy * size, 0.0);
    gl_Position = projectionMatrix * eye;

    vInk = smoothstep(0.75, 0.9, min(vColor.r, vColor.b)); // dark print on pale cards
    vLight = 0.8 + 0.28 * abs(dot(face[2], normalize(vec3(0.3, 0.7, 0.65))));
    vFog = smoothstep(11.0, 27.0, -eye.z) * 0.88;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uShallows, uPrint[2];
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vFog, vLight, vInk;

  float box(vec2 p, vec2 center, vec2 halfSize, float r) {
    vec2 q = abs(p - center) - halfSize + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  float fill(float d) { return 1.0 - smoothstep(-fwidth(d), fwidth(d), d); }

  void main() {
    // Each card is a tiny job listing: logo, title, detail, salary.
    vec2 p = (vUv - 0.5) * vec2(1.5, 1.0);
    float edge = fill(box(p, vec2(0.0), vec2(0.75, 0.5), 0.13));
    if (edge < 0.02) discard;
    float print = fill(box(p, vec2(-0.47, 0.2), vec2(0.13, 0.13), 0.04));
    print += 0.85 * fill(box(p, vec2(0.14, 0.26), vec2(0.38, 0.05), 0.04));
    print += 0.5 * fill(box(p, vec2(0.02, 0.1), vec2(0.26, 0.035), 0.03));
    print += 0.7 * fill(box(p, vec2(-0.32, -0.26), vec2(0.28, 0.07), 0.05));
    vec3 color = mix(vColor, mix(uPrint[0], uPrint[1], vInk), print * 0.6);
    gl_FragColor = vec4(mix(color * vLight, uShallows, vFog), edge);
  }
`;

const CARD_COLORS = ["--card-1", "--card-2", "--card-3", "--card-glow"];
const PRINT_COLORS = ["--card-print-light", "--card-print-dark"];

const token = (name: string) => {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  // Colors stay in sRGB: the shader writes them straight to the screen.
  return new THREE.Color().setStyle(value, THREE.LinearSRGBColorSpace);
};

export function createRiver(options: RiverOptions): River {
  const { host, counts, total, bins, scenes, journey, reducedMotion, onFail, onLost } = options;

  let gone = false;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.domElement.addEventListener("webglcontextlost", () => { if (!gone) onLost(); });
  const shallows = token("--shallows");
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(shallows, 1);
  renderer.autoClear = false; // the office tower is drawn first, the cards on top
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.z = CAMERA_Z;

  const card = new THREE.PlaneGeometry(0.225, 0.15);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = card.index;
  geometry.setAttribute("position", card.getAttribute("position"));
  geometry.setAttribute("uv", card.getAttribute("uv"));
  geometry.instanceCount = total;

  const seed = new Float32Array(total * 4).map(() => Math.random());
  const along = new Float32Array(total * 2).map(() => Math.random());
  const field = new Float32Array(total).fill(BINS);
  const spot = new Float32Array(total * 2);
  let index = 0;
  counts.forEach((count, id) => {
    for (let n = 0; n < count; n++, index++) {
      field[index] = id;
      // The R2 sequence fills a box evenly at any count.
      spot[index * 2] = (0.5 + n * 0.7548776662) % 1;
      spot[index * 2 + 1] = (0.5 + n * 0.569840291) % 1;
    }
  });
  geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4));
  geometry.setAttribute("aAlong", new THREE.InstancedBufferAttribute(along, 2));
  geometry.setAttribute("aField", new THREE.InstancedBufferAttribute(field, 1));
  geometry.setAttribute("aSpot", new THREE.InstancedBufferAttribute(spot, 2));

  const rows = Math.ceil(total / TEXTURE_WIDTH);
  const layer = TEXTURE_WIDTH * rows * 4;
  const points = new Float32Array(layer * ICONS.length);
  ICONS.forEach((name, i) => sampleIcon(name, total, points, i * layer));
  const icons = new THREE.DataArrayTexture(points, TEXTURE_WIDTH, rows, ICONS.length);
  icons.type = THREE.FloatType;
  icons.needsUpdate = true;

  const uniforms = {
    uTime: { value: 20 },
    uIntro: { value: reducedMotion ? 1 : 0 },
    uMix: { value: 0 },
    uAspect: { value: 1 },
    uHalf: { value: new THREE.Vector2() },
    uSpread: { value: 2 },
    uBinCard: { value: 0.7 },
    uPointer: { value: new THREE.Vector2(5, 5) },
    uPointerPower: { value: 0 },
    uCourse: { value: Array.from({ length: POINTS }, () => new THREE.Vector3()) },
    uBins: { value: Array.from({ length: BINS }, () => new THREE.Vector4()) },
    uGlow: { value: new Array<number>(BINS).fill(0) },
    uIcons: { value: icons },
    uKind: { value: [RIVER, RIVER] },
    uRow: { value: [0, 0] },
    uBox: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uShallows: { value: shallows },
    uPalette: { value: CARD_COLORS.map(token) },
    uPrint: { value: PRINT_COLORS.map(token) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader,
    side: THREE.DoubleSide,
    alphaToCoverage: true,
  });
  const cards = new THREE.Mesh(geometry, material);
  cards.frustumCulled = false;
  scene.add(cards);

  let visible = true;
  let paused = false;
  let frame = 0;
  let last = 0;
  let place = -1; // where the cards are in the list of scenes, e.g. 2.4
  const pointer = { x: 5, y: 5, power: 0 };
  const still = () => reducedMotion || paused;
  let complete = false; // the city is ready too
  // Behind the loading page nothing is seen: leave the graphics card to the loading itself.
  const covered = () => !complete && document.documentElement.dataset.covered !== undefined;

  const prepared = renderer.compileAsync(scene, camera);
  const city = createCity({
    renderer, journey, onFail,
    onReady: async () => {
      await prepared;
      if (gone) return;
      complete = true;
      if (visible && still()) render();
      reportReady();
    },
  });

  const halfHeight = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * CAMERA_Z;
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, width < 700 ? 2 : 1.75));
    renderer.setSize(width, height);
    city.resize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    uniforms.uAspect.value = camera.aspect;
    uniforms.uHalf.value.set(halfHeight * camera.aspect, halfHeight);
    const wide = width >= 860;
    uniforms.uSpread.value = wide ? 2 : 1.25;
    uniforms.uBinCard.value = width >= 1024 ? 0.7 : 0.5;
    (wide ? WIDE_COURSE : TALL_COURSE).forEach(([x, y, z], i) => {
      const scale = (halfHeight * (CAMERA_Z - z)) / CAMERA_Z;
      uniforms.uCourse.value[i].set(x * scale * camera.aspect, y * scale, z);
    });
    render();
  };

  // Each scene adds up to 1 as its section rises from 95% to 25% of the screen.
  const target = () => {
    const height = window.innerHeight;
    const sum = scenes.slice(1).reduce((at, { section, shape }) => {
      const own = journey?.progress(shape);
      if (own != null) return at + own;
      const top = section.getBoundingClientRect().top;
      return at + THREE.MathUtils.clamp((height * 0.95 - top) / (height * 0.7), 0, 1);
    }, 0);
    return reducedMotion ? Math.round(sum) : sum;
  };

  function render(delta = 0) {
    if (covered()) return;
    if (still() || place < 0) place = target();
    renderer.clear();
    // The camera moves first: the cards then settle where the page now is.
    city.render(uniforms.uTime.value - 20, delta, {
      x: uniforms.uPointer.value.x * uniforms.uPointerPower.value,
      y: uniforms.uPointer.value.y * uniforms.uPointerPower.value,
    });
    const stage = host.getBoundingClientRect();
    const unit = (halfHeight * 2) / stage.height;
    const left = stage.left + stage.width / 2;
    const middle = stage.top + stage.height / 2;

    const first = Math.min(Math.floor(place), scenes.length - 2);
    uniforms.uMix.value = place - first;
    [scenes[first], scenes[first + 1]].forEach(({ shape, slot }, i) => {
      const row = ICONS.indexOf(shape as IconName);
      uniforms.uRow.value[i] = Math.max(row, 0);
      uniforms.uKind.value[i] =
        shape === "river" ? RIVER : shape === "bins" ? BIN : shape === "waves" ? WAVES : ICON;
      const own = journey?.icon(shape as IconName);
      if (own) uniforms.uBox.value[i].set(own.x, own.y, own.size);
      else if (slot) {
        const box = slot.getBoundingClientRect();
        uniforms.uBox.value[i].set(
          (box.left + box.width / 2 - left) * unit,
          (middle - box.top - box.height / 2) * unit,
          Math.min(box.width, box.height) * unit,
        );
      }
      if (shape === "bins") {
        bins.forEach((bin, n) => {
          const box = bin.getBoundingClientRect();
          uniforms.uBins.value[n].set(
            (box.left - left) * unit, (middle - box.bottom) * unit, box.width * unit, box.height * unit,
          );
        });
      }
    });
    // The reception desk hides cards that are still behind it.
    const limit = journey?.cardLimit() ?? null;
    if (limit !== null) {
      renderer.setScissor(0, host.clientHeight - limit, host.clientWidth, limit);
      renderer.setScissorTest(true);
    }
    renderer.render(scene, camera);
    renderer.setScissorTest(false);
  }

  const tick = (now: number) => {
    const delta = Math.min((now - last) / 1000, 0.05);
    last = now;
    uniforms.uTime.value += delta;
    // Ease toward the scroll position so wheel steps never show in the cards.
    place += (target() - place) * (1 - Math.exp(-delta * 4.5));
    const ease = 1 - Math.exp(-delta * 9);
    uniforms.uPointer.value.x += (pointer.x - uniforms.uPointer.value.x) * ease;
    uniforms.uPointer.value.y += (pointer.y - uniforms.uPointer.value.y) * ease;
    uniforms.uPointerPower.value += (pointer.power - uniforms.uPointerPower.value) * ease;
    render(delta);
    frame = requestAnimationFrame(tick);
  };
  // Animate only while it is on screen and allowed to move.
  const update = () => {
    cancelAnimationFrame(frame);
    if (visible && !still()) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (visible) {
      render();
    }
  };

  const onPointer = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    const stage = host.getBoundingClientRect();
    pointer.x = ((event.clientX - stage.left) / stage.width) * 2 - 1;
    pointer.y = 1 - ((event.clientY - stage.top) / stage.height) * 2;
    if (pointer.power === 0) uniforms.uPointer.value.set(pointer.x, pointer.y);
    pointer.power = 1;
  };
  const onLeave = () => { pointer.power = 0; };
  const onScroll = () => { if (visible && still()) render(); };

  const sizes = new ResizeObserver(resize);
  sizes.observe(host);
  const sight = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  sight.observe(host);
  window.addEventListener("pointermove", onPointer, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);
  window.addEventListener("scroll", onScroll, { passive: true });

  resize();
  const intro = reducedMotion
    ? null
    : animate(uniforms.uIntro, { value: 1, duration: 900, ease: "outExpo" });

  const glow = Object.fromEntries(counts.map((_, i) => [`f${i}`, 0]));
  const applyGlow = () => {
    counts.forEach((_, i) => { uniforms.uGlow.value[i] = glow[`f${i}`]; });
    if (still()) render();
  };
  let glowing: ReturnType<typeof animate> | null = null;

  return {
    setActive(active) {
      glowing?.cancel();
      glowing = animate(glow, {
        ...Object.fromEntries(counts.map((_, i) => [`f${i}`, i === active ? 1 : 0])),
        duration: reducedMotion ? 1 : 250,
        ease: "outQuad",
        onUpdate: applyGlow,
        onComplete: applyGlow,
      });
    },
    setPaused(next) {
      paused = next;
      update();
    },
    highlight(field) {
      city.highlight(field);
      if (visible && still()) render();
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(frame);
      intro?.cancel();
      glowing?.cancel();
      sizes.disconnect();
      sight.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("scroll", onScroll);
      city.dispose();
      card.dispose();
      geometry.dispose();
      material.dispose();
      icons.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // frees the graphics memory now, not some time later
      renderer.domElement.remove();
    },
  };
}
