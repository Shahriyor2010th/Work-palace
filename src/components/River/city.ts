import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { pageSize, readingDistance, type Journey, type Shot, type Stop } from "./journey";
import { bakeGrain, bakeRelief, carShape, paintLeaves, treeShape } from "./surfaces";
import { createOffices, DESK, OFFICES, SCREEN, type Offices } from "./offices";

/** The office tower and its city behind the landing page. */
export interface City {
  /** Draws the city into the background of the current frame. */
  render(time: number, delta: number, pointer: { x: number; y: number }): void;
  resize(width: number, height: number): void;
  /** Some windows glow red for a field of work, or none for null. */
  highlight(field: number | null): void;
  dispose(): void;
}

export interface CityOptions {
  renderer: THREE.WebGLRenderer;
  /** Where the camera goes. Without it the camera stays put, for people who prefer no motion. */
  journey: Journey | null;
  onReady: () => Promise<void>;
  onFail: () => void;
}

const STILL: Shot = { angle: 28, radius: 104, y: 60, look: 92, fov: 48, shift: 0.4, lift: 0, left: 0.8, veil: 0.1, sway: 0 };

const PITCH = 70; // meters from one street to the next
const ROAD = 14;
const SPREAD = 7; // blocks in each direction

const air = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uSky, uGrain, uRelief;
  uniform vec3 uSun, uSkyTop, uSkyLow, uSunColor, uLamp;

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  // One broken pixel would spread through the glow, so none may leave a shader.
  vec3 clean(vec3 color) {
    if (!(color.r + color.g + color.b < 1e4)) return uSkyLow;
    return clamp(color, 0.0, 12.0);
  }
  const vec3 street = vec3(1.0, 0.6, 0.3); // the glow of a city seen from far away
  vec3 horizon(vec3 dir) {
    float up = max(normalize(dir).y, 0.0);
    return mix(uSkyLow, vec3(dot(uSkyLow, vec3(0.333))), 0.14) * 0.85 + street * 0.009 * exp(-up * 9.0);
  }
  // The painted sky, wrapped around the city
  vec3 sky(vec3 dir) {
    return textureLod(uSky, vec2(atan(dir.z, dir.x) / 6.28318 + 0.5, sqrt(clamp(dir.y, 0.0, 1.0))), 0.0).rgb;
  }

  // Light of the street lamps: two rows along every street, one lamp each 22 meters
  float lampLight(vec3 w, vec3 n) {
    if (w.y > 24.0) return 0.0;
    vec2 off = (fract(w.xz / PITCH) - 0.5) * PITCH;
    vec2 to = (step(0.0, off) * 2.0 - 1.0) * 7.1 - off;
    vec2 along = (0.5 - fract((w.xz - 14.0) / 22.0 + 0.5)) * 22.0;
    float sum = 0.0;
    for (int i = 0; i < 2; i++) {
      vec3 l = i == 0 ? vec3(to.x, 6.8 - w.y, along.y) : vec3(along.x, 6.8 - w.y, to.y);
      float far = dot(l, l);
      l /= sqrt(far);
      // Lamps shine downwards, and light creeps a little around every shape
      sum += smoothstep(-0.12, 0.55, l.y) * max(dot(n, l) * 0.85 + 0.15, 0.0) * 60.0 / (far + 14.0);
    }
    return min(sum, 2.2);
  }

  // What stands around, as seen in glass and on wet streets. "rough" blurs it.
  vec3 mirrored(vec3 dir, float rough) {
    vec3 color = sky(vec3(dir.x, abs(dir.y), dir.z));
    float turn = atan(dir.z, dir.x) * 9.0;
    float height = 0.03 + 0.2 * hash(vec2(floor(turn), 3.0));
    height = max(height, 0.02 + 0.13 * hash(vec2(floor(turn * 2.3), 9.0)));
    float soft = 0.006 + rough * 0.12;
    float built = 1.0 - smoothstep(height - soft, height + soft, abs(dir.y));
    vec2 at = vec2(turn * 14.0, dir.y * 90.0);
    vec2 pane = abs(fract(at) - 0.5);
    float lit = step(0.74, hash(floor(at))) * step(max(pane.x, pane.y), 0.36);
    lit = mix(lit, 0.12, clamp(rough * 5.0, 0.0, 1.0));
    vec3 wall = horizon(dir) * 0.4 + vec3(1.0, 0.72, 0.45) * lit * 0.16;
    return mix(color, wall, built * 0.9);
  }
  // The same with the tower in it, for the streets around its foot
  vec3 mirroredTower(vec3 from, vec3 dir, float rough) {
    vec3 color = mirrored(dir, rough);

    // The tower itself, where it really stands
    vec3 one = 1.0 / (dir + vec3(1e-5));
    for (int i = 0; i < 2; i++) {
      vec3 low = i == 0 ? vec3(-19.0, 9.6, -19.0) : vec3(-27.0, 0.0, -27.0);
      vec3 high = i == 0 ? vec3(19.0, 170.0, 19.0) : vec3(27.0, 9.6, 27.0);
      vec3 a = (low - from) * one, b = (high - from) * one;
      vec3 near = min(a, b), away = max(a, b);
      float enter = max(max(near.x, near.y), near.z);
      if (enter < 0.5 || enter > min(min(away.x, away.y), away.z)) continue;
      vec3 hit = from + dir * enter;
      vec2 wallAt = vec2(near.x > near.z ? hit.z : hit.x, hit.y);
      vec2 cell = i == 0 ? vec2(5.1, 3.95) : vec2(5.1, 9.6);
      vec2 id = floor(wallAt / cell);
      vec2 edge = abs(fract(wallAt / cell) - 0.5);
      float on = i == 0 ? step(0.52, hash(id + 5.0)) : 0.75;
      on *= 1.0 - smoothstep(i == 0 ? 0.36 : 0.46, 0.49, i == 0 ? max(edge.x, edge.y) : edge.x);
      float blur = clamp(rough * enter * 0.12 + (i == 0 ? 0.35 : 0.8), 0.0, 1.0);
      color = mix(vec3(0.012, 0.018, 0.02), (i == 0 ? vec3(0.42, 0.29, 0.17) : vec3(0.13, 0.1, 0.07)), mix(on, i == 0 ? 0.36 : 0.75, blur));
    }
    return color;
  }
  // Distance dissolves into the haze; near the streets it glows a little.
  vec3 haze(vec3 color, vec3 world) {
    vec3 ray = world - cameraPosition;
    float far = length(ray) * 0.0018;
    float low = exp(-max(world.y, 0.0) * 0.025);
    far = far * far * (1.0 + 1.5 * far * far) * (1.0 + low * 0.7);
    return clean(mix(color, horizon(ray) + street * low * 0.016 * exp(-far * 1.3), 1.0 - exp(-far)));
  }
