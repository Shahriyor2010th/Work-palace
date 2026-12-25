import * as THREE from "three";
import { pageSize, readingDistance, type Journey, type Shot, type Stop } from "./journey";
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
  onReady: () => void;
}

const STILL: Shot = { angle: 28, radius: 104, y: 60, look: 92, fov: 48, shift: 0.4, lift: 0, left: 0.8, veil: 0.1, sway: 0 };

const PITCH = 70; // meters from one street to the next
const ROAD = 14;
const SPREAD = 7; // blocks in each direction

const air = /* glsl */ `
  const float uNight = 1.0; // the city also knows daylight: 0.0 is a hazy morning
  uniform float uTime;
  uniform sampler2D uSky;
  uniform vec3 uSun, uSkyTop, uSkyLow, uSunColor, uLamp;

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
      mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float clouds(vec2 p) {
    float sum = 0.0, size = 0.5;
    for (int i = 0; i < 4; i++) {
      sum += noise(p) * size;
      p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
      size *= 0.5;
    }
    return sum;
  }
  // One broken pixel would spread through the glow, so none may leave a shader.
  vec3 clean(vec3 color) {
    if (!(color.r + color.g + color.b < 1e4)) return uSkyLow;
    return clamp(color, 0.0, 12.0);
  }
  vec3 horizon(vec3 dir) {
    float toSun = clamp(dot(dir.xz, normalize(uSun.xz)) / max(length(dir.xz), 1e-3), 0.0, 1.0);
    return uSkyLow + uSunColor * pow(toSun, 4.0) * mix(0.22, 0.05, uNight);
  }
  vec3 paintSky(vec3 dir) {
    float up = max(dir.y, 0.0);
    vec3 color = mix(horizon(dir), uSkyTop, pow(up, 0.6));
    float sun = max(dot(dir, uSun), 0.0);
    color += uSunColor * (pow(sun, 10.0) * 0.28 + pow(sun, 350.0) * 2.0) * (1.0 - uNight);
    if (up > 0.01) {
      vec2 p = dir.xz / (up + 0.16) * 1.15 + uTime * vec2(0.012, 0.005);
      float thick = smoothstep(0.42, 0.78, clouds(p));
      float shade = clouds(p + uSun.xz * 0.22);
      vec3 cloud = mix(mix(uSunColor, vec3(1.0), 0.5) * 1.1, mix(uSkyTop, uSkyLow, 0.55), shade);
      cloud = mix(cloud, uSkyLow * 1.5, uNight);
      color = mix(color, cloud, thick * smoothstep(0.02, 0.3, up) * 0.8);
    }
    return color;
  }
  // The painted sky, wrapped around the city
  vec3 sky(vec3 dir) {
    return textureLod(uSky, vec2(atan(dir.z, dir.x) / 6.28318 + 0.5, sqrt(clamp(dir.y, 0.0, 1.0))), 0.0).rgb;
  }
  // What the city around looks like in glass and on wet streets
  vec3 mirrored(vec3 dir) {
    vec3 color = sky(vec3(dir.x, abs(dir.y), dir.z));
    float turn = atan(dir.z, dir.x) * 9.0;
    float height = 0.03 + 0.2 * hash(vec2(floor(turn), 3.0));
    height = max(height, 0.02 + 0.13 * hash(vec2(floor(turn * 2.3), 9.0)));
    float built = 1.0 - smoothstep(height - 0.006, height + 0.006, abs(dir.y));
    vec2 at = vec2(turn * 14.0, dir.y * 90.0);
    float lit = step(0.72, hash(floor(at))) * uNight;
    vec3 wall = mix(uSkyLow, uSkyTop, 0.5) * mix(0.62, 0.7, uNight) + uLamp * lit * 0.05;
    return mix(color, wall, built * 0.8);
  }
  // Distance and low ground both dissolve into the morning (or night) haze.
  vec3 haze(vec3 color, vec3 world) {
    vec3 ray = world - cameraPosition;
    float far = length(ray) * mix(0.0013, 0.0018, uNight);
    float low = exp(-max(world.y, 0.0) * 0.02) * 0.4;
    far = far * far * (1.0 + 1.5 * far * far);
    return clean(mix(color, horizon(ray), 1.0 - exp(-far * (1.0 + low * 2.0))));
  }
`;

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
    vec2 at = dir.xz / (max(dir.y, 0.0) + 0.3) * 200.0;
    float luck = hash(floor(at));
    float star = smoothstep(0.22, 0.0, length(fract(at) - 0.5)) * step(0.996, luck) * fract(luck * 991.0);
    vec3 color = sky(dir);
    color += star * 0.9 * smoothstep(0.1, 0.5, dir.y) * (1.0 - smoothstep(0.03, 0.12, color.g));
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
  void main() {
    float turn = (vUv.x - 0.5) * 6.28318;
    float up = vUv.y * vUv.y;
    gl_FragColor = vec4(paintSky(vec3(vec2(cos(turn), sin(turn)) * sqrt(1.0 - up * up), up).xzy), 1.0);
  }
