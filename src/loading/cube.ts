// Loading page: a plain 2x2 cube turns its layers, crumbles, then the page gives way to the website.
// Runs in a worker, so it keeps moving while the page is busy building the city.
// Plain WebGL, no library: it has to be on screen before anything else has loaded.

interface Size { width: number; height: number; density: number }
type Three = [number, number, number];
export type ToCube =
  | { canvas: OffscreenCanvas; size: Size; color: Three; paper: Three }
  | { size: Size }
  | { finish: true };
/** "started": on screen. "leaving": the website begins to show. "failed": no 3D here. */
export type FromCube = "started" | "finishing" | "leaving" | "done" | "failed";

interface Move { axis: number; layer: number; way: number }
interface Fall { at: number; turn: number[]; place: number[]; speed: number[]; axis: number; spin: number; tilt: number }
interface Piece { home: number[]; turn: number[]; fall?: Fall }

const DISTANCE = 14;       // camera to cube, in small-cube widths
const CENTER = 0.1;        // cube centre, above the middle of the screen
const TURN = 0.55;         // seconds per turn
const REST = 0.15;         // the finished cube holds still
const DROP_EVERY = 0.09;   // seconds between two falling cubes
const GRAVITY = 30;
const LEAVE_AFTER = 0.55;  // seconds into the crumble
const LEAVE = 1.7;         // the cube's color sweeps down and the website appears

const CUBE_VERTEX = `#version 300 es
in vec3 aPosition; in vec3 aNormal;
uniform mat3 uTurn; uniform vec3 uPlace; uniform vec2 uScale; uniform float uCenter;
flat out vec3 vNormal;
void main() {
  vNormal = uTurn * aNormal;
  vec3 world = uTurn * aPosition + uPlace;
  float w = (${DISTANCE.toFixed(1)} - world.z) / ${DISTANCE.toFixed(1)};
  gl_Position = vec4(world.xy * uScale + vec2(0.0, uCenter * w), -world.z * 0.05, w);
}`;

// One color; each side only gets lighter or darker with its direction.
const CUBE_FRAGMENT = `#version 300 es
precision mediump float;
flat in vec3 vNormal;
uniform vec3 uColor;
out vec4 color;
void main() { color = vec4(uColor * (0.8 + 0.3 * vNormal.y + 0.16 * vNormal.z - 0.1 * vNormal.x), 1.0); }`;

const PAPER_VERTEX = `#version 300 es
in vec2 aPosition;
void main() { gl_Position = vec4(aPosition, 0.999, 1.0); }`;