`.replaceAll("PITCH", PITCH.toFixed(1));

const skyVertex = /* glsl */ `
  uniform mat4 uUnproject;
  varying vec3 vRay;
  void main() {
    vec4 far = uUnproject * vec4(position.xy, 1.0, 1.0);
    vRay = far.xyz / far.w - cameraPosition;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;
const skyFragment = /* glsl */ `
  ${air}
  varying vec3 vRay;
  void main() {
    vec3 dir = normalize(vRay);
    vec3 color = sky(dir);
    float clear = 1.0 - smoothstep(0.02, 0.05, color.g);
    vec2 at = dir.xz / (max(dir.y, 0.0) + 0.3) * 260.0;
    float luck = hash(floor(at));
    float star = smoothstep(0.2, 0.0, length(fract(at) - 0.5)) * step(0.9965, luck) * pow(fract(luck * 991.0), 3.0);
    color += star * mix(vec3(0.7, 0.85, 1.0), vec3(1.0, 0.86, 0.7), fract(luck * 77.0)) * smoothstep(0.12, 0.6, dir.y) * clear;
    // The moon, with its seas and a soft ring in the thin clouds
    float toMoon = dot(dir, uSun);
    vec3 side = normalize(cross(uSun, vec3(0.0, 1.0, 0.0)));
    vec2 face = vec2(dot(dir, side), dot(dir, cross(side, uSun))) / 0.021;
    float round = dot(face, face);
    if (toMoon > 0.0) {
      float seas = texture2D(uGrain, face * 0.11 + 0.37).r;
      float disc = 1.0 - smoothstep(0.92, 1.0, round);
      color = mix(color, vec3(1.0, 0.96, 0.88) * (0.95 - 0.5 * seas) * sqrt(max(1.0 - round * 0.6, 0.0)) * 1.5, disc);
      color += vec3(0.5, 0.62, 0.72) * (0.10 / (1.0 + round * 0.25) + 0.012 * pow(toMoon, 30.0)) * (1.0 - disc);
    }
    gl_FragColor = vec4(clean(color), 1.0);
  }
`;
const paintVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const paintFragment = /* glsl */ `
  ${air}
  varying vec2 vUv;
  float clouds(vec2 p) {
    vec2 warp = vec2(textureLod(uGrain, p * 0.7, 0.0).r, textureLod(uGrain, p * 0.7 + 0.4, 0.0).r) - 0.5;
    return textureLod(uGrain, p + warp * 0.05, 0.0).r * 0.72 + textureLod(uGrain, p * 3.7 + warp * 0.2, 0.0).r * 0.28;
  }
  void main() {
    float turn = (vUv.x - 0.5) * 6.28318;
    float up = vUv.y * vUv.y;
    vec3 dir = vec3(vec2(cos(turn), sin(turn)) * sqrt(1.0 - up * up), up).xzy;
    vec3 color = mix(horizon(dir), uSkyTop, pow(up, 0.5));
    vec2 p = dir.xz / (up + 0.2) * 0.13 + uTime * vec2(0.0011, 0.0005);
    float body = clouds(p);
    float thick = smoothstep(0.42, 0.74, body);
    // Clouds are lit by the city from below and by the moon from the side
    float shade = clamp((body - clouds(p + uSun.xz * 0.018)) * 3.0 + 0.5, 0.0, 1.0);
    vec3 cloud = horizon(dir) * 0.95 + street * 0.012 * exp(-up * 2.5)
      + vec3(0.5, 0.65, 0.75) * shade * (0.03 + 0.07 * pow(max(dot(dir, uSun), 0.0), 6.0));
    color = mix(color, cloud, thick * smoothstep(0.02, 0.22, up) * 0.85);
    gl_FragColor = vec4(color, 1.0);
  }
`;

const buildingVertex = /* glsl */ `
  invariant gl_Position;
  attribute vec3 aAt, aSize;
  attribute vec4 aLook; // floor height, seed, 1 for the tower, 1 for a red beacon or 2 for a lamp
  varying vec3 vWorld, vLocal, vNormal3, vSize;
  varying vec4 vLook;
  void main() {
    vSize = aSize;
    vLook = aLook;
    vNormal3 = normal;
    vLocal = (position + vec3(0.5, 0.0, 0.5)) * aSize;
    vWorld = aAt + position * aSize;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;
const buildingFragment = /* glsl */ `
  ${air}
  varying vec3 vWorld, vLocal, vNormal3, vSize;
  varying vec4 vLook;
  uniform vec3 uFrame, uBeacon, uRed;
  uniform vec3 uHoles[8]; // the furnished rooms, as min and max corners
  uniform vec2 uPick;     // which windows glow red, and how strongly

  // How much of a pixel a repeating stripe covers, exact at any distance.
  float stripe(float x, float width, float pixel) {
    pixel = max(pixel, 1e-4);
    vec2 e = x + vec2(0.5, -0.5) * pixel;
    vec2 area = floor(e) * width + min(fract(e), width);
    return clamp((area.x - area.y) / pixel, 0.0, 1.0);
  }
  float rect(vec2 p, vec2 low, vec2 high) {
    vec2 inside = step(low, p) * step(p, high);
    return inside.x * inside.y;
  }
  // Real lamps differ: warm bulbs, neutral office panels, a few cold tubes
  vec3 lampColor(float tone, float hero) {
    vec3 color = mix(vec3(1.0, 0.46, 0.17), vec3(1.0, 0.68, 0.38), smoothstep(0.0, 0.45, tone + hero * 0.32));
    return mix(color, vec3(0.86, 0.93, 1.0), smoothstep(0.84, 0.9, tone));
  }

  // Real rooms behind the glass: the view ray is followed to a wall, floor or ceiling.
  vec3 room(vec2 at, vec3 ray, vec3 box, float seed, float detail, float hero) {
    vec2 id = floor(at / box.xy);
    vec3 from = vec3(at - id * box.xy, 0.0);
    // Whole floors tend to be busy or empty together
    float pick = hash(id + seed * 91.0) * 0.65 + hash(vec2(id.y, seed * 57.0)) * 0.35;
    float tone = hash(id * 1.7 + seed * 37.0);
    float on = step(mix(0.56, 0.47, hero), pick);
    float power = on * mix(0.25, 1.0, hash(id * 3.1 + seed * 11.0));
    vec3 lamp = lampColor(tone, hero);

    vec3 reach = (step(0.0, ray) * box - from) / (ray + vec3(1e-5) * sign(ray + 1e-6));
    float t = min(reach.x, min(reach.y, reach.z));
    vec3 hit = from + ray * t;
    vec3 share = hit / box;
    vec3 color;
    float glare = 0.0;
    // Corners get less light than the middle of a wall
    vec3 corner = 1.0 - 0.45 * exp(-min(share, 1.0 - share) * 9.0);
    if (t == reach.y) {
      if (ray.y > 0.0) { // ceiling with light panels between tiles
        vec2 cell = abs(fract(hit.xz / vec2(box.x * 0.5, 2.3)) - 0.5);
        color = vec3(0.62) * corner.x * corner.z;
        glare = step(cell.x, 0.27) * step(cell.y, 0.1);
      } else {
        color = mix(vec3(0.13, 0.14, 0.145), vec3(0.3, 0.2, 0.13), tone) * corner.x * corner.z;
        color *= 0.75 + 0.5 * texture2D(uGrain, hit.xz * 0.21).b;
      }
    } else if (t == reach.z) {
      float style = hash(id * 4.7 + seed);
      color = style < 0.55 ? vec3(0.62, 0.59, 0.54) : style < 0.8 ? vec3(0.34, 0.42, 0.43) : vec3(0.44, 0.31, 0.22);
      vec2 wall = share.xy;
      float door = 0.08 + 0.1 * tone;
      color = mix(color, vec3(0.13, 0.09, 0.07), rect(wall, vec2(door, 0.0), vec2(door + 0.13, 0.62)));
      if (style < 0.4) { // framed print
        float art = hash(floor(wall * vec2(9.0, 7.0)) + id);
        color = mix(color, mix(vec3(0.16, 0.24, 0.27), vec3(0.55, 0.4, 0.28), art), rect(wall, vec2(0.5, 0.42), vec2(0.74, 0.7)));
      } else { // shelves full of books and folders
        vec2 book = vec2(wall.x * 46.0, wall.y * 6.5);
        float spine = hash(floor(book) + id * 7.0);
        vec3 cover = mix(vec3(0.07, 0.09, 0.1), mix(vec3(0.5, 0.45, 0.38), vec3(0.32, 0.14, 0.1), step(0.75, spine)), step(0.42, spine));
        cover = mix(cover, vec3(0.05, 0.035, 0.025), step(fract(book.y), 0.12) + step(0.5 + 0.4 * spine, fract(book.y)));
        color = mix(color, cover, rect(wall, vec2(0.45, 0.02), vec2(0.88, 0.74)));
      }
      color *= corner.x * corner.y;
    } else {
      color = vec3(0.54, 0.51, 0.46) * corner.y * corner.z;
    }

    // Desks, screens and people stand between the window and the back wall.
    if (detail > 0.02) {
      for (int layer = 1; layer >= 0; layer--) {
        float depth = layer == 0 ? 1.5 : 3.9;
        float when = depth / ray.z;
        vec3 q = from + ray * when;
        if (when < t) {
          float luck = hash(id * 2.3 + float(layer) * 17.0 + seed);
          float seat = box.x * (0.25 + 0.5 * luck);
          vec2 p = vec2(q.x - seat, q.y - 0.55);
          float desk = rect(p, vec2(-1.1, 0.71), vec2(1.1, 0.76)) + rect(p, vec2(-1.04, 0.0), vec2(-1.0, 0.71))
            + rect(p, vec2(1.0, 0.0), vec2(1.04, 0.71)) + rect(p, vec2(0.55, 0.1), vec2(1.0, 0.7));
          color = mix(color, vec3(0.24, 0.17, 0.11), min(desk, 1.0) * detail);
          color = mix(color, vec3(0.03), (rect(p, vec2(-0.74, 0.88), vec2(0.0, 1.34)) + rect(p, vec2(-0.41, 0.76), vec2(-0.33, 0.9))) * detail);
          float lines = step(0.45, fract(p.y * 17.0)) * step(p.x, -0.66 + 0.5 * hash(vec2(floor(p.y * 17.0), luck)));
          color = mix(color, vec3(0.3, 0.42, 0.5) * (0.35 + 0.6 * lines) * (0.4 + on), rect(p, vec2(-0.72, 0.9), vec2(-0.02, 1.32)) * detail);
          if (luck > 0.38) {
            bool stands = luck > 0.72;
            float walk = stands ? sin(uTime * 0.35 + luck * 40.0) * 1.1 : sin(uTime * 0.8 + luck * 30.0) * 0.03;
            vec2 b = p - vec2(stands ? walk : 0.42, stands ? 0.42 : 0.0);
            vec2 skull = (b - vec2(0.0, 1.3)) * vec2(1.25, 1.0);
            float head = 1.0 - smoothstep(0.105, 0.125, length(skull));
            float slim = mix(0.12, 0.17, smoothstep(0.55, 1.0, b.y));
            float body = (1.0 - smoothstep(slim, slim + 0.03, abs(b.x))) * step(0.45, b.y) * (1.0 - smoothstep(1.06, 1.14, b.y + abs(b.x) * 0.5));
            float arms = rect(vec2(abs(b.x), b.y), vec2(0.17, 0.52), vec2(0.225, 1.02));
            float legs = stands ? rect(vec2(abs(b.x), b.y), vec2(0.02, -0.42), vec2(0.115, 0.5)) : rect(p - vec2(0.42, 0.0), vec2(-0.25, 0.4), vec2(0.25, 0.5));
            vec3 shirt = luck < 0.52 ? vec3(0.42, 0.44, 0.46) : luck < 0.66 ? vec3(0.05, 0.08, 0.12) : luck < 0.88 ? vec3(0.13, 0.2, 0.22) : vec3(0.36, 0.13, 0.09);
            float shape = 0.55 + 0.45 * sqrt(max(1.0 - pow(b.x / 0.24, 2.0), 0.0));
            color = mix(color, vec3(0.035, 0.04, 0.05) * shape, legs * detail);
            color = mix(color, shirt * shape, max(body, arms) * detail);
            vec3 skin = mix(vec3(0.5, 0.31, 0.21), vec3(0.2, 0.11, 0.07), step(0.5, fract(luck * 13.0)));
            color = mix(color, mix(skin, vec3(0.04, 0.025, 0.02), step(0.015, skull.y + abs(skull.x) * 0.3)) * shape, head * detail);
          }
        }
      }
    }
    // Daylight never comes here: the panels light the room, and light bounces off the floor.
    float fall = (0.62 + 0.38 * share.y) * (1.2 - 0.1 * hit.z);
    return color * (lamp * power * fall * 0.62 + vec3(0.010, 0.014, 0.017)) + lamp * power * glare * 1.7;
  }

  void main() {
    if (vLook.w > 0.5) {
      vec3 shine = vLook.w > 1.5 ? vec3(1.0, 0.72, 0.42) * (vNormal3.y < -0.5 ? 7.0 : 0.25) : uBeacon * (0.4 + 5.0 * pow(0.5 + 0.5 * sin(uTime * 2.2 + vLook.y * 6.0), 6.0));
      gl_FragColor = vec4(haze(shine, vWorld), 1.0);
      return;
    }
    if (vLook.z > 0.5) {
      for (int i = 0; i < 4; i++) {
        if (all(greaterThan(vWorld, uHoles[i * 2])) && all(lessThan(vWorld, uHoles[i * 2 + 1]))) discard;
      }
    }
    vec3 n = vNormal3;
    float hero = vLook.z;
    float seed = vLook.y;
    bool sideX = abs(n.x) > 0.5;
    float width = sideX ? vSize.z : vSize.x;
    vec2 at = vec2(sideX ? vLocal.z : vLocal.x, vLocal.y);
    float bay = width / max(floor(width / mix(3.2, 1.7, hero) + 0.5), 1.0);
    vec2 cell = at / vec2(bay, vLook.x);
    // Measured before any branch, so that the branches below can really skip work
    vec2 pixel = fwidth(cell);
    bool top = abs(n.y) > 0.5;
    vec2 skin = top ? vWorld.xz : vec2(sideX ? vWorld.z : vWorld.x, vWorld.y);
    vec4 stains = texture2D(uGrain, skin / 31.0 + seed);
    vec4 fine = texture2D(uGrain, skin / 3.1);
    float runs = texture2D(uGrain, skin / vec2(5.0, 70.0) + seed).r; // where rain ran down the wall
    float meters = max(fwidth(skin.x), fwidth(skin.y));

    vec3 view = normalize(vWorld - cameraPosition);
    float moon = max(dot(n, uSun), 0.0);
    // Between buildings little of the sky is seen, but the street shines up.
    float open = mix(0.35, 1.0, smoothstep(0.0, 70.0, vWorld.y));
    float close = exp(-vWorld.y * 0.09);
    vec3 light = mix(uSkyLow, uSkyTop, 0.35 - 0.35 * n.y) * open * 1.15 + vec3(0.42, 0.56, 0.68) * moon * 0.075
      + vec3(1.0, 0.66, 0.38) * (close * 0.045 + lampLight(vWorld, n) * 0.42);

    // Neighbours come as glass towers, concrete with window bands, and brick or stone.
    float kind = hash(vec2(seed * 77.0, 4.0));
    float stone = (1.0 - hero) * step(0.58, kind);
    float bands = (1.0 - hero) * step(0.3, kind) * (1.0 - stone);
    float shade = hash(vec2(seed * 31.0, 8.0));
    vec3 wall = uFrame * 0.55;
    if (hero < 0.5) {
      wall = stone > 0.5 ? (shade < 0.4 ? vec3(0.3, 0.13, 0.085) : shade < 0.7 ? vec3(0.42, 0.35, 0.26) : vec3(0.2, 0.13, 0.1))
        : bands > 0.5 ? mix(vec3(0.34, 0.34, 0.32), vec3(0.5, 0.46, 0.4), shade) : mix(vec3(0.1, 0.12, 0.13), vec3(0.2, 0.19, 0.17), shade);
    }
    if (vLook.x > 50.0) wall = vec3(0.07, 0.075, 0.08);
    float metal = max(hero, (1.0 - stone) * (1.0 - bands));
    float dirt = mix(1.0, 0.55 + 0.75 * stains.r, 1.0 - metal * 0.6) * mix(1.0, 0.7 + 0.45 * runs, top ? 0.0 : 1.0 - metal * 0.5);
    dirt *= 0.86 + 0.28 * fine.b;
    if (stone > 0.5 && !top && meters < 0.12) { // single bricks, when near enough to see them
      vec2 brick = vec2(skin.x / 0.42, skin.y / 0.14);
      brick.x += 0.5 * mod(floor(brick.y), 2.0);
      float mortar = max(step(fract(brick.x), 0.05), step(fract(brick.y), 0.13));
      dirt *= mix(1.0, mix(0.78 + 0.4 * hash(floor(brick)), 1.35, mortar), 1.0 - smoothstep(0.04, 0.12, meters));
    }
    vec3 color;

    if (top) {
      // Roofs: gravel and tar, dark where water stands
      float edge = min(min(vLocal.x, vSize.x - vLocal.x), min(vLocal.z, vSize.z - vLocal.z));
      vec3 roof = mix(vec3(0.16, 0.155, 0.15), vec3(0.09, 0.095, 0.1), smoothstep(0.4, 0.7, stains.r)) * (0.7 + 0.6 * fine.g);
      roof = mix(roof, wall, step(edge, 0.45) * step(6.0, vSize.x));
      roof *= 1.0 - 0.45 * exp(-abs(edge - 0.45) * 1.6) * step(0.45, edge);
      color = roof * light;
      float wet = smoothstep(0.62, 0.7, stains.r) * step(0.6, edge);
      color = mix(color, mirrored(reflect(view, n), 0.05), wet * (0.05 + 0.6 * pow(1.0 + view.y, 4.0)));
    } else {
      float tall = vLook.x;
      float solid = vLook.x > 50.0 || vLook.x < 0.1 ? 1.0 : 0.0; // masts, fins and machines
      float bars = stripe(cell.x + 0.03, 0.06 + 0.4 * stone, pixel.x);
      float slab = stripe(cell.y + 0.02, mix(0.2 + 0.25 * bands + 0.2 * stone, 0.15, hero), pixel.y);
      float rail = stripe(cell.y - 0.74, 0.016, pixel.y) * hero;
      float frame = max(1.0 - (1.0 - bars) * (1.0 - slab) * (1.0 - rail), solid);

      vec3 surface = wall * dirt * light;
      // Joints between the plates of a wall, and ledges that catch the light
      float joint = stripe(cell.x / 3.0, 0.012, pixel.x / 3.0) * bands + stripe(cell.y - 0.2, 0.025, pixel.y) * bands;
      surface *= 1.0 - 0.45 * min(joint, 1.0) * (1.0 - smoothstep(0.1, 0.5, pixel.y));
      if (metal > 0.5) {
        float brushed = texture2D(uGrain, skin * vec2(3.0, 0.05)).b;
        float grazing = pow(1.0 - clamp(-dot(view, n), 0.0, 1.0), 5.0);
        surface = surface * 0.7 + uFrame * mirrored(reflect(view, n), 0.35) * (0.22 + 0.5 * grazing) * (0.6 + 0.8 * brushed);
      }
      color = surface;
      if (frame < 0.98) {
      // Every pane sits a hair off true, which is what breaks up reflections in real glass.
      vec2 pane = floor(cell);
      vec2 off = (vec2(hash(pane + seed * 50.0), hash(pane * 1.3 + 8.0)) - 0.5) * 0.022;
      off += (texture2D(uRelief, at * 0.055).ba - 0.5) * 0.004; // and is not perfectly flat
      off *= 1.0 - smoothstep(0.3, 1.2, max(pixel.x, pixel.y));
      vec3 normal = normalize(n + (sideX ? vec3(0.0, off.x, off.y) : vec3(off.y, off.x, 0.0)));
      vec3 bounce = reflect(view, normal);
      float facing = clamp(-dot(view, normal), 0.0, 1.0);
      float mirror = 0.09 + 0.8 * pow(1.0 - facing, 5.0);

      vec3 ray = vec3(sideX ? view.z : view.x, view.y, max(-dot(view, n), 0.002));
      vec3 box = vec3(bay * mix(2.0, 3.0, hero), tall, 6.5);
      float detail = hero * (1.0 - smoothstep(0.03, 0.16, pixel.x));
      float blur = smoothstep(0.35, 1.5, max(pixel.x, pixel.y));
      vec3 inside = blur < 0.99 ? room(at, ray, box, seed, detail, hero) : vec3(0.0);
      // Too far to tell rooms apart: settle on their average instead of shimmering.
      vec3 average = lampColor(shade * 0.8, hero) * mix(0.09, 0.15, hero);
      inside = mix(inside, average, blur);
      float grime = 0.8 + 0.2 * stains.r;
      vec3 glass = inside * vec3(0.84, 0.95, 0.93) * grime * (1.0 - mirror) + mirrored(bounce, 0.14) * mirror * 1.2;

      // Some blinds are half down; the light behind shines through their slats.
      float blind = hash(pane + 40.0 + seed * 9.0);
      float drop = step(0.78, blind) * step(1.0 - (blind - 0.78) * 3.2, fract(cell.y)) * (1.0 - smoothstep(0.3, 1.0, pixel.y));
      float slat = mix(0.75 + 0.25 * step(0.35, fract(at.y * 14.0)), 0.9, smoothstep(0.02, 0.08, pixel.y));
      glass = mix(glass, vec3(0.5, 0.47, 0.42) * slat * (light * 0.8 + inside * 0.55), drop * 0.88);

      // Hovering a field of work turns on red light in some of the offices.
      vec2 office = floor(cell / vec2(2.0, 1.0));
      float chosen = hero * uPick.y * step(0.8, hash(office + uPick.x * 13.7)) * step(12.0, vWorld.y);
      glass = mix(glass, uRed * (0.75 + 1.5 * dot(inside, vec3(0.333)) + 0.4 * sin(uTime * 2.0 + office.y)), chosen * 0.9);

      // Panes lie behind the wall: the top and one side are in shade, the sill is not.
      vec2 inPane = fract(cell);
      float deep = 1.0 - (0.5 * smoothstep(0.86, 1.0, inPane.y) + 0.3 * smoothstep(0.12, 0.0, inPane.x - 0.06)) * (1.0 - smoothstep(0.1, 0.5, pixel.y));
      color = mix(glass * deep, surface, frame);
      }
    }
    // A line of light along the roof edges of a few buildings
    float edgeLight = step(abs(n.y), 0.5) * step(vSize.y - 0.35, vLocal.y) * step(0.86, fract(seed * 9.0)) * step(8.0, vSize.y);
    color += mix(vec3(1.0, 0.74, 0.45), uSkyLow * 7.0, step(0.94, fract(seed * 9.0))) * edgeLight;
    gl_FragColor = vec4(haze(color, vWorld), 1.0);
  }
`;

// Only the shape of the city, drawn first: walls hidden behind other walls then cost nothing.
const shapeFragment = /* glsl */ `
  varying vec3 vWorld;
  varying vec4 vLook;
  uniform vec3 uHoles[8];
  void main() {
    if (vLook.z > 0.5 && vLook.w < 0.5) {
      for (int i = 0; i < 4; i++) {
        if (all(greaterThan(vWorld, uHoles[i * 2])) && all(lessThan(vWorld, uHoles[i * 2 + 1]))) discard;
      }
    }
    gl_FragColor = vec4(0.0);
  }
`;

const groundVertex = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vWorld = position;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`;
const groundFragment = /* glsl */ `
  ${air}
  varying vec3 vWorld;
  void main() {
    vec2 p = vWorld.xz;
    vec2 street2 = abs(fract(p / PITCH) - 0.5) * PITCH; // meters from a street's middle
    float edge = max(fwidth(p.x) + fwidth(p.y), 0.02);
    float middle = min(street2.x, street2.y), across = max(street2.x, street2.y);
    float along = street2.x < street2.y ? p.y : p.x;
    float road = 1.0 - smoothstep(-edge, edge, middle - HALF);
    vec2 block = floor(p / PITCH + 0.5);
    float park = step(max(abs(block.x), abs(block.y)), 1.0) * step(0.5, max(abs(block.x), abs(block.y)));

    vec4 wide = texture2D(uGrain, p / 53.0);
    vec4 mid = texture2D(uGrain, p / 11.0);
    vec4 near = texture2D(uGrain, p / 1.7);
    vec4 bump = texture2D(uRelief, p / 1.7);

    // Pavement: stone slabs, each a little different, with dirt in the joints
    vec2 slab = p / vec2(1.2, 0.8);
    slab.x += 0.5 * mod(floor(slab.y), 2.0);
    vec2 toJoint = abs(fract(slab) - 0.5);
    float sharp = 1.0 - smoothstep(0.1, 0.7, edge);
    float joint = smoothstep(0.478, 0.492, max(toJoint.x, toJoint.y)) * sharp;
    vec3 stone = vec3(0.36, 0.345, 0.32) * (0.72 + 0.4 * hash(floor(slab)) * sharp + 0.2 * (1.0 - sharp));
    stone *= (0.65 + 0.6 * mid.r) * (0.75 + 0.5 * near.g) * (1.0 - 0.6 * joint);
    // The kerb, a lighter line with its own shadow on the road
    float kerb = smoothstep(HALF - edge, HALF, middle) * (1.0 - smoothstep(HALF + 0.3, HALF + 0.3 + edge, middle));
    stone = mix(stone, vec3(0.44, 0.43, 0.41) * (0.7 + 0.5 * near.g), kerb);

    vec2 path = abs(fract((p + 0.5 * PITCH) / PITCH) - 0.5) * PITCH;
    float lawn = park * smoothstep(3.0, 3.4, min(path.x, path.y)) * smoothstep(11.0, 11.6, middle);
    vec4 blades = texture2D(uGrain, p / vec2(0.9, 1.3));
    vec3 grass = mix(vec3(0.035, 0.075, 0.02), vec3(0.11, 0.15, 0.045), mid.r) * (0.35 + 0.9 * blades.b + 0.4 * blades.g);
    grass = mix(grass, vec3(0.13, 0.1, 0.06), smoothstep(0.68, 0.8, wide.r) * 0.6);
    vec3 color = mix(stone, grass, lawn);

    // Asphalt: gravel, cracks, mended patches, and paler tracks where tyres run
    vec3 tar = vec3(0.075, 0.076, 0.078) * (0.45 + 1.1 * near.g) * (0.7 + 0.6 * mid.r);
    vec2 patchAt = vec2(along / 9.0, (street2.x < street2.y ? p.x : p.y) / 3.5);
    float mended = step(0.86, hash(floor(patchAt)));
    tar *= 1.0 - 0.4 * mended;
    float track = exp(-pow((abs(abs(middle - 3.3) - 0.8)) * 3.2, 2.0));
    tar *= 1.0 + 0.28 * track;
    tar *= 1.0 - 0.75 * mid.a * (1.0 - mended) * sharp;
    // Paint on the road, worn by the tyres
    float worn = smoothstep(0.2, 0.55, near.g * 0.6 + mid.r * 0.7);
    float line = (1.0 - smoothstep(0.07, 0.07 + edge, middle)) * step(0.5, fract(along / 6.0)) * step(9.0, across);
    line = max(line, (1.0 - smoothstep(0.05, 0.05 + edge, abs(middle - 6.35))) * step(12.5, across));
    line = max(line, step(11.9, across) * step(across, 12.3) * step(middle, 6.2) * 0.9);
    float zebra = step(8.2, across) * step(across, 11.4) * step(middle, 6.2)
      * smoothstep(0.24, 0.26, abs(fract((street2.x < street2.y ? p.x : p.y) / 1.3) - 0.5));
    line = max(line, zebra * (1.0 - smoothstep(0.3, 1.2, edge)) + 0.45 * step(8.2, across) * step(across, 11.4) * step(middle, 6.2) * smoothstep(0.3, 1.2, edge));
    tar = mix(tar, vec3(0.52, 0.51, 0.47) * (0.75 + 0.4 * near.g), line * worn);
    // Manhole covers
    vec2 hole = vec2(mod(along + 7.0, 31.0) - 15.5, middle - 2.0);
    float lid = length(hole);
    float cover = (1.0 - smoothstep(0.36, 0.36 + edge, lid));
    tar = mix(tar, vec3(0.05) * (0.6 + 0.8 * step(0.5, fract(hole.x * 9.0)) * step(0.5, fract(hole.y * 9.0))) , cover);
    tar *= 1.0 - 0.6 * exp(-(HALF - middle) * 3.5) * step(middle, HALF); // dirt in the gutter
    color = mix(color, tar, road);

    // It rained this evening: water stands in the hollows, the rest is damp.
    float pool = smoothstep(0.52, 0.6, wide.r * 0.62 + mid.r * 0.3 + 0.16 * exp(-abs(HALF - middle) * 1.2)) * (1.0 - lawn) * mix(0.55, 1.0, road);
    pool *= 1.0 - cover;
    float damp = mix(0.35, 0.8, road) * (1.0 - lawn);
    color *= 1.0 - 0.45 * max(pool, damp * 0.4);

    float keep = 1.0 - smoothstep(0.15, 1.0, edge);
    vec3 rough = normalize(vec3((bump.rg - 0.5) * 0.5 * keep, 1.0).xzy);
    vec3 ripple = normalize(vec3((texture2D(uRelief, p / 4.0 + uTime * 0.006).ba - 0.5) * 0.02 * keep, 1.0).xzy);
    vec3 up = normalize(mix(rough, ripple, pool));
    float foot = max(abs(p.x), abs(p.y)) - 27.0;
    float under = 1.0 - 0.6 * exp(-max(foot, 0.0) * 0.35); // little sky at the foot of the tower
    vec3 lampTone = vec3(1.0, 0.75, 0.48);
    float lamps = lampLight(vWorld, up);
    vec3 light = mix(uSkyLow, uSkyTop, 0.4) * 0.55 * under + vec3(0.42, 0.56, 0.68) * 0.03
      + lampTone * lamps * 0.8 + vec3(1.0, 0.72, 0.42) * 0.3 * exp(-max(foot, 0.0) * 0.13);
    color *= light;

    vec3 view = normalize(vWorld - cameraPosition);
    vec3 bounce = reflect(view, up);
    bounce.y = abs(bounce.y) + 1e-3;
    float mirror = 0.03 + 0.85 * pow(1.0 - clamp(-dot(view, up), 0.0, 1.0), 5.0);
    float blur = mix(0.5, 0.02, pool);
    vec3 seen = mirroredTower(vWorld, bounce, blur);
    // The lamps themselves, drawn out into long streaks as on every wet street
    vec2 where = p + bounce.xz * (6.8 / bounce.y);
    vec2 row = abs(abs(fract(where / PITCH) - 0.5) * PITCH - 7.1);
    vec2 next = abs(fract((where.yx - 14.0) / 22.0 + 0.5) - 0.5) * 22.0;
    float spread = mix(1.6, 0.35, pool) + 0.02 * length(where - p);
    vec2 streak = exp(-(row * row + next * next) / (spread * spread)) * step(max(abs(where.x), abs(where.y)), 150.0);
    seen += lampTone * (streak.x + streak.y) * mix(0.8, 5.0, pool);
    color = mix(color, seen, mirror * mix(damp * 0.55, 1.0, pool));
    gl_FragColor = vec4(haze(color, vWorld), 1.0);
  }
`.replaceAll("PITCH", PITCH.toFixed(1)).replaceAll("HALF", (ROAD / 2).toFixed(1));

const treeVertex = /* glsl */ `
  uniform float uTime;
  attribute vec3 aBump;
  attribute vec4 aTree; // x, height, z, seed
  varying vec3 vWorld, vBump;
  varying vec2 vUv;
  varying float vTone;
  void main() {
    float a = aTree.w * 40.0;
    mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a));
    float size = aTree.y * 1.12;
    vec3 at = position * size;
    at.xz = turn * at.xz * (0.85 + 0.35 * fract(aTree.w * 17.0));
    vBump = aBump;
    vBump.xz = turn * vBump.xz;
    // The whole tree leans with the wind, the twigs flutter
    at.xz += sin(uTime * vec2(0.9, 0.7) + aTree.w * 30.0) * 0.008 * at.y;
    if (uv.x > -0.5) at += sin(uTime * vec3(1.9, 2.3, 1.7) + position.yzx * 40.0) * 0.025;
    vUv = uv;
    vTone = aTree.w;
    vWorld = vec3(aTree.x, 0.0, aTree.z) + at;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;
const treeFragment = /* glsl */ `
  ${air}
  uniform sampler2D uLeaves;
  varying vec3 vWorld, vBump;
  varying vec2 vUv;
  varying float vTone;
  void main() {
    vec3 n = normalize(vBump);
    vec3 color;
    float lit = lampLight(vWorld, n) + 0.35 * lampLight(vWorld, -n); // leaves let some light through
    if (vUv.x < -0.5) {
      float bark = texture2D(uGrain, vec2(vUv.x * 1.5, vWorld.y * 0.25)).g;
      color = vec3(0.12, 0.09, 0.065) * (0.35 + bark);
    } else {
      vec4 twig = texture2D(uLeaves, vUv);
      if (twig.a < 0.42) discard;
      float inside = smoothstep(0.1, 0.95, dot(n, normalize(vec3(n.x, 0.6, n.z))) * 0.5 + 0.5);
      color = mix(vec3(0.045, 0.1, 0.03), vec3(0.16, 0.17, 0.045), vTone * 0.7 + 0.3 * fract(vTone * 9.0)) * (0.25 + 1.5 * twig.r * twig.r) * inside;
    }
    color *= mix(uSkyLow, uSkyTop, 0.5 - 0.5 * n.y) * 0.9 + vec3(0.42, 0.56, 0.68) * max(dot(n, uSun), 0.0) * 0.1
      + vec3(1.0, 0.68, 0.38) * lit * 1.15;
    gl_FragColor = vec4(haze(color, vWorld), 1.0);
  }
`;

// Where a car is. Parked cars have no speed.
const carPlace = /* glsl */ `
  uniform float uTime;
  attribute vec4 aCar; // street, start, speed (its sign is the direction), seed
  vec3 onRoad(vec3 p) {
    float reach = REACH;
    float way = sign(aCar.z);
    float parked = step(abs(aCar.z), 0.5);
    float s = mod(aCar.y + uTime * aCar.z * (1.0 - parked), reach * 2.0) - reach;
    p.xz *= way;
    vec3 at = vec3(aCar.x - way * mix(3.2, 5.7, parked), 0.0, s) + p;
    return aCar.w > 0.5 ? vec3(at.z, at.y, -at.x) : at;
  }
  vec3 turned(vec3 n) {
    n.xz *= sign(aCar.z);
    return aCar.w > 0.5 ? vec3(n.z, n.y, -n.x) : n;
  }
`.replace("REACH", (PITCH * SPREAD).toFixed(1));
const carVertex = /* glsl */ `
  ${carPlace}
  attribute float aPart;
  varying vec3 vWorld, vLocal, vNormal3, vOwn;
  varying float vPart, vSeed, vParked;
  void main() {
    vSeed = fract(aCar.w * 7.31 + aCar.y);
    vParked = step(abs(aCar.z), 0.5);
    vLocal = position;
    vOwn = normal;
    vPart = aPart;
    vNormal3 = turned(normal);
    vec3 p = position;
    p.y *= 1.0 + 0.2 * step(0.75, fract(vSeed * 13.0)) * step(0.3, position.y); // some are taller
    vWorld = onRoad(p);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;
const carFragment = /* glsl */ `
  ${air}
  varying vec3 vWorld, vLocal, vNormal3, vOwn;
  varying float vPart, vSeed, vParked;
  float rect(vec2 p, vec2 low, vec2 high) {
    vec2 inside = step(low, p) * step(p, high);
    return inside.x * inside.y;
  }
  void main() {
    vec3 n = normalize(vNormal3);
    vec3 view = normalize(vWorld - cameraPosition);
    vec3 p = vec3(abs(vLocal.x), vLocal.yz);
    vec3 light = mix(uSkyLow, uSkyTop, 0.4 - 0.4 * n.y) * 0.8 + vec3(0.42, 0.56, 0.68) * max(dot(n, uSun), 0.0) * 0.08
      + vec3(1.0, 0.68, 0.38) * lampLight(vWorld, n);
    vec3 color, shine = vec3(0.0);
    float gloss = 0.05;
    if (vPart > 0.5) {
      float r = length(vec2(p.y - 0.33, abs(p.z) - 1.39));
      float spoke = step(0.35, abs(sin(atan(p.y - 0.33, abs(p.z) - 1.39) * 2.5)));
      color = r < 0.22 && abs(vOwn.x) > 0.5 ? vec3(0.4) * mix(0.15, 1.0, spoke) : vec3(0.018);
      gloss = 0.01;
    } else {
      vec3 paint = vSeed < 0.28 ? vec3(0.55, 0.56, 0.57) : vSeed < 0.5 ? vec3(0.016, 0.018, 0.02) : vSeed < 0.68 ? vec3(0.16, 0.17, 0.18)
        : vSeed < 0.8 ? vec3(0.03, 0.06, 0.13) : vSeed < 0.9 ? vec3(0.22, 0.025, 0.02) : vec3(0.32, 0.3, 0.25);
      color = paint;
      // Windows follow the slope of the roof
      float belt = 0.96;
      float side = step(0.62, abs(vOwn.x)) * step(belt, p.y) * step(-1.35, p.z) * step(p.z, 0.82) * step(p.y, 1.36);
      side *= step(0.05, abs(p.z + 0.25));
      float screen = step(abs(vOwn.x), 0.62) * step(p.x, 0.66) * step(1.0, p.y) * step(p.y, 1.38) * step(0.3, abs(p.z + 0.2));
      float window = max(side, screen);
      color = mix(color, vec3(0.008), window);
      gloss = mix(0.05, 0.09, window);
      float gap = step(0.62, abs(vOwn.x)) * step(0.3, p.y) * step(p.y, belt) * (step(abs(p.z + 0.25), 0.012) + step(abs(p.z - 0.85), 0.012) + step(abs(p.z + 1.2), 0.012));
      color *= 1.0 - 0.75 * min(gap, 1.0);
      color = mix(color, vec3(0.02), step(p.y, 0.3) + rect(p.xy, vec2(0.0, 0.36), vec2(0.42, 0.52)) * step(2.1, abs(p.z)));   // sills and grille
      float arch = length(vec2(p.y - 0.33, abs(p.z) - 1.39));
      color *= mix(0.15, 1.0, smoothstep(0.38, 0.41, arch));
      color = mix(color, vec3(0.6), rect(p.xy, vec2(0.0, 0.56), vec2(0.25, 0.66)) * step(p.z, -2.1));   // number plate
      float awake = mix(1.0, 0.03, vParked);
      shine += rect(p.xy, vec2(0.46, 0.52), vec2(0.78, 0.66)) * step(1.95, p.z) * vec3(7.0, 6.4, 5.4) * awake;
      shine += rect(p.xy, vec2(0.4, 0.68), vec2(0.86, 0.79)) * step(p.z, -1.95) * vec3(3.2, 0.12, 0.05) * mix(1.0, 0.08, vParked);
    }
    float mirror = gloss + (0.75 - vPart * 0.7) * pow(1.0 - clamp(-dot(view, n), 0.0, 1.0), 5.0);
    color = color * light * (1.0 - mirror) + mirrored(reflect(view, n), 0.03) * mirror * 1.5 + shine;
    color *= mix(0.35, 1.0, smoothstep(0.0, 0.5, p.y));
    gl_FragColor = vec4(haze(color, vWorld), 1.0);
  }
`;

// Light in the air: rings around lamps, and what the cars throw on the road
const haloVertex = /* glsl */ `
  attribute vec4 aHalo; // place and size
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = position.xy;
    vWorld = aHalo.xyz;
    vec4 eye = viewMatrix * vec4(aHalo.xyz, 1.0);
    float size = aHalo.w * (1.0 + 0.004 * -eye.z);
    eye.xyz *= 1.0 - min(1.2 / max(-eye.z, 1.0), 0.5); // a little closer, clear of the lamp itself
    eye.xy += position.xy * size;
    gl_Position = projectionMatrix * eye;
  }
`;
const haloFragment = /* glsl */ `
  ${air}
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    float r = length(vUv);
    float glow = pow(max(1.0 - r, 0.0), 3.0) * 0.11 + exp(-r * r * 60.0) * 0.4;
    float far = length(vWorld - cameraPosition);
    gl_FragColor = vec4(clean(vec3(1.0, 0.66, 0.34) * glow * exp(-far * far * 0.0000045) * smoothstep(2.0, 14.0, far)), 1.0);
  }
`;
const beamVertex = /* glsl */ `
  ${carPlace}
  attribute float aPart; // 0: light on the road, 1: headlamps, 2: rear lamps
  varying vec2 vUv;
  varying vec3 vWorld;
  varying float vPart;
  void main() {
    vUv = position.xy;
    vPart = aPart;
    if (abs(aCar.z) < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    if (aPart < 0.5) {
      vWorld = onRoad(vec3(position.x * mix(1.2, 3.6, position.y), 0.04, 2.2 + position.y * 17.0));
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
    } else {
      float way = aPart < 1.5 ? 1.0 : -1.0;
      float side = position.z;
      vWorld = onRoad(vec3(side * 0.63, aPart < 1.5 ? 0.6 : 0.74, way * 2.35));
      vec3 facing = turned(vec3(0.0, 0.0, way));
      float seen = smoothstep(-0.05, 0.6, dot(facing, normalize(cameraPosition - vWorld)));
      vec4 eye = viewMatrix * vec4(vWorld, 1.0);
      eye.xy += position.xy * (aPart < 1.5 ? 1.5 : 0.8) * (1.0 + 0.004 * -eye.z) * seen;
      gl_Position = projectionMatrix * eye;
    }
  }
`;
const beamFragment = /* glsl */ `
  ${air}
  varying vec2 vUv;
  varying vec3 vWorld;
  varying float vPart;
  void main() {
    float far = length(vWorld - cameraPosition);
    float clear = exp(-far * far * 0.0000045);
    vec3 color;
    if (vPart < 0.5) {
      float v = vUv.y;
      float pool = smoothstep(0.0, 0.16, v) * pow(clamp(1.0 - v, 0.0, 1.0), 1.6) * (1.0 - smoothstep(0.3, 1.0, abs(vUv.x)));
      float gravel = texture2D(uGrain, vWorld.xz / 1.7).g;
      color = vec3(1.0, 0.92, 0.78) * pool * 0.16 * (0.4 + 1.1 * gravel);
    } else {
      float r = length(vUv);
      float glow = pow(max(1.0 - r, 0.0), 3.0) * 0.35 + exp(-r * r * 70.0);
      color = (vPart < 1.5 ? vec3(1.0, 0.92, 0.8) : vec3(1.0, 0.07, 0.03) * 0.7) * glow;
    }
    gl_FragColor = vec4(clean(color * clear), 1.0);
  }
`;

const signVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const signFragment = /* glsl */ `
  ${air}
  uniform sampler2D uSign;
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vec4 ink = texture2D(uSign, vUv);
    if (ink.a < 0.02) discard;
    vec3 light = mix(vec3(2.5, 2.6, 2.55), vec3(0.25, 2.3, 2.4), ink.b);
    light *= 0.1; // lit, but calmer than the headline beside it
    gl_FragColor = vec4(haze(mix(vec3(0.002, 0.009, 0.011), light, ink.r), vWorld), ink.a);
  }
`;

// The film look: glow, contrast, grain, and mist where text needs a calm background.
const filmVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
// Light spreads softly in a lens: a small, blurred copy of the picture
const glowFragment = /* glsl */ `
  uniform sampler2D uCity;
  uniform vec2 uPixel;
  varying vec2 vUv;
  vec3 spread(float level) {
    vec2 s = uPixel * exp2(level) * 0.75;
    return (textureLod(uCity, vUv + s * vec2(1.0, 0.4), level).rgb + textureLod(uCity, vUv + s * vec2(-0.4, 1.0), level).rgb
      + textureLod(uCity, vUv + s * vec2(-1.0, -0.4), level).rgb + textureLod(uCity, vUv + s * vec2(0.4, -1.0), level).rgb) * 0.25;
  }
  void main() { gl_FragColor = vec4(spread(2.0) * 0.4 + spread(4.0) * 0.34 + spread(6.0) * 0.26, 1.0); }
`;
const filmFragment = /* glsl */ `
  uniform sampler2D uCity, uGlow;
  uniform vec3 uShallows;
  uniform vec2 uMist; // left, everywhere
  uniform float uReveal, uWide, uTime;
  uniform vec2 uPixel;
  varying vec2 vUv;
  void main() {
    vec3 color = textureLod(uCity, vUv, 0.0).rgb;
    // Bring back the crispness that smoothing takes away.
    vec3 around = textureLod(uCity, vUv + uPixel * 0.75, 0.0).rgb + textureLod(uCity, vUv - uPixel * 0.75, 0.0).rgb;
    color = clamp(color + (color - around * 0.5) * 0.35, color * 0.7, color * 1.35);
    vec3 glow = texture2D(uGlow, vUv).rgb;
    color = mix(color, glow, 0.075) + max(glow - 0.7, 0.0) * 0.12;
    color *= 1.5;
    color = clamp(color * (2.51 * color + 0.03) / (color * (2.43 * color + 0.59) + 0.14), 0.0, 1.0);
    color = mix(12.92 * color, 1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, color));
    color = mix(vec3(dot(color, vec3(0.3, 0.55, 0.15))), color, 1.0);
    vec2 c = vUv - 0.5;
    color *= 1.0 - dot(c, c) * 0.42;
    color += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.012;

    float left = uMist.x * (1.0 - smoothstep(0.34, 0.66, vUv.x));
    // On phones the text sits in the lower half instead.
    float low = uMist.x * (1.0 - smoothstep(0.42, 0.68, vUv.y));
    float mist = mix(low, left, uWide);
    mist = 1.0 - (1.0 - mist) * (1.0 - uMist.y);
    gl_FragColor = vec4(mix(uShallows, color, (1.0 - mist) * uReveal), 1.0);
  }
`;

/** Always the same city: the same seed gives the same streets on every visit. */
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const instanced = (base: THREE.BufferGeometry, attributes: Record<string, [number[], number]>) => {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = base.index;
  Object.entries(base.attributes).forEach(([name, value]) => geometry.setAttribute(name, value));
  Object.entries(attributes).forEach(([name, [values, size]]) => {
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(values), size));
    geometry.instanceCount = values.length / size;
  });
  return geometry;
};