`;

const buildingVertex = /* glsl */ `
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

  // Real rooms behind the glass: the view ray is followed to a wall, floor or ceiling.
  vec3 room(vec2 at, vec3 ray, vec3 box, float seed, float detail) {
    vec2 id = floor(at / box.xy);
    vec3 from = vec3(at - id * box.xy, 0.0);
    float pick = hash(id + seed * 91.0);
    float tone = hash(id * 1.7 + seed * 37.0);
    float on = step(mix(0.35, 0.5, uNight), pick);
    vec3 lamp = mix(uLamp, vec3(0.86, 0.95, 1.0), step(0.68, tone) * 0.8);

    vec3 reach = (step(0.0, ray) * box - from) / (ray + vec3(1e-5) * sign(ray + 1e-6));
    float t = min(reach.x, min(reach.y, reach.z));
    vec3 hit = from + ray * t;
    vec3 color;
    if (t == reach.y) {
      if (ray.y > 0.0) { // ceiling with light panels
        vec2 cell = abs(fract(hit.xz / vec2(box.x * 0.5, 2.3)) - 0.5);
        color = vec3(0.62) + lamp * on * 2.6 * step(cell.x, 0.3) * step(cell.y, 0.13);
      } else {
        color = mix(vec3(0.16, 0.2, 0.21), vec3(0.34, 0.24, 0.16), tone);
      }
    } else if (t == reach.z) {
      color = mix(vec3(0.72, 0.68, 0.6), vec3(0.26, 0.46, 0.48), step(0.7, tone));
      vec2 wall = hit.xy / box.xy;
      color = mix(color, vec3(0.16, 0.13, 0.11), rect(wall, vec2(0.12, 0.0), vec2(0.27, 0.62)));       // door
      color = mix(color, vec3(0.9, 0.42, 0.3), rect(wall, vec2(0.48, 0.42), vec2(0.78, 0.7)) * 0.7); // picture
    } else {
      color = vec3(0.56, 0.53, 0.48);
    }
    color *= 1.0 - 0.07 * hit.z;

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
          float desk = rect(p, vec2(-1.1, 0.7), vec2(1.1, 0.78)) + rect(p, vec2(-1.0, 0.0), vec2(-0.93, 0.7))
            + rect(p, vec2(0.93, 0.0), vec2(1.0, 0.7));
          color = mix(color, vec3(0.3, 0.22, 0.15), min(desk, 1.0) * detail);
          float screen = rect(p, vec2(-0.72, 0.9), vec2(-0.02, 1.32));
          color = mix(color, vec3(0.3, 0.75, 0.8) * (0.7 + on), screen * detail);
          if (luck > 0.38) {
            bool stands = luck > 0.72;
            float walk = stands ? sin(uTime * 0.35 + luck * 40.0) * 1.1 : sin(uTime * 0.8 + luck * 30.0) * 0.03;
            vec2 b = p - vec2(stands ? walk : 0.42, stands ? 0.42 : 0.0);
            float person = 1.0 - smoothstep(0.12, 0.15, length((b - vec2(0.0, 1.28)) * vec2(1.0, 0.85)));
            vec2 torso = abs(b - vec2(0.0, 0.78)) - vec2(0.13, 0.22);
            person = max(person, 1.0 - smoothstep(0.08, 0.11, length(max(torso, 0.0))));
            if (stands) person = max(person, rect(b, vec2(-0.14, -0.42), vec2(0.14, 0.6)));
            vec3 shirt = mix(vec3(0.05, 0.15, 0.18), vec3(0.75, 0.25, 0.16), step(0.86, luck));
            color = mix(color, shirt, person * detail);
          }
        }
      }
    }
    vec3 dayLight = vec3(0.17) * (1.0 - uNight) * exp(-hit.z * 0.12);
    return color * (dayLight + lamp * on * mix(0.36, 0.5, uNight) * (1.25 - 0.13 * hit.z) + 0.015);
  }

  void main() {
    if (vLook.w > 0.5) {
      vec3 shine = vLook.w > 1.5 ? uLamp * 5.0 : uBeacon * (0.4 + 5.0 * pow(0.5 + 0.5 * sin(uTime * 2.2 + vLook.y * 6.0), 6.0));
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
    bool sideX = abs(n.x) > 0.5;
    float width = sideX ? vSize.z : vSize.x;
    vec2 at = vec2(sideX ? vLocal.z : vLocal.x, vLocal.y);
    float bay = width / max(floor(width / mix(3.2, 1.7, hero) + 0.5), 1.0);
    vec2 cell = at / vec2(bay, vLook.x);
    vec2 grid = vLocal.xz / 4.0;
    // Measured before any branch, so that the branches below can really skip work
    vec2 pixel = fwidth(cell);
    vec2 gridPixel = fwidth(grid);
    vec3 view = normalize(vWorld - cameraPosition);
    float sun = max(dot(n, uSun), 0.0);
    float close = exp(-vWorld.y * 0.12); // darker where walls meet the street
    vec3 ambient = mix(uSkyLow, uSkyTop, 0.5) * 0.9 + uLamp * close * uNight * 0.3;
    vec3 light = ambient + uSunColor * sun * mix(1.25, 0.04, uNight);
    vec3 tint = mix(uFrame, uFrame * mix(vec3(0.72, 0.84, 0.86), vec3(1.0, 0.86, 0.72), vLook.y), 1.0 - hero);
    vec3 color;

    if (abs(n.y) > 0.5) {
      float joint = max(stripe(grid.x, 0.03, gridPixel.x), stripe(grid.y, 0.03, gridPixel.y));
      color = tint * 0.72 * light * (1.0 - joint * 0.3);
    } else {
      float tall = vLook.x;
      // Neighbours come as glass towers, buildings in bands, and stone with single windows.
      float kind = hash(vec2(vLook.y * 77.0, 4.0));
      float stone = (1.0 - hero) * step(0.62, kind);
      float bands = (1.0 - hero) * step(0.32, kind) * (1.0 - stone);
      float solid = vLook.x > 50.0 || vLook.x < 0.1 ? 1.0 : 0.0; // masts, fins and machines
      float bars = stripe(cell.x + 0.03, 0.06 + 0.4 * stone, pixel.x);
      float slab = stripe(cell.y + 0.02, mix(0.2 + 0.25 * bands + 0.2 * stone, 0.15, hero), pixel.y);
      float rail = stripe(cell.y - 0.74, 0.016, pixel.y) * hero;
      float frame = max(1.0 - (1.0 - bars) * (1.0 - slab) * (1.0 - rail), solid);

      color = tint * light;
      if (frame < 0.98) {
      // Every pane sits a hair off true, which is what breaks up reflections in real glass.
      vec2 pane = floor(cell);
      vec2 off = (vec2(hash(pane + vLook.y * 50.0), hash(pane * 1.3 + 8.0)) - 0.5) * 0.022;
      off *= 1.0 - smoothstep(0.3, 1.2, max(pixel.x, pixel.y));
      vec3 normal = normalize(n + (sideX ? vec3(0.0, off.x, off.y) : vec3(off.y, off.x, 0.0)));
      vec3 bounce = reflect(view, normal);
      float facing = clamp(-dot(view, normal), 0.0, 1.0);
      float mirror = mix(0.34, 0.1, uNight) + 0.66 * pow(1.0 - facing, 5.0);

      vec3 ray = vec3(sideX ? view.z : view.x, view.y, max(-dot(view, n), 0.002));
      vec3 box = vec3(bay * mix(2.0, 3.0, hero), tall, 6.5);
      float detail = hero * (1.0 - smoothstep(0.03, 0.16, pixel.x));
      float blur = smoothstep(0.35, 1.5, max(pixel.x, pixel.y));
      vec3 inside = blur < 0.99 ? room(at, ray, box, vLook.y, detail) : vec3(0.0);
      // Too far to tell rooms apart: settle on their average instead of shimmering.
      vec3 average = mix(vec3(0.07, 0.09, 0.095), uLamp * 0.3, uNight * 0.9);
      inside = mix(inside, average, blur);
      vec3 glass = inside * vec3(0.8, 0.95, 0.95) * (1.0 - mirror) + mirrored(bounce) * mirror * mix(vec3(0.4, 0.62, 0.72), vec3(1.15), uNight);
      float blind = hash(pane + 40.0 + vLook.y * 9.0);
      float drop = step(0.8, blind) * step(1.0 - (blind - 0.8) * 3.0, fract(cell.y))
        * (1.0 - smoothstep(0.3, 1.0, pixel.y));
      glass = mix(glass, vec3(0.72, 0.68, 0.6) * (light * 0.7 + uLamp * uNight * 0.12), drop * 0.85);

      // Hovering a field of work turns on red light in some of the offices.
      vec2 office = floor(cell / vec2(2.0, 1.0));
      float chosen = hero * uPick.y * step(0.8, hash(office + uPick.x * 13.7)) * step(12.0, vWorld.y);
      glass = mix(glass, uRed * (0.75 + 1.5 * dot(inside, vec3(0.333)) + 0.4 * sin(uTime * 2.0 + office.y)), chosen * 0.9);

      // Mullions stand proud of the glass and throw a thin line of shade beside them.
      float shade = stripe(cell.x + 0.03 - 0.06, 0.05, pixel.x) * 0.35 * hero;
      float gleam = pow(max(dot(reflect(view, n), uSun), 0.0), 60.0) * (1.0 - uNight);
      color = mix(glass * (1.0 - shade), tint * light, frame) + uSunColor * gleam * 0.8;
      }
    }
    // A line of light along the roof edges of some buildings
    float edge = step(abs(n.y), 0.5) * step(vSize.y - 0.5, vLocal.y) * step(0.7, fract(vLook.y * 9.0)) * step(8.0, vSize.y);
    color += mix(uLamp, uSkyLow * 9.0, step(0.85, fract(vLook.y * 9.0))) * edge * 1.6;
    color *= 1.0 - close * 0.25 * (1.0 - uNight);
    gl_FragColor = vec4(haze(color, vWorld), 1.0);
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
    vec2 street = abs(fract(p / ${PITCH.toFixed(1)}) - 0.5) * ${PITCH.toFixed(1)}; // meters from a street's middle
    float edge = max(fwidth(p.x) + fwidth(p.y), 0.02);
    float road = 1.0 - smoothstep(-edge, edge, min(street.x, street.y) - ${(ROAD / 2).toFixed(1)});
    vec2 block = floor(p / ${PITCH.toFixed(1)} + 0.5);
    float park = step(max(abs(block.x), abs(block.y)), 1.0) * step(0.5, max(abs(block.x), abs(block.y)));

    vec2 paver = abs(fract(p / 2.0) - 0.5);
    float joint = smoothstep(0.47, 0.49, max(paver.x, paver.y)) * (1.0 - smoothstep(0.2, 1.2, edge));
    vec3 stone = vec3(0.62, 0.58, 0.5) * (1.0 - 0.18 * joint) * (0.92 + 0.16 * hash(floor(p / 2.0)));
    vec2 path = abs(fract((p + 0.5 * ${PITCH.toFixed(1)}) / ${PITCH.toFixed(1)}) - 0.5) * ${PITCH.toFixed(1)};
    float lawn = park * smoothstep(3.0, 3.4, min(path.x, path.y)) * smoothstep(11.0, 11.6, min(street.x, street.y));
    vec3 grass = mix(vec3(0.16, 0.27, 0.13), vec3(0.24, 0.35, 0.17), noise(p * 0.35)) * (0.85 + 0.3 * noise(p * 3.0));
    vec3 color = mix(stone, grass, lawn);

    vec3 tar = vec3(0.13, 0.14, 0.145) * (0.9 + 0.2 * noise(p * 4.0));
    float along = street.x < street.y ? p.y : p.x;
    float line = (1.0 - smoothstep(0.08, 0.08 + edge, min(street.x, street.y))) * step(0.5, fract(along / 6.0));
    tar = mix(tar, vec3(0.75), line * 0.8 * step(9.0, max(street.x, street.y)));
    // Zebra crossings where streets meet
    float across = max(street.x, street.y);
    float zebra = step(8.2, across) * step(across, 11.4) * step(min(street.x, street.y), 6.2)
      * smoothstep(0.24, 0.26, abs(fract((street.x < street.y ? p.x : p.y) / 1.3) - 0.5));
    tar = mix(tar, vec3(0.7), zebra * (1.0 - smoothstep(0.3, 1.2, edge)));
    color = mix(color, tar, road);

    // Shade at the foot of the tower and pools of light under the street lamps
    float foot = max(abs(p.x), abs(p.y)) - 27.0;
    color *= 1.0 - 0.45 * exp(-max(foot, 0.0) * 0.18);
    float lamps = exp(-pow(length(vec2(min(street.x, street.y) - 8.0, (fract(along / 22.0) - 0.5) * 22.0)) * 0.16, 2.0));
    vec3 light = mix(uSkyLow, uSkyTop, 0.35) * 0.6 + uSunColor * max(uSun.y, 0.0) * mix(1.1, 0.03, uNight)
      + uLamp * uNight * (lamps * 0.9 + 0.7 * exp(-max(foot, 0.0) * 0.09));
    color *= light;

    vec3 view = normalize(vWorld - cameraPosition);
    float shine = pow(1.0 - clamp(-view.y, 0.0, 1.0), 6.0) * mix(0.3, 0.75, road) * (0.45 + 0.9 * smoothstep(0.35, 0.7, noise(p * 0.22)));
    vec3 ripple = normalize(vec3((noise(p * 2.3) - 0.5) * 0.05, 1.0, (noise(p * 2.3 + 9.0) - 0.5) * 0.05));
    color = mix(color, mirrored(reflect(view, ripple)) * 2.0, min(shine, 1.0));
    gl_FragColor = vec4(haze(color, vWorld), 1.0);
  }
`;

const treeVertex = /* glsl */ `
  uniform float uTime;
  attribute vec4 aTree; // x, height, z, seed
  varying vec3 vWorld, vBump;
  varying float vTone;
  void main() {
    bool trunk = position.y < -1.5;
    vec3 p = trunk ? vec3(position.x * 0.5, position.y + 10.0, position.z * 0.5) : position;
    vBump = trunk ? vec3(0.0) : normalize(position);
    float lump = trunk ? 0.0 : 0.16 * sin(p.x * 5.0 + aTree.w * 40.0) * sin(p.y * 6.0) * sin(p.z * 5.0 + aTree.w * 9.0);
    p *= trunk ? 1.0 : 1.0 + lump;
    float size = aTree.y;
    vec3 at = trunk ? vec3(p.x, (p.y - 1.0) * size, p.z) : vec3(p.x * size * 0.42, size * 0.68 + p.y * size * 0.4, p.z * size * 0.42);
    at.xz += sin(uTime * vec2(0.9, 0.7) + aTree.w * 30.0 + at.y * 0.3) * 0.02 * at.y;
    vTone = trunk ? -1.0 : aTree.w;
    vWorld = vec3(aTree.x, 0.0, aTree.z) + at;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;
const treeFragment = /* glsl */ `
  ${air}
  varying vec3 vWorld, vBump;
  varying float vTone;
  void main() {
    float leaves = noise(vWorld.xz * 3.1 + vWorld.y * 2.3) * 0.6 + noise(vWorld.xy * 7.0 + vWorld.z * 5.0) * 0.4;
    vec3 n = normalize(vBump + (leaves - 0.5) * 0.9);
    vec3 color = vTone < 0.0 ? vec3(0.14, 0.1, 0.07) : mix(vec3(0.1, 0.21, 0.1), vec3(0.27, 0.36, 0.14), vTone) * (0.55 + 0.9 * leaves);
    float sun = max(dot(n, uSun) * 0.6 + 0.4, 0.0);
    color *= mix(uSkyLow, uSkyTop, 0.4) * 0.5 + uSunColor * sun * mix(1.1, 0.03, uNight) + uLamp * uNight * 0.12;
    gl_FragColor = vec4(haze(color, vWorld), 1.0);
  }
`;

const carVertex = /* glsl */ `
  uniform float uTime;
  attribute vec4 aCar; // street, start, speed (its sign is the direction), seed
  varying vec3 vWorld, vNormal3;
  varying float vFront, vSeed;
  void main() {
    float reach = ${(PITCH * SPREAD).toFixed(1)};
    float way = sign(aCar.z);
    float s = mod(aCar.y + uTime * aCar.z, reach * 2.0) - reach;
    vec3 p = position * vec3(1.8, 1.3, 4.4);
    p.xz *= 1.0 - step(0.9, p.y) * vec2(0.16, 0.42);
    p.y += 0.3;
    bool across = aCar.w > 0.5;
    vec3 at = vec3(aCar.x + way * 3.2, 0.0, s) + vec3(p.x, p.y, p.z);
    vFront = normal.z * way;
    vNormal3 = normal;
    if (across) { at = at.zyx; vNormal3 = normal.zyx; }
    vSeed = fract(aCar.w * 7.31 + aCar.y);
    vWorld = at;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }
`;
const carFragment = /* glsl */ `
  ${air}
  uniform vec3 uBeacon;
  varying vec3 vWorld, vNormal3;
  varying float vFront, vSeed;
  void main() {
    vec3 paint = vSeed < 0.35 ? vec3(0.75) : vSeed < 0.6 ? vec3(0.06, 0.08, 0.09) : vSeed < 0.8 ? vec3(0.03, 0.3, 0.33) : vec3(0.5, 0.1, 0.06);
    paint = mix(paint, vec3(0.05, 0.07, 0.08), step(1.0, vWorld.y) * step(abs(vNormal3.y), 0.5));
    vec3 color = paint * (mix(uSkyLow, uSkyTop, 0.4) * 0.6 + uSunColor * max(dot(vNormal3, uSun), 0.0) * mix(1.0, 0.02, uNight));
    float lamps = step(vWorld.y, 0.95) * step(0.55, vWorld.y);
    color += lamps * (step(0.5, vFront) * vec3(3.4, 3.1, 2.5) + step(vFront, -0.5) * uBeacon * 2.0) * mix(0.15, 1.0, uNight);
    gl_FragColor = vec4(haze(color, vWorld), 1.0);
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
    light *= 0.17; // lit, but calmer than the headline beside it
    gl_FragColor = vec4(haze(mix(vec3(0.004, 0.018, 0.022), light, ink.r), vWorld), ink.a);
  }
`;

// The film look: glow, contrast, grain, and mist where text needs a calm background.
const filmVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const filmFragment = /* glsl */ `
  uniform sampler2D uCity;
  uniform vec3 uShallows;
  uniform vec2 uMist; // left, everywhere
  const float uNight = 1.0;
  uniform float uReveal, uWide, uTime;
  uniform vec2 uPixel;
  varying vec2 vUv;
  void main() {
    vec3 color = textureLod(uCity, vUv, 0.0).rgb;
    // Bring back the crispness that smoothing takes away.
    vec3 around = textureLod(uCity, vUv + uPixel * 0.75, 0.0).rgb + textureLod(uCity, vUv - uPixel * 0.75, 0.0).rgb;
    vec3 crisp = clamp(color + (color - around * 0.5) * 0.55, color * 0.6, color * 1.5);
    vec3 glow = textureLod(uCity, vUv, 3.0).rgb * 0.55 + textureLod(uCity, vUv, 5.0).rgb * 0.45;
    color = mix(crisp, max(crisp, glow), 0.06) + max(glow - 0.9, 0.0) * 0.25 + glow * uNight * 0.15;
    color *= mix(1.12, 1.3, uNight);
    color = clamp(color * (2.51 * color + 0.03) / (color * (2.43 * color + 0.59) + 0.14), 0.0, 1.0);
    color = mix(12.92 * color, 1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, color));
    color = mix(color, color * color * (3.0 - 2.0 * color), 0.35);
    color = mix(vec3(dot(color, vec3(0.3, 0.55, 0.15))), color, 0.9);
    vec2 c = vUv - 0.5;
    color *= 1.0 - dot(c, c) * mix(0.12, 0.5, uNight);
    color += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.005;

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

export function createCity({ renderer, journey, onReady }: CityOptions): City {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.08, 1000);
  const random = dice(548);

  const shared = {
    uTime: { value: 0 },
    uSky: { value: null as THREE.Texture | null },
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
  for (let i = -2; i < 2; i++) {
    for (let along = -140; along <= 140; along += 22) {
      [-1, 1].forEach((side) => {
        const across = (i + 0.5) * PITCH + side * 8;
        const inner = across - side * 0.9;
        const onStreet = Math.abs(((along / PITCH) % 1 + 1) % 1 - 0.5) * PITCH < ROAD / 2 + 1;
        if (onStreet || Math.hypot(across - 46, along - 102) < 18) return; // not in front of the first shot
        build(across, 0, along, 0.14, 7, 0.14, 60);
        build(inner, 6.9, along, 1.2, 0.12, 0.3, 1, 0, 2);
        build(along, 0, across, 0.14, 7, 0.14, 60);
        build(along, 6.9, inner, 0.3, 0.12, 1.2, 1, 0, 2);
      });
    }
  }
  const block = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const outside = [
    add(instanced(block, { aAt: [at, 3], aSize: [size, 3], aLook: [look, 4] }), buildingVertex, buildingFragment),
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
    if (Math.max(Math.abs(x), Math.abs(z)) < 32 || nearRoad || inShot) continue;
    trees.push(x, 6 + random() * 6, z, random());
  }
  const crown = new THREE.IcosahedronGeometry(1, 4);
  const trunk = new THREE.BoxGeometry(0.7, 1, 0.7).toNonIndexed().translate(0, -8.5, 0);
  const treeShape = new THREE.BufferGeometry();
  treeShape.setAttribute("position", new THREE.Float32BufferAttribute([
    ...crown.getAttribute("position").array, ...trunk.getAttribute("position").array,
  ], 3));
  outside.push(add(instanced(treeShape, { aTree: [trees, 4] }), treeVertex, treeFragment));

  const cars: number[] = [];
  for (let i = 0; i < 260; i++) {
    const street = (Math.floor(random() * 8) - 4 + 0.5) * PITCH;
    cars.push(street, random() * 2 * PITCH * SPREAD, (random() < 0.5 ? -1 : 1) * (9 + random() * 5), random());
  }
  outside.push(add(instanced(block, { aCar: [cars, 4] }), carVertex, carFragment));
  outside.forEach((mesh) => { mesh.renderOrder = 1; }); // after the furnished rooms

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
  document.fonts?.load(`800 270px ${css("--font-display")}`).then(paintSign, () => {});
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
    uCity: { value: quick.texture },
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
  made.push(quick, ...fine, signTexture, filmShape, filmMaterial, crown, trunk, block);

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

  const show = (target: THREE.WebGLRenderTarget) => {
    film.uCity.value = target.texture;
    film.uPixel.value.set(1 / target.width, 1 / target.height);
  };
  const setSize = () => {
    const screen = Math.min(window.devicePixelRatio, 2);
    const fit = (target: THREE.WebGLRenderTarget, density: number) =>
      target.setSize(Math.max(Math.round(width * density), 1), Math.max(Math.round(height * density), 1));
    fit(quick, screen * quality);
    fine.forEach((target) => fit(target, Math.min(screen * 1.25, 2)));
    band = 0;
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
    const outdoors = [renderer.compileAsync(scene, camera), renderer.compileAsync(filmScene, filmCamera), renderer.compileAsync(skyScene, filmCamera)];
    if (journey) { // without it the camera never goes inside
      const building = createOffices(renderer, scene, css("--font-display"), made);
      while (!offices) {
        await breathe();
        if (gone) return;
        const start = performance.now();
        while (!offices && performance.now() - start < 9) {
          const step = building.next();
          if (step.done) offices = step.value;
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
          await renderer.compileAsync(scene, camera);
          if (gone) return;
          renderer.shadowMap.needsUpdate = all || from === 0;
          renderer.setRenderTarget(tiny);
          renderer.render(scene, camera);
          renderer.setRenderTarget(null);
          await breathe();
          if (gone) return;
        }
      }
    }
    paintSky();
    renderer.setRenderTarget(null);
    fine.forEach((target) => renderer.initRenderTarget(target));
    ready = true;
    if (!journey) film.uReveal.value = 1;
    onReady();
  };
  prepare();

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
      const whole = moving || film.uReveal.value < 1 || delta === 0;
      if (whole) band = 0;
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