const PAPER_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform float uLeave;
uniform vec3 uPaper; uniform vec3 uCube; uniform vec3 uShadow; uniform float uFade;
out vec4 color;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec2 at = gl_FragCoord.xy;
  vec2 from = (at - uShadow.xy) / uShadow.z;
  float shade = exp(-dot(from * vec2(1.0, 4.2), from * vec2(1.0, 4.2)) * 1.4) * 0.2 * uFade;
  vec3 paper = uPaper * (1.0 - shade);
  color = vec4(paper, 1.0);

  if (uLeave > 0.0) { // the cube's color comes down over the page and deepens into the city's night
    float x = at.x / uSize.x - 0.5;
    float d = uLeave * 2.15 - (1.0 - at.y / uSize.y) - x * x * 0.35;
    vec3 sky = mix(paper, mix(vec3(1.0), uCube, 0.42), smoothstep(0.0, 0.3, d));
    sky = mix(sky, uCube, smoothstep(0.2, 0.48, d));
    sky = mix(sky, uCube * 0.35, smoothstep(0.42, 0.72, d));
    sky += (hash(at) - 0.5) / 128.0; // no stripes in the gradient
    color = vec4(sky, 1.0) * (1.0 - smoothstep(0.55, 0.95, d));
  }
}`;

// ---- small maths: 3x3 matrices as nine numbers, column by column
const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const multiply = (a: number[], b: number[]) => {
  const out: number[] = [];
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++)
    out.push(a[r] * b[c * 3] + a[r + 3] * b[c * 3 + 1] + a[r + 6] * b[c * 3 + 2]);
  return out;
};
const apply = (m: number[], v: number[]) => [0, 1, 2].map((r) => m[r] * v[0] + m[r + 3] * v[1] + m[r + 6] * v[2]);
const around = (axis: number, angle: number) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  if (axis === 0) return [1, 0, 0, 0, c, s, 0, -s, c];
  if (axis === 1) return [c, 0, -s, 0, 1, 0, s, 0, c];
  return [c, s, 0, -s, c, 0, 0, 0, 1];
};
const smooth = (t: number) => t * t * (3 - 2 * t);

function plainCube(half = 0.475) {
  const position: number[] = [], normal: number[] = [], index: number[] = [];
  for (let axis = 0; axis < 3; axis++) for (const side of [1, -1]) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const start = position.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0], n = [0, 0, 0];
      p[axis] = half * side; p[u] = a * half; p[v] = b * half; n[axis] = side;
      position.push(...p); normal.push(...n);
    }
    const [a, b, c, d] = [start, start + 1, start + 2, start + 3];
    index.push(...(side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
  }
  return { position, normal, index };
}

function startCube(canvas: OffscreenCanvas, start: { size: Size; color: Three; paper: Three }, report: (state: FromCube) => void) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) { report("failed"); return null; }
  const { color, paper } = start;

  const program = (vertex: string, fragment: string) => {
    const made = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "");
      gl.attachShader(made, shader);
    }
    gl.linkProgram(made);
    return made;
  };
  const cubes = program(CUBE_VERTEX, CUBE_FRAGMENT);
  const sheet = program(PAPER_VERTEX, PAPER_FRAGMENT);
  const uniforms = <Name extends string>(from: WebGLProgram, names: Name[]) =>
    Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(from, name)])) as Record<Name, WebGLUniformLocation | null>;
  const cu = uniforms(cubes, ["uTurn", "uPlace", "uScale", "uCenter", "uColor"]);
  const pu = uniforms(sheet, ["uSize", "uLeave", "uPaper", "uCube", "uShadow", "uFade"]);

  const mesh = (from: WebGLProgram, parts: [string, number[], number][], index?: number[]) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (const [name, data, size] of parts) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      const at = gl.getAttribLocation(from, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
    }
    if (index) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
    }
    return vao;
  };
  const cube = plainCube();
  const cubeMesh = mesh(cubes, [["aPosition", cube.position, 3], ["aNormal", cube.normal, 3]], cube.index);
  const paperMesh = mesh(sheet, [["aPosition", [-1, -1, 3, -1, -1, 3], 2]]);

  // Every small cube only ever turns around the middle, so its rotation says where it is.
  const pieces: Piece[] = [];
  for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5])
    pieces.push({ home: [x, y, z], turn: IDENTITY });

  const inLayer = (piece: Piece, move: Move) => apply(piece.turn, piece.home)[move.axis] * move.layer > 0;
  const doMove = (move: Move) => {
    const turn = around(move.axis, (move.way * Math.PI) / 2).map(Math.round);
    for (const piece of pieces) if (inLayer(piece, move)) piece.turn = multiply(turn, piece.turn).map(Math.round);
  };
  let axis = 0;
  const randomMove = (): Move => {
    axis = (axis + (Math.random() < 0.5 ? 1 : 2)) % 3; // never the same direction twice
    return { axis, layer: Math.random() < 0.5 ? 0.5 : -0.5, way: Math.random() < 0.5 ? 1 : -1 };
  };

  let width = 1, height = 1, density = 1, unit = 1;
  const resize = (size: Size) => {
    ({ width, height, density } = size);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    unit = Math.min(width * 0.62, height * 0.36, 360) / 3.4;
  };
  resize(start.size);

  let time = 0, last = 0, loaded = false, shown = false;
  let move: Move | null = null, moved = 0;
  let solvedAt = -1, crumbleAt = -1, leaveAt = -1;

  const nextMove = () => {
    moved = 0;
    if (loaded) { solvedAt = time; report("finishing"); return null; }
    return randomMove();
  };

  const crumble = (view: number[]) => {
    crumbleAt = time;
    const placed = pieces.map((piece) => {
      const turn = multiply(view, piece.turn);
      return { piece, turn, place: apply(view, apply(piece.turn, piece.home)) };
    });
    // From the bottom up, so nothing hangs in the air for long
    placed.sort((a, b) => a.place[1] - b.place[1] + (Math.random() - 0.5) * 0.9);
    placed.forEach(({ piece, turn, place }, i) => {
      piece.fall = {
        at: time + i * DROP_EVERY, turn, place,
        speed: [place[0] * (0.7 + Math.random()) + (Math.random() - 0.5), Math.random() * 1.6, place[2] * 0.6],
        axis: Math.floor(Math.random() * 3), spin: (Math.random() - 0.5) * 11, tilt: (Math.random() - 0.5) * 8,
      };
    });
  };

  const draw = (now: number) => {
    if (last && !shown) { shown = true; report("started"); } // the first picture is on screen now
    const delta = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    time += delta;

    if (solvedAt < 0) {
      if (!move) move = nextMove();
      if (move) {
        moved += delta / TURN;
        if (moved >= 1) { doMove(move); move = null; }
      }
    }
    const view = multiply(around(0, 0.5 + Math.sin(time * 0.7) * 0.06), around(1, 0.7 + time * 0.35));
    if (solvedAt >= 0 && crumbleAt < 0 && time > solvedAt + REST) crumble(view);
    if (crumbleAt >= 0 && leaveAt < 0 && time > crumbleAt + LEAVE_AFTER) { leaveAt = time; report("leaving"); }
    const leave = leaveAt < 0 ? 0 : (time - leaveAt) / LEAVE;
    if (leave >= 1) { report("done"); return; }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(sheet);
    gl.bindVertexArray(paperMesh);
    gl.uniform2f(pu.uSize, canvas.width, canvas.height);
    gl.uniform1f(pu.uLeave, leave);
    gl.uniform3fv(pu.uPaper, paper);
    gl.uniform3fv(pu.uCube, color);
    gl.uniform3f(pu.uShadow, canvas.width / 2, canvas.height * (0.5 + CENTER / 2) - unit * 2.15 * density, unit * 1.9 * density);
    gl.uniform1f(pu.uFade, crumbleAt < 0 ? 1 : Math.max(1 - (time - crumbleAt) / 0.9, 0));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.useProgram(cubes);
    gl.bindVertexArray(cubeMesh);
    gl.uniform2f(cu.uScale, (2 * unit) / width, (2 * unit) / height);
    gl.uniform1f(cu.uCenter, CENTER);
    gl.uniform3fv(cu.uColor, color);
    const twist = move && around(move.axis, (move.way * smooth(Math.min(moved, 1)) * Math.PI) / 2);
    for (const piece of pieces) {
      let turn: number[], place: number[];
      const { fall } = piece;
      if (fall) {
        const t = Math.max(time - fall.at, 0);
        turn = multiply(multiply(around(fall.axis, fall.spin * t), around((fall.axis + 1) % 3, fall.tilt * t)), fall.turn);
        place = fall.place.map((x, i) => x + fall.speed[i] * t - (i === 1 ? 0.5 * GRAVITY * t * t : 0));
        if ((place[1] - 1) * unit < -height) continue;
      } else {
        turn = twist && move && inLayer(piece, move) ? multiply(twist, piece.turn) : piece.turn;
        turn = multiply(view, turn);
        place = apply(turn, piece.home);
      }
      gl.uniformMatrix3fv(cu.uTurn, false, turn);
      gl.uniform3fv(cu.uPlace, place);
      gl.drawElements(gl.TRIANGLES, cube.index.length, gl.UNSIGNED_SHORT, 0);
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
  return { resize, finish: () => { loaded = true; } };
}

let cube: ReturnType<typeof startCube> = null;
self.onmessage = ({ data }: MessageEvent<ToCube>) => {
  if ("canvas" in data) cube = startCube(data.canvas, data, (state) => self.postMessage(state));
  else if ("size" in data) cube?.resize(data.size);
  else cube?.finish();
};