/** Smooth curve through all stops that never swings past one of them. */
const follow = (stops: Stop[]): Shot => {
  const last = stops.length - 1;
  if (stops[0].top >= 0) return stops[0].shot;
  if (stops[last].top <= 0) return stops[last].shot;
  const i = stops.findIndex((stop) => stop.top > 0) - 1;
  const gap = (n: number) => Math.max(stops[n + 1].top - stops[n].top, 1);
  const long = gap(i);
  const t = -stops[i].top / long;
  const [t2, t3] = [t * t, t * t * t];
  return Object.fromEntries((Object.keys(stops[i].shot) as (keyof Shot)[]).map((key) => {
    const value = (n: number) => stops[n].shot[key];
    const steep = (n: number) => (value(n + 1) - value(n)) / gap(n);
    const slope = (n: number) => {
      if (n === 0) return steep(0);
      if (n === last) return steep(n - 1);
      const [a, b] = [steep(n - 1), steep(n)];
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    };
    return [key, (2 * t3 - 3 * t2 + 1) * value(i) + (t3 - 2 * t2 + t) * slope(i) * long
      + (3 * t2 - 2 * t3) * value(i + 1) + (t3 - t2) * slope(i + 1) * long];
  })) as unknown as Shot;
};
const smooth = THREE.MathUtils.smoothstep;

