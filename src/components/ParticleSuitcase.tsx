import { useEffect, useRef } from "react";
import { suitcaseShape } from "./suitcaseShape";

const COUNT = 60000;
const DOT = 1.5; // size of a particle, in pixels
const SPIN = 0.32; // radians per second: one turn takes about 20 seconds
const LEAN = 0.24; // seen a little from above
const START = -0.55;
const EYE = 6; // distance of the viewer; the suitcase is about two units wide
const REACH = 80; // how far around the cursor particles are swept along, in pixels
const PULL = 22; // how strongly a particle is drawn back to its place
const DRAG = 5.6; // how quickly it loses speed

const vertex = `
  attribute vec3 aPlace, aNormal;
  attribute vec2 aAway;
  uniform vec2 uArea, uMiddle;
  uniform vec4 uTurn; // cosine and sine of the spin, then of the lean
  uniform float uScale, uDot;
  varying float vLight;
  vec3 turned(vec3 p) {
    p = vec3(p.x * uTurn.x + p.z * uTurn.y, p.y, p.z * uTurn.x - p.x * uTurn.y);
    return vec3(p.x, p.y * uTurn.z - p.z * uTurn.w, p.z * uTurn.z + p.y * uTurn.w);
  }
  void main() {
    vec3 p = turned(aPlace), n = turned(aNormal);
    float near = ${EYE.toFixed(1)} / (${EYE.toFixed(1)} - p.z);
    vec2 at = uMiddle + vec2(p.x, -p.y) * near * uScale + aAway;
    gl_Position = vec4(at / uArea * vec2(2.0, -2.0) + vec2(-1.0, 1.0), -p.z * 0.4, 1.0);
    // One color for all: only light and shadow show the shape.
    float lit = max(dot(n, normalize(vec3(-0.45, 0.7, 0.75))), 0.0);
    vLight = n.z > 0.0 ? 0.42 + 0.78 * lit : 0.2;
    gl_PointSize = uDot * near;
  }
`;
const fragment = `
  precision mediump float;
  uniform vec3 uColor;
  varying float vLight;
  void main() {
    if (length(gl_PointCoord - 0.5) > 0.5) discard;
    gl_FragColor = vec4(uColor * vLight, 1.0);
  }
`;

/**
 * A slowly spinning 3D suitcase made of tiny particles. The mouse sweeps them along in the
 * direction it moves, then they fly back into place. The canvas fills the nearest positioned
 * parent, so they have room to spread; the element itself marks where the suitcase stands.
 */