export function createCity({ renderer, journey, onReady, onFail }: CityOptions): City {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.08, 1000);
  const random = dice(548);

  const shared = {
    uTime: { value: 0 },
    uSky: { value: null as THREE.Texture | null },
    uGrain: { value: null as THREE.Texture | null },
    uRelief: { value: null as THREE.Texture | null },
    uSun: { value: new THREE.Vector3(0.62, 0.42, 0.66).normalize() },
    uSkyTop: { value: new THREE.Color() },
    uSkyLow: { value: new THREE.Color() },
    uSunColor: { value: new THREE.Color() },
    uLamp: { value: new THREE.Color() },
    uFrame: { value: new THREE.Color() },
    uBeacon: { value: new THREE.Color() },
    uRed: { value: new THREE.Color() },
    uPick: { value: new THREE.Vector2() },
    uHoles: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
    uUnproject: { value: new THREE.Matrix4() },
  };
  const made: { dispose(): void }[] = [];
  const add = (
    geometry: THREE.BufferGeometry, vertexShader: string, fragmentShader: string,
    options: THREE.ShaderMaterialParameters = {},
  ) => {
    const { uniforms, ...rest } = options;
    const material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, uniforms: { ...shared, ...uniforms }, ...rest,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    made.push(geometry, material);
    return mesh;
  };

  // Buildings: x, y, z, width, height, depth, floor height, seed, is tower, beacon or lamp
  const at: number[] = [], size: number[] = [], look: number[] = [];
  const build = (x: number, y: number, z: number, w: number, h: number, d: number, floor: number, tower = 0, beacon = 0) => {
    at.push(x, y, z);
    size.push(w, h, d);
    look.push(floor, random(), tower, beacon);
  };
  build(0, 0, 0, 54, 9.6, 54, 9.6, 1);      // lobby
  build(0, 9.6, 0, 22, 174, 40, 3.95, 1);   // spine that carries the sign
  build(0, 9.6, 0, 40, 138, 22, 3.95, 1);   // shoulders
  build(0, 9.6, 0, 34, 158, 34, 3.95, 1);   // main shaft
  build(0, 183.6, 0, 12, 5, 24, 5, 1);      // machine room
  build(0, 188.6, 0, 0.7, 24, 0.7, 60, 1);  // mast
  build(0, 212.6, 0, 1.4, 1.4, 1.4, 1, 1, 1);
  // Metal fins and ledges give the tower real depth when the camera passes close by.
  const fins = (width: number, from: number, to: number, face: number, sideways: boolean) => {
    const bays = Math.floor(width / 1.7 + 0.5);
    [-1, 1].forEach((side) => {
      for (let i = 0; i <= bays; i++) {
        const along = -width / 2 + (i * width) / bays;
        if (sideways) build(side * (face + 0.13), from, along, 0.3, to - from, 0.09, 60, 1);
        else build(along, from, side * (face + 0.13), 0.09, to - from, 0.3, 60, 1);
      }
      for (let y = from; y < to; y += 3.95) {
        if (sideways) build(side * (face + 0.06), y, 0, 0.16, 0.5, width, 60, 1);
        else build(0, y, side * (face + 0.06), width, 0.5, 0.16, 60, 1);
      }
    });
  };
  fins(22, 9.6, 183.6, 20, false);
  fins(22, 9.6, 147.6, 20, true);
  for (let ring = 2; ring <= SPREAD; ring++) { // nearest first, so hidden walls cost little
    for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue; // inside: the park around the tower, where the camera flies
      const room = PITCH - ROAD - 8;
      const split = random() < 0.55 ? 2 : 1;
      for (let a = 0; a < split; a++) {
        for (let b = 0; b < split; b++) {
          const part = room / split;
          const w = part * (0.72 + 0.2 * random());
          const d = part * (0.72 + 0.2 * random());
          const h = 16 + 88 * Math.pow(random(), 1.7) * (split === 1 ? 1.1 : 0.9);
          const x = i * PITCH + (a - (split - 1) / 2) * part;
          const z = j * PITCH + (b - (split - 1) / 2) * part;
          build(x, 0, z, w, h, d, 3.6 + random());
          const stepped = random() < 0.5;
          const roof = stepped ? h * 1.22 + 3 : h;
          if (stepped) build(x, h, z, w * 0.6, h * 0.22 + 3, d * 0.6, 3.6 + random());
          // Machines on the roofs, and red lights on the tall ones
          for (let n = 0; n < 3; n++) {
            build(x + (random() - 0.5) * w * 0.45, roof, z + (random() - 0.5) * d * 0.45,
              1.5 + random() * 3, 1 + random() * 1.8, 1.5 + random() * 3, 60);
          }
          if (h > 55) {
            build(x, roof, z, 0.3, 9, 0.3, 60);
            build(x, roof + 9, z, 0.7, 0.7, 0.7, 1, 0, 1);
          }
        }
      }
    }
  }
  // Street lamps
  const halos: number[] = [];
  for (let i = -2; i < 2; i++) {
    for (let along = -140; along <= 140; along += 22) {
      [-1, 1].forEach((side) => {
        const across = (i + 0.5) * PITCH + side * 8;
        const inner = across - side * 0.9;
        const onStreet = Math.abs(((along / PITCH) % 1 + 1) % 1 - 0.5) * PITCH < ROAD / 2 + 1;
        if (onStreet || Math.hypot(across - 46, along - 102) < 18) return; // not in front of the first shot
        build(across, 0, along, 0.14, 7, 0.14, 60);
        build(across, 6.95, along, 0.1, 0.06, 0.1, 60);
        build(across - side * 0.45, 6.98, along, 0.95, 0.07, 0.07, 60);
        build(inner, 6.9, along, 0.75, 0.09, 0.26, 1, 0, 2);
        halos.push(inner, 6.85, along, 2.6, along, 6.85, inner, 2.6);
        build(across, 0, along, 0.3, 0.7, 0.3, 60);
        build(along, 0, across, 0.3, 0.7, 0.3, 60);
        build(along, 6.98, across - side * 0.45, 0.07, 0.07, 0.95, 60);
        build(along, 0, across, 0.14, 7, 0.14, 60);
        build(along, 6.9, inner, 0.26, 0.09, 0.75, 1, 0, 2);
      });
    }
  }
  const block = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const city = instanced(block, { aAt: [at, 3], aSize: [size, 3], aLook: [look, 4] });
  const shape = add(city, buildingVertex, shapeFragment, { colorWrite: false });
  const outside = [
    add(city, buildingVertex, buildingFragment, { depthWrite: false, depthFunc: THREE.LessEqualDepth }),
    shape,
  ];

  const reach = PITCH * (SPREAD + 0.5) * 1.6;
  outside.push(add(new THREE.PlaneGeometry(reach * 2, reach * 2).rotateX(-Math.PI / 2), groundVertex, groundFragment));

  const trees: number[] = [];
  while (trees.length < 4 * 190) {
    const [x, z] = [(random() - 0.5) * 3 * PITCH, (random() - 0.5) * 3 * PITCH];
    const off = (v: number) => Math.abs(((v / PITCH) % 1 + 1) % 1 - 0.5) * PITCH;
    const nearRoad = Math.min(off(x), off(z)) < ROAD / 2 + 3;
    const turn = ((Math.atan2(x, z) * 180) / Math.PI + 360) % 360;
    const inShot = Math.hypot(x, z) < 125 && turn > 8 && turn < 112; // keeps the low camera's view open
    const onTheWay = Math.hypot(x, z) < 88 && (turn > 322 || turn < 20); // the flight down to the entrance
    if (Math.max(Math.abs(x), Math.abs(z)) < 32 || nearRoad || inShot || onTheWay) continue;
    trees.push(x, 6 + random() * 6, z, random());
  }
  const leaves = paintLeaves(random);
  outside.push(add(instanced(treeShape(random), { aTree: [trees, 4] }), treeVertex, treeFragment,
    { side: THREE.DoubleSide, uniforms: { uLeaves: { value: leaves } } }));

  const cars: number[] = [];
  for (let i = 0; i < 210; i++) {
    const street = (Math.floor(random() * 8) - 4 + 0.5) * PITCH;
    cars.push(street, random() * 2 * PITCH * SPREAD, (random() < 0.5 ? -1 : 1) * (9 + random() * 5), random());
  }
  // Parked along the kerbs, away from the crossings and the entrance
  for (let i = 0; i < 130; i++) {
    const street = (Math.floor(random() * 4) - 2 + 0.5) * PITCH;
    const s = (Math.floor(random() * 4) - 2) * PITCH + (Math.floor(random() * 6) - 2.5) * 6.4;
    if (Math.abs(street) < PITCH && Math.abs(s) < 40) continue;
    cars.push(street, s + PITCH * SPREAD, random() < 0.5 ? -0.1 : 0.1, random());
  }
  outside.push(add(instanced(carShape(), { aCar: [cars, 4] }), carVertex, carFragment));
  outside.forEach((mesh) => { mesh.renderOrder = 1; }); // after the furnished rooms

  // Light in the air
  const airy = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
  const square = new THREE.PlaneGeometry(2, 2);
  const beams = new THREE.BufferGeometry();
  const beamAt: number[] = [], beamPart: number[] = [], beamIndex: number[] = [];
  const beam = (part: number, side: number, corners: number[][]) => {
    const first = beamPart.length;
    corners.forEach(([x, y]) => { beamAt.push(x, y, side); beamPart.push(part); });
    beamIndex.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  beam(0, 0, [[-1, 0], [1, 0], [1, 1], [-1, 1]]);
  [1, 2].forEach((part) => [-1, 1].forEach((side) => beam(part, side, [[-1, -1], [1, -1], [1, 1], [-1, 1]])));
  beams.setAttribute("position", new THREE.Float32BufferAttribute(beamAt, 3));
  beams.setAttribute("aPart", new THREE.Float32BufferAttribute(beamPart, 1));
  beams.setIndex(beamIndex);
  const lights = [
    add(instanced(square, { aHalo: [halos, 4] }), haloVertex, haloFragment, airy),
    add(instanced(beams, { aCar: [cars, 4] }), beamVertex, beamFragment, { ...airy, side: THREE.DoubleSide }),
  ];
  lights.forEach((mesh) => { mesh.renderOrder = 3; });
  shape.renderOrder = 0.5;
  outside.push(...lights);

  const sky = add(new THREE.PlaneGeometry(2, 2), skyVertex, skyFragment, { depthWrite: false, depthFunc: THREE.LessEqualDepth });
  sky.renderOrder = 2; // last, so it only fills what the city leaves open

  const board = document.createElement("canvas");
  board.width = 2048;
  board.height = 384;
  const signTexture = new THREE.CanvasTexture(board);
  signTexture.anisotropy = 8;
  const paintSign = () => {
    const pen = board.getContext("2d")!;
    pen.clearRect(0, 0, board.width, board.height);
    // Red holds the light, blue the bolt's color; the dark board behind keeps it readable.
    pen.fillStyle = "black";
    pen.beginPath();
    pen.roundRect(0, 0, board.width, board.height, 60);
    pen.fill();
    pen.font = `800 270px ${css("--font-display")}`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillStyle = "#ff0000";
    pen.fillText("TalentFlow", board.width / 2 + 120, board.height / 2 + 14, board.width - 420);
    pen.fillStyle = "#ff00ff";
    pen.beginPath();
    [[250, 46], [118, 218], [214, 218], [184, 340], [318, 160], [222, 160]].forEach(([x, y]) => pen.lineTo(x, y));
    pen.fill();
    signTexture.needsUpdate = true;
  };
  paintSign();
  const letters = document.fonts.load(`800 270px ${css("--font-display")}`).then(paintSign, () => {}); // the signs in the rooms wait for it too
  const signShape = new THREE.PlaneGeometry(1, 1);
  // x, y, z, direction, width, 1 to run up the wall: on the tower's faces, its crown and above the doors
  [
    [0, 116, 20.6, 0, 84, 1], [20.6, 121, 0, 90, 21.4], [0, 174, -20.6, 180, 21.4], [-20.6, 140, 0, 270, 21.4],
    [11.4, 176.5, 0, 90, 34], [-11.4, 176.5, 0, 270, 34],
    [0, 6.6, 27.4, 0, 11], [27.4, 6.6, 0, 90, 14],
  ].forEach(([x, y, z, turn, width, upright = 0]) => {
    const sign = add(signShape, signVertex, signFragment, { transparent: true, uniforms: { uSign: { value: signTexture } } });
    sign.position.set(x, y, z);
    sign.rotation.set(0, THREE.MathUtils.degToRad(turn), (upright * Math.PI) / 2);
    sign.scale.set(width, (width * board.height) / board.width, 1);
    sign.renderOrder = 2;
  });

  // The city is drawn off screen first, so it can be filmed (and lightened on slow computers).
  const picture = (samples: number) => new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, samples, generateMipmaps: true, resolveDepthBuffer: false,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
  });
  const quick = picture(2); // while the page moves: drawn whole, every frame
  const fine = [picture(2), picture(2)]; // when it rests: sharper, drawn in bands over a few frames
  const film = {
    uCity: { value: quick.texture }, uGlow: { value: null as THREE.Texture | null },
    uShallows: { value: new THREE.Color() },
    uMist: { value: new THREE.Vector2() },
    uPixel: { value: new THREE.Vector2() },
    uTime: shared.uTime,
    uReveal: { value: 0 },
    uWide: { value: 1 },
  };
  const filmScene = new THREE.Scene();
  const filmCamera = new THREE.Camera();
  const filmShape = new THREE.PlaneGeometry(2, 2);
  const filmMaterial = new THREE.ShaderMaterial({
    uniforms: film, vertexShader: filmVertex, fragmentShader: filmFragment, depthTest: false, depthWrite: false,
  });
  const filmQuad = new THREE.Mesh(filmShape, filmMaterial);
  filmQuad.frustumCulled = false;
  filmScene.add(filmQuad);
  made.push(quick, ...fine, signTexture, filmShape, filmMaterial, leaves, block, square, beams);

  // Clouds drift slowly, so the sky is painted a few times a second instead of every frame.
  const skyTarget = new THREE.WebGLRenderTarget(1024, 384, { type: THREE.HalfFloatType, depthBuffer: false });
  skyTarget.texture.wrapS = THREE.RepeatWrapping;
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: { ...shared, uSky: { value: null } }, vertexShader: paintVertex, fragmentShader: paintFragment, depthTest: false, depthWrite: false,
  });
  const skyScene = new THREE.Scene();
  const skyQuad = new THREE.Mesh(filmShape, skyMaterial);
  skyQuad.frustumCulled = false;
  skyScene.add(skyQuad);
  made.push(skyTarget, skyMaterial);
  shared.uSky.value = skyTarget.texture;
  let skyAge = Infinity;
  const paintSky = () => {
    skyAge = 0;
    renderer.setRenderTarget(skyTarget);
    renderer.render(skyScene, filmCamera);
  };

  let offices: Offices | null = null;
  const nowhere = new THREE.Vector3(0, -1000, 0);
  /** Swaps the painted windows of a room for the furnished room itself. */
  const visit = (index: number, near: number, open: number, time: number) => {
    if (!offices) return;
    offices.visit(index, near, open, width >= 860, time);
    offices.holes.forEach(([low, high], i) => {
      shared.uHoles.value[i * 2].copy(i === index ? low : nowhere);
      shared.uHoles.value[i * 2 + 1].copy(i === index ? high : nowhere);
    });
  };

  let ready = false;
  let gone = false;
  let width = 1, height = 1;
  let quality = 1; // of the quick picture
  let bands = 2;   // frames the fine picture takes
  let band = 0;
  let back = 0;    // which fine picture is being drawn
  let glide: number | null = null; // where the camera is on the page, in pixels
  let late = 0, frames = 0;
  let best = 1; // the highest quality that has not been too slow
  let picked = 0;
  let moving = true;
  const lean = { x: 0, y: 0 };

  const glow = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const glowScene = new THREE.Scene();
  const glowMaterial = new THREE.ShaderMaterial({ vertexShader: paintVertex, fragmentShader: glowFragment, uniforms: { uCity: film.uCity, uPixel: film.uPixel }, depthTest: false, depthWrite: false });
  const glowQuad = new THREE.Mesh(filmShape, glowMaterial);
  glowQuad.frustumCulled = false;
  glowScene.add(glowQuad);
  made.push(glow, glowMaterial);
  film.uGlow.value = glow.texture;
  let empty = true; // a new size empties the pictures: the next one has to be drawn whole, at once
  let shown = false; // whether the glow belongs to the picture on show
  const show = (target: THREE.WebGLRenderTarget) => {
    shown = false;
    film.uCity.value = target.texture;
    film.uPixel.value.set(1 / target.width, 1 / target.height);
  };
  const setSize = () => {
    const screen = Math.min(window.devicePixelRatio, 2);
    const fit = (target: THREE.WebGLRenderTarget, density: number) =>
      target.setSize(Math.max(Math.round(width * density), 1), Math.max(Math.round(height * density), 1));
    fit(quick, screen * quality);
    fine.forEach((target) => fit(target, Math.min(screen * 1.25, 2)));
    glow.setSize(Math.max(Math.round(width / 5), 1), Math.max(Math.round(height / 5), 1));
    band = 0;
    empty = true;
    show(quick);
    renderer.domElement.dataset.quality = `${quality.toFixed(2)}, ${bands} bands`; // for checking
  };

  const aim = (shot: Shot, time: number) => {
    const wide = width >= 860;
    const angle = THREE.MathUtils.degToRad(shot.angle + (lean.x * 2.4 + Math.sin(time * 0.13) * 0.5) * shot.sway);
    const y = Math.max(shot.y + (lean.y * 2.5 + Math.sin(time * 0.17) * 0.5) * Math.min(shot.y / 40, 1) * shot.sway, 1.2);
    camera.position.set(Math.sin(angle) * shot.radius, y, Math.cos(angle) * shot.radius);
    camera.up.set(Math.sin(time * 0.11) * 0.006 * shot.sway, 1, 0);
    camera.lookAt(0, shot.look + lean.y * 1.5 * shot.sway, 0);
    camera.fov = shot.fov + (wide ? 0 : 10);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    // A shifted lens, as architecture photographers use: the picture moves without tilting.
    camera.projectionMatrix.elements[8] = wide ? -shot.shift : 0;
    camera.projectionMatrix.elements[9] = -shot.lift;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    shared.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    film.uWide.value = wide ? 1 : 0;
  };

  // From a place in an office to the screen, for the page elements on the computers
  const toClip = new THREE.Matrix4();
  const project = (angle: number, x: number, y: number, z: number, w = 1) => {
    const turn = THREE.MathUtils.degToRad(angle);
    return new THREE.Vector4(
      x * Math.cos(turn) + z * Math.sin(turn), y, z * Math.cos(turn) - x * Math.sin(turn), w,
    ).applyMatrix4(toClip);
  };
  const see = () => {
    toClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const wide = width >= 860;
    const size = wide ? SCREEN.wide : SCREEN.narrow;
    const page = pageSize(wide);
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(20)) * 10; // the cards' own camera
    const screens = OFFICES.map(({ angle, floor }) => {
      const y = floor + SCREEN.y;
      const corner = project(angle, -size.width / 2, y + size.height / 2, SCREEN.radius);
      const across = project(angle, size.width / page.width, 0, 0, 0);
      const down = project(angle, 0, -size.height / page.height, 0, 0);
      const pixels = ({ x, y: up, w }: THREE.Vector4) => {
        const by = Math.abs(corner.w) || 1;
        return [((x + w) * width) / 2 / by, ((w - up) * height) / 2 / by, 0, w / by];
      };
      const [u, v, tall] = wide ? [0.235, 0.0, 0.74] : [0, 0.27, 0.36];
      const middle = project(angle, u * size.width, y + v * size.height, SCREEN.radius);
      const above = project(angle, u * size.width, y + (v + tall / 2) * size.height, SCREEN.radius);
      return {
        matrix: `matrix3d(${[...pixels(across), ...pixels(down), 0, 0, 1, 0, ...pixels(corner)].map((n) => n.toFixed(8)).join(",")})`,
        distance: middle.w,
        icon: {
          x: (middle.x / middle.w) * halfHeight * camera.aspect,
          y: (middle.y / middle.w) * halfHeight,
          size: Math.abs(above.y / above.w - middle.y / middle.w) * halfHeight * 2,
        },
      };
    });
    const desk = project(0, 0, DESK.height + 0.04, DESK.back);
    return { width, height, screens, deskLine: Math.min(Math.max(((1 - desk.y / desk.w) / 2) * height, 0), height) };
  };

  const updateColors = () => {
    shared.uSkyTop.value.setStyle(css("--sky-top"));
    shared.uSkyLow.value.setStyle(css("--sky-low"));
    shared.uSunColor.value.setStyle(css("--sky-sun"));
    shared.uLamp.value.setStyle(css("--office-light"));
    shared.uFrame.value.setStyle(css("--office-frame"));
    shared.uBeacon.value.setStyle(css("--coral"));
    shared.uRed.value.setStyle(css("--window-red")).multiplyScalar(2.2);
    film.uShallows.value.setStyle(css("--shallows"), THREE.LinearSRGBColorSpace);
  };
  updateColors();

  aim(STILL, 0);
  // Prepared in small steps with room for a frame after each, so loading never freezes the page.
  // The graphics card gets the next step only when it has finished the last one: a long queue
  // would hold up everything else on the screen, however free the page itself is.
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const breathe = () => new Promise<void>((resolve) => {
    const step = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    const until = performance.now() + 500;
    gl.flush();
    const check = () => {
      const busy = !gone && step && performance.now() < until && gl.getSyncParameter(step, gl.SYNC_STATUS) === gl.UNSIGNALED;
      if (busy) { setTimeout(check, 2); return; }
      gl.deleteSync(step);
      resolve();
    };
    setTimeout(check);
  });
  const prepare = async () => {
    const studio = new RoomEnvironment(); // what shiny things reflect until the rooms are there
    made.push(studio);
    const building = journey && createOffices(
      renderer, scene, css("--font-display"), made, { scene: studio, ready: renderer.compileAsync(studio, camera) }, shared,
    );
    building?.next(); // the lamps
    // The graphics card prepares all of these side by side, while the rooms are being built.
    const outdoors: Promise<unknown>[] = [
      renderer.compileAsync(scene, camera),
      ...[filmScene, skyScene, glowScene].map((item) => renderer.compileAsync(item, filmCamera)),
      ...([[bakeGrain, shared.uGrain], [bakeRelief, shared.uRelief]] as const).map(async ([bake, uniform]) => {
        const target = await bake(renderer);
        if (gone) { target.dispose(); return; }
        made.push(target);
        uniform.value = target.texture;
      }),
    ];
    const indoors: Promise<unknown>[] = [];
    await letters;
    if (gone) return;
    if (building) { // without it the camera never goes inside
      while (!offices) {
        await breathe();
        if (gone) return;
        const start = performance.now();
        while (!offices && performance.now() - start < 9) {
          const step = building.next();
          if (step.done) offices = step.value;
          // Preparing the materials takes the graphics card longest, so it starts while the rooms
          // are still being built and goes on while their pictures are sent.
          const news = step.done ? step.value.group : step.value;
          if (news instanceof THREE.Object3D) indoors.push(renderer.compileAsync(news, camera, scene));
          else if (news) { await news; break; }
        }
      }
    }
    await Promise.all(outdoors);
    if (gone) return;
    if (offices) {
      const textures = new Set<THREE.Texture>();
      offices.group.traverse((item) => {
        const { map } = ((item as THREE.Mesh).material ?? {}) as THREE.MeshStandardMaterial;
        if (map) textures.add(map);
      });
      let waiting = 0; // pixels sent since the last pause
      for (const texture of textures) {
        renderer.initTexture(texture);
        const { width: across, height: down } = texture.image as HTMLCanvasElement;
        waiting += across * down;
        if (waiting < 700000) continue;
        waiting = 0;
        await breathe();
        if (gone) return;
      }
      await Promise.all(indoors);
      if (gone) return;
      // Draw every room once, very small, so entering one later causes no hiccup.
      const tiny = new THREE.WebGLRenderTarget(8, 8);
      made.push(tiny);
      for (let i = 0; i < offices.count; i++) {
        visit(i, 1, 0, 0);
        // A few things at a time; the last round has them all and draws the shadows.
        const things = offices.group.children[i].children;
        const shown = things.map((thing) => thing.visible);
        outside.forEach((mesh) => { mesh.visible = false; });
        const few = i === 0 ? 24 : Math.ceil(things.length / 2); // the first room prepares most materials
        for (let from = 0; from < things.length + few; from += few) {
          const all = from >= things.length;
          things.forEach((thing, n) => { thing.visible = shown[n] && (all || (n >= from && n < from + few)); });
          renderer.shadowMap.needsUpdate = all || from === 0;
          renderer.setRenderTarget(tiny);
          renderer.render(scene, camera);
          renderer.setRenderTarget(null);
          await breathe();
          if (gone) return;
        }
        // Everything in the room is lit by the room itself.
        offices.capture(i);
        await breathe();
        if (gone) return;
      }
    }
    paintSky();
    renderer.setRenderTarget(null);
    fine.forEach((target) => renderer.initRenderTarget(target));
    ready = true;
    if (!journey) film.uReveal.value = 1;
    await onReady();
  };
  prepare().catch((error) => {
    if (gone) return;
    console.error(error);
    onFail();
  });

  return {
    render(time, delta, pointer) {
      if (!ready) return;
      const ease = 1 - Math.exp(-delta * 2.5);
      lean.x += (pointer.x - lean.x) * ease;
      lean.y += (pointer.y - lean.y) * ease;
      shared.uPick.value.y += (picked - shared.uPick.value.y) * (delta === 0 ? 1 : 1 - Math.exp(-delta * 9));
      film.uReveal.value = delta === 0 ? 1 : Math.min(film.uReveal.value + delta / 0.9, 1);
      const resting = band > 0; // in the middle of a fine picture, everything holds still
      if (!resting) shared.uTime.value = time;

      // Too slow for this computer: draw fewer pixels, or over more frames, rather than stutter.
      const now = journey ? Math.abs(window.scrollY - (glide ?? Infinity)) > 1 : delta === 0;
      if (now !== moving) {
        late = frames = 0;
        // Try a sharper picture again, but only between two scrolls.
        if (!now && quality < best) {
          quality = Math.min(quality * 1.12, best);
          setSize();
        }
      }
      moving = now;
      if (delta > 0 && film.uReveal.value === 1) {
        if (delta > 0.021) late++;
        if (++frames === 40) {
          const slow = late > 14;
          if (moving && slow && quality > 0.6) {
            best = Math.max(best * 0.95, 0.7);
            quality = Math.max(quality * 0.86, 0.6);
            setSize();
          } else if (!moving && slow && bands < 4) {
            bands++;
            setSize();
          }
          late = frames = 0;
        }
      }

      let shot = STILL;
      if (journey) {
        const page = window.scrollY;
        // delta is 0 when motion is paused: follow the page directly.
        if (glide === null || delta === 0) glide = page;
        else glide += (page - glide) * (1 - Math.exp(-delta * 7));
        // After a jump to a far section, skip most of the flight.
        const far = height * 2.5;
        glide = Math.min(Math.max(glide, page - far), page + far);
        shot = follow(journey.stops(page - glide, readingDistance(width, height, width >= 860 ? 48 : 58)));
      }
      const whole = empty || moving || film.uReveal.value < 1 || delta === 0;
      if (whole) band = 0;
      empty = false;
      if (band === 0) aim(shot, time);
      // On phones the headline sits at the top, right in front of the tower.
      const headline = width >= 860 ? 0 : 0.5 * Math.max(1 - (glide ?? 0) / height, 0);
      film.uMist.value.set(shot.left, Math.max(shot.veil, headline));

      const nearest = !journey ? -1 : [...OFFICES.map((office) => office.angle), 360].findIndex((angle, i) =>
        Math.abs(shot.angle - angle) < 44 && shot.radius < (i === 3 ? 71 : 60) && (i < 3 || shot.y < 26));
      const front = nearest === 3 ? 27 : 20;
      visit(nearest, 1 - smooth(shot.radius, front + 4, front + 26), 1 - smooth(shot.radius, front + 2.5, front + 13), time);
      if (journey && glide !== null) journey.update(see(), window.scrollY - glide);

      if (++skyAge > 20 && band === 0) paintSky();
      // Deep inside a room nothing of the city can be seen.
      const indoors = nearest >= 0 && shot.radius < front - 0.6;
      outside.forEach((mesh) => { mesh.visible = !indoors; });
      sky.visible = !indoors;
      const target = whole ? quick : fine[back];
      const from = whole ? 0 : Math.round((band * target.height) / bands);
      const to = whole ? target.height : Math.round(((band + 1) * target.height) / bands);
      target.scissor.set(0, from, target.width, to - from);
      target.scissorTest = !whole;
      target.texture.generateMipmaps = whole || band === bands - 1;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      if (whole) show(quick);
      else if (++band >= bands) {
        band = 0;
        show(target);
        back = 1 - back;
      }
      if (!shown) {
        shown = true;
        renderer.setRenderTarget(glow);
        renderer.render(glowScene, filmCamera);
        renderer.setRenderTarget(null);
      }
      renderer.render(filmScene, filmCamera);
    },
    resize(w, h) {
      width = w;
      height = h;
      setSize();
    },
    highlight(field) {
      picked = field === null ? 0 : 1;
      if (field !== null) shared.uPick.value.x = field + 1;
    },
    dispose() {
      gone = true;
      made.forEach((item) => item.dispose());
    },
  };
}