export default function ParticleSuitcase({ className = "" }: { className?: string }) {
  const place = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  const start = () => {
    const spot = place.current!;
    const sheet = canvas.current!;
    const area = sheet.parentElement!;
    const gl = sheet.getContext("webgl", { antialias: false, premultipliedAlpha: false });
    if (!gl) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const { places, normals } = suitcaseShape(COUNT);
    // How far each particle is from its place on the screen, and how fast it moves
    const away = new Float32Array(COUNT * 2);
    const speed = new Float32Array(COUNT * 2);
    const weight = Float32Array.from({ length: COUNT }, () => 0.35 + Math.random());
    const drift = Float32Array.from({ length: COUNT }, () => (Math.random() - 0.5) * 1.9);

    const program = gl.createProgram()!;
    [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].forEach(([kind, code]) => {
      const shader = gl.createShader(kind as number)!;
      gl.shaderSource(shader, code as string);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    });
    gl.linkProgram(program);
    gl.useProgram(program);
    const buffers = ([["aPlace", places, 3], ["aNormal", normals, 3], ["aAway", away, 2]] as const).map(([name, data, size]) => {
      const buffer = gl.createBuffer()!;
      const slot = gl.getAttribLocation(program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, name === "aAway" ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 0, 0);
      return buffer; // the last one, aAway, stays bound for the updates below
    });
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const [uArea, uMiddle, uTurn, uScale, uDot] = ["uArea", "uMiddle", "uTurn", "uScale", "uDot"].map(uniform);
    const color = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    gl.uniform3fv(uniform("uColor"), [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255));
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);

    let shown = false, started = false, busy = false;
    let middleX = 0, middleY = 0, scale = 1;
    let angle = START, frame = 0, last = 0;

    const draw = () => {
      gl.uniform4f(uTurn, Math.cos(angle), Math.sin(angle), Math.cos(LEAN), Math.sin(LEAN));
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, COUNT);
    };
    const settle = (time: number) => {
      const slow = Math.exp(-DRAG * time);
      busy = false;
      for (let i = 0; i < away.length; i++) {
        if (away[i] === 0 && speed[i] === 0) continue;
        speed[i] = (speed[i] - away[i] * PULL * time) * slow;
        away[i] += speed[i] * time;
        if (Math.abs(away[i]) < 0.1 && Math.abs(speed[i]) < 1) away[i] = speed[i] = 0;
        else busy = true;
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, away);
    };
    const step = (now: number) => {
      const time = Math.min((now - last) / 1000, 0.033);
      last = now;
      angle += SPIN * time;
      if (busy) settle(time);
      draw();
      frame = requestAnimationFrame(step);
    };

    const fit = () => {
      const from = area.getBoundingClientRect(), box = spot.getBoundingClientRect();
      shown = from.width > 0 && from.height > 0;
      cancelAnimationFrame(frame);
      if (!shown) return; // hidden on small screens
      const density = Math.min(window.devicePixelRatio, 2);
      sheet.width = Math.round(from.width * density);
      sheet.height = Math.round(from.height * density);
      gl.viewport(0, 0, sheet.width, sheet.height);
      middleX = box.left - from.left + box.width / 2;
      middleY = box.top - from.top + box.height * 0.56; // the handle needs more room above
      scale = Math.min(box.width / 2.35, box.height / 1.95);
      gl.uniform2f(uArea, from.width, from.height);
      gl.uniform2f(uMiddle, middleX, middleY);
      gl.uniform1f(uScale, scale);
      gl.uniform1f(uDot, Math.max(DOT * density, 1.5));
      if (calm) { draw(); return; }
      if (!started) {
        // The particles gather once when the page opens.
        for (let i = 0; i < COUNT; i++) {
          const turn = Math.random() * Math.PI * 2, far = Math.random() * 190;
          away[i * 2] = Math.cos(turn) * far;
          away[i * 2 + 1] = Math.sin(turn) * far;
        }
        started = busy = true;
      }
      last = performance.now();
      frame = requestAnimationFrame(step);
    };

    let mouse: { x: number; y: number; time: number } | null = null;
    const move = (event: PointerEvent) => {
      if (calm || !shown) return;
      const from = area.getBoundingClientRect();
      const now = { x: event.clientX - from.left, y: event.clientY - from.top, time: event.timeStamp };
      const before = mouse;
      mouse = now;
      if (!before || now.time - before.time > 120) return;
      const dx = now.x - before.x, dy = now.y - before.y;
      const path = Math.hypot(dx, dy);
      if (!path) return;
      // The push depends on the distance moved, so it feels the same on every mouse.
      const push = Math.min(path, 90) * 22;
      const [c, s, lc, ls] = [Math.cos(angle), Math.sin(angle), Math.cos(LEAN), Math.sin(LEAN)];
      for (let i = 0; i < COUNT; i++) {
        // Where the particle is on the screen: the same steps as in the vertex shader
        const px = places[i * 3], py = places[i * 3 + 1], pz = places[i * 3 + 2];
        const tx = px * c + pz * s, tz = pz * c - px * s;
        const near = (EYE / (EYE - tz * lc - py * ls)) * scale;
        const x = middleX + tx * near + away[i * 2] - before.x;
        const y = middleY - (py * lc - tz * ls) * near + away[i * 2 + 1] - before.y;
        const along = Math.min(Math.max((x * dx + y * dy) / (path * path), 0), 1);
        const close = 1 - Math.hypot(x - dx * along, y - dy * along) / REACH;
        if (close <= 0) continue;
        // Forwards with the mouse, and each a different way to the side, so they spread
        const force = (push * close * close * weight[i]) / path;
        let vx = speed[i * 2] + (dx - dy * drift[i]) * force;
        let vy = speed[i * 2 + 1] + (dy + dx * drift[i]) * force;
        const fast = Math.hypot(vx, vy), most = 1300 * weight[i];
        if (fast > most) { vx *= most / fast; vy *= most / fast; }
        speed[i * 2] = vx;
        speed[i * 2 + 1] = vy;
        busy = true;
      }
    };
    const leave = () => { mouse = null; };

    const watch = new ResizeObserver(fit);
    watch.observe(area);
    watch.observe(spot);
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", leave);
      buffers.forEach((buffer) => gl.deleteBuffer(buffer));
      gl.deleteProgram(program);
    };
  };

  // The form comes first: the suitcase is made after the page is on the screen, and not at all
  // on small screens, where it is hidden.
  useEffect(() => {
    let stop: (() => void) | undefined;
    let timer = 0;
    const seen = new ResizeObserver(() => {
      if (!place.current?.offsetWidth) return;
      seen.disconnect();
      timer = window.setTimeout(() => { stop = start(); }, 50);
    });
    seen.observe(place.current!);
    return () => {
      seen.disconnect();
      clearTimeout(timer);
      stop?.();
    };
  }, []);

  return (
    <>
      <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
      <div ref={place} aria-hidden="true" className={className} />
    </>
  );
}
