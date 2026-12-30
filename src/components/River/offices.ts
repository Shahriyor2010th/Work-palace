import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// The furnished rooms inside the tower. Each is built around its own origin: x runs to the
// right, z towards the window (meters from the tower's center), and the floor is at y = 0.

const FLOOR = 3.95; // one floor of the tower
const LOBBY = 9.6;
const floorAt = (n: number) => LOBBY + n * FLOOR + 0.55;

/** One office per job, each on another side of the tower. */
export const OFFICES = [
  { angle: 90, floor: floorAt(22) },
  { angle: 180, floor: floorAt(27) },
  { angle: 270, floor: floorAt(18) },
];
export const SCREEN = {
  radius: 14.6,
  y: 1.27,
  wide: { width: 0.92, height: 0.58 },
  narrow: { width: 0.42, height: 0.66 },
};
export const DESK = { back: 15.1, height: 1.14, camera: 20.2 };

const ROOM = { width: 8.46, height: 3.36, back: 13, front: 20 };
const HALL = { width: 22, height: 9, back: 9.5, front: 27 };

export interface Offices {
  group: THREE.Group;
  /** Boxes to cut out of the tower, as [min, max] pairs: offices first, then the lobby. */
  holes: [THREE.Vector3, THREE.Vector3][];
  /** Shows the room the camera is near, turns on its lights and opens its window. */
  visit(room: number, near: number, open: number, wide: boolean, time: number): void;
  /** Photographs a room from its middle; the picture then lights the room and shines back from its surfaces. */
  capture(room: number): void;
  readonly count: number;
}

type Paint = (pen: CanvasRenderingContext2D, width: number, height: number) => void;

/** Lights a surface with the picture of the room around it, and gives it the grain of a real material. */
const roomShader = (
  shader: { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> }, room: Record<string, { value: unknown }>,
) => {
  Object.assign(shader.uniforms, room);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vRoomAt;")
    .replace("#include <project_vertex>", `#include <project_vertex>
      vec4 roomAt = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        roomAt = instanceMatrix * roomAt;
      #endif
      vRoomAt = (modelMatrix * roomAt).xyz;`);
  const light = THREE.ShaderChunk.envmap_physical_pars_fragment
    .replaceAll("textureLod( envMap,", "textureLod( uRoomEnv,")
    .replace("envMapRotation * worldNormal", "envMapRotation * mix(worldNormal, roomRay(worldNormal), 0.5)")
    .replace("envMapRotation * reflectVec", "envMapRotation * roomRay(reflectVec)");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>
      varying vec3 vRoomAt;
      uniform samplerCube uRoomEnv;
      uniform sampler2D uGrain, uRelief;
      uniform vec3 uRoomLow, uRoomHigh, uRoomEye;
      // Where a ray meets the walls, as seen from the point the picture was taken
      vec3 roomRay(vec3 ray) {
        vec3 at = clamp(vRoomAt, uRoomLow + 0.02, uRoomHigh - 0.02);
        vec3 far = (mix(uRoomLow, uRoomHigh, step(0.0, ray)) - at) / (ray + vec3(1e-5) * (step(0.0, ray) * 2.0 - 1.0));
        return normalize(at + ray * min(far.x, min(far.y, far.z)) - uRoomEye);
      }
      vec2 roomSkin(vec3 n) {
        vec3 a = abs(n);
        return a.y > max(a.x, a.z) ? vRoomAt.xz : a.x > a.z ? vRoomAt.zy : vRoomAt.xy;
      }`)
    .replace("#include <envmap_physical_pars_fragment>", light)
    .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
      vec3 roomSide = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz);
      vec2 skin = roomSkin(roomSide);
      vec4 roomGrain = texture2D(uGrain, skin / 2.3);
      diffuseColor.rgb *= (0.97 + 0.06 * roomGrain.r);
      roughnessFactor = clamp(roughnessFactor * (0.96 + 0.08 * roomGrain.r), 0.04, 1.0);`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      {
        vec2 dent = (texture2D(uRelief, skin / 0.7).rg - 0.5) * 0.16 * roughnessFactor * roughnessFactor;
        normal = normalize(normal + (viewMatrix * vec4(dent.x, dent.y, dent.x - dent.y, 0.0)).xyz);
      }`)
    .replace("#include <opaque_fragment>", `{ // less light reaches the corners of a room
        vec3 low = 1.0 - 0.45 * exp(-max(vRoomAt - uRoomLow, 0.0) * 3.0) * (1.0 - abs(roomSide));
        vec3 high = 1.0 - 0.3 * exp(-max(uRoomHigh - vRoomAt, 0.0) * 3.0) * (1.0 - abs(roomSide));
        outgoingLight *= low.x * low.y * low.z * high.x * high.y * high.z;
        // As in the city: one broken pixel would spread through the glow.
        if (!(outgoingLight.r + outgoingLight.g + outgoingLight.b < 1e4)) outgoingLight = vec3(0.0);
      }
      #include <opaque_fragment>`);
};

/**
 * Builds the rooms in small steps: every `yield` is a moment for the browser to draw a frame,
 * so the page never freezes while they are made. Whatever comes with a `yield`
 * is a promise to wait for, or things whose new materials can already be prepared. Everything to clean up later goes into `trash`.
 */
export function* createOffices(
  renderer: THREE.WebGLRenderer, scene: THREE.Scene, fontFamily: string, trash: { dispose(): void }[],
  studio: { scene: THREE.Scene; ready: Promise<unknown> },
  grain: { uGrain: { value: THREE.Texture | null }; uRelief: { value: THREE.Texture | null } },
): Generator<THREE.Object3D | Promise<unknown> | void, Offices> {
  const keep = <T extends { dispose(): void }>(item: T) => { trash.push(item); return item; };

  // One set of lamps follows the camera from room to room. It comes before anything else: lamps
  // change how every material is prepared, the city's too, and preparing them twice takes seconds.
  const lamps = new THREE.Group();
  scene.add(lamps);
  const key = new THREE.SpotLight("#ffffff", 0, 0, 1, 1, 2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 7;
  const warm = new THREE.PointLight("#ffffff", 0, 0, 2);
  const cool = new THREE.PointLight("#ffffff", 0, 0, 2);
  lamps.add(key, key.target, warm, cool);
  trash.push(key, warm, cool);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  yield;

  const around = {
    uRoomEnv: { value: null as THREE.Texture | null },
    uRoomLow: { value: new THREE.Vector3() },
    uRoomHigh: { value: new THREE.Vector3() },
    uRoomEye: { value: new THREE.Vector3() },
    uGrain: grain.uGrain,
    uRelief: grain.uRelief,
  };
  const inRoom = (shader: THREE.WebGLProgramParametersWithUniforms) => roomShader(shader, around);
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  const paint = (width: number, height: number, draw: Paint, repeat?: [number, number]) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext("2d")!, width, height);
    const texture = keep(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    if (repeat) {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(...repeat);
    }
    return texture;
  };
  const material = (color: string, roughness = 0.6, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const made = keep(new THREE.MeshStandardMaterial({ color, roughness, ...extra }));
    made.onBeforeCompile = inRoom;
    return made;
  };
  /** A material whose painted picture is felt as well as seen: dark lines lie deeper. */
  const relief = (map: THREE.Texture, roughness: number, depth: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
    material("#ffffff", roughness, { map, bumpMap: map, bumpScale: depth, ...extra });
  const glow = (color: string, strength: number) =>
    keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) }));
  const picture = (width: number, height: number, draw: Paint, strength = 1) =>
    keep(new THREE.MeshBasicMaterial({
      map: paint(width, height, draw), transparent: true, color: new THREE.Color(strength, strength, strength),
    }));

  // Surfaces, painted once
  const wood = (base: string, dark: string, repeat: [number, number]) => paint(512, 512, (pen, w, h) => {
    pen.fillStyle = base;
    pen.fillRect(0, 0, w, h);
    pen.strokeStyle = dark;
    for (let i = 0; i < 230; i++) {
      const y = random() * h;
      const bend = (random() - 0.5) * 16;
      pen.globalAlpha = 0.05 + random() * 0.2;
      pen.lineWidth = 0.5 + random() * 2;
      pen.beginPath();
      pen.moveTo(0, y);
      pen.bezierCurveTo(w * 0.3, y + bend, w * 0.7, y - bend, w, y);
      pen.stroke();
    }
  }, repeat);
  const boards = (base: string, dark: string, repeat: [number, number]) => paint(1024, 1024, (pen, w, h) => {
    const rows = 8;
    for (let row = 0; row < rows; row++) {
      for (let part = -1; part < 2; part++) {
        const x = part * w * 0.5 + ((row * 0.37) % 0.5) * w;
        pen.fillStyle = base;
        pen.globalAlpha = 1;
        pen.fillRect(x, (row * h) / rows, w * 0.5, h / rows);
        pen.fillStyle = dark;
        pen.globalAlpha = random() * 0.35;
        pen.fillRect(x, (row * h) / rows, w * 0.5, h / rows);
        pen.strokeStyle = dark;
        for (let i = 0; i < 16; i++) {
          const y = (row + random()) * (h / rows);
          pen.globalAlpha = 0.12;
          pen.beginPath();
          pen.moveTo(x, y);
          pen.lineTo(x + w * 0.5, y + (random() - 0.5) * 8);
          pen.stroke();
        }
        pen.globalAlpha = 0.8;
        pen.strokeRect(x, (row * h) / rows, w * 0.5, h / rows);
      }
    }
  }, repeat);
  const speckle = (base: string, spots: string[], amount: number, size: number, repeat: [number, number]) =>
    paint(512, 512, (pen, w, h) => {
      pen.fillStyle = base;
      pen.fillRect(0, 0, w, h);
      for (let i = 0; i < amount; i++) {
        pen.fillStyle = spots[i % spots.length];
        pen.globalAlpha = 0.15 + random() * 0.5;
        pen.beginPath();
        pen.ellipse(random() * w, random() * h, random() * size + 0.5, random() * size * 0.7 + 0.5, random() * 3, 0, 7);
        pen.fill();
      }
    }, repeat);
  const marble = (repeat: [number, number]) => paint(1024, 1024, (pen, w, h) => {
    pen.fillStyle = "#16292d";
    pen.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      let [x, y] = [random() * w, random() * h];
      let turn = random() * 6.3;
      pen.strokeStyle = i % 4 ? "#54757a" : "#c9d6d2";
      pen.globalAlpha = 0.08 + random() * 0.3;
      pen.lineWidth = 0.5 + random() * 2.5;
      pen.beginPath();
      pen.moveTo(x, y);
      for (let n = 0; n < 26; n++) {
        turn += (random() - 0.5) * 0.9;
        pen.lineTo((x += Math.cos(turn) * 26), (y += Math.sin(turn) * 26));
      }
      pen.stroke();
    }
    pen.globalAlpha = 0.7;
    pen.strokeStyle = "#0a1719";
    pen.lineWidth = 3;
    pen.strokeRect(0, 0, w, h);
  }, repeat);

  const weave = (base: string, dark: string, repeat: [number, number]) => paint(128, 128, (pen, w, h) => {
    pen.fillStyle = dark;
    pen.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) for (let n = 0; n < 16; n++) {
      pen.fillStyle = base;
      pen.globalAlpha = 0.6 + random() * 0.4;
      if ((i + n) % 2) pen.fillRect(i * 8, n * 8 + 1, 8, 6);
      else pen.fillRect(i * 8 + 1, n * 8, 6, 8);
    }
  }, repeat);
  const blade = (base: string, light: string) => paint(128, 512, (pen, w, h) => {
    pen.fillStyle = base;
    pen.fillRect(0, 0, w, h);
    pen.strokeStyle = light;
    for (let i = 0; i < 40; i++) {
      pen.globalAlpha = 0.1 + random() * 0.25;
      pen.lineWidth = 1 + random() * 2;
      pen.beginPath();
      pen.moveTo(w / 2, i * 14);
      pen.quadraticCurveTo(w * (i % 2 ? 0.8 : 0.2), i * 14 - 20, i % 2 ? w : 0, i * 14 - 70);
      pen.stroke();
    }
    pen.globalAlpha = 0.7;
    pen.fillStyle = light;
    pen.fillRect(w / 2 - 3, 0, 6, h);
  });

  const oak = material("#ffffff", 0.45, { map: wood("#a67c52", "#4a2f18", [1, 1]) });
  yield;
  const walnut = material("#ffffff", 0.4, { map: wood("#5a3d28", "#24140a", [1, 1]) });
  yield;
  const pale = material("#f1ece2", 0.5);
  const white = material("#f6f4ee", 0.35);
  const black = material("#101416", 0.38);
  const steel = material("#aeb9bb", 0.25, { metalness: 0.95 });
  const brass = material("#c99a55", 0.25, { metalness: 0.95 });
  const leaf = relief(blade("#23482a", "#5b8a4d"), 0.42, 0.6, { side: THREE.DoubleSide });
  const leafLight = relief(blade("#456b33", "#8fb067"), 0.42, 0.6, { side: THREE.DoubleSide });
  const teal = relief(weave("#1a6670", "#0a3f47", [9, 9]), 0.95, 0.5);
  const paper = [material("#1b5c65", 0.7), material("#b9543a", 0.7), material("#77402c", 0.75), material("#c9b078", 0.75), material("#3a4a52", 0.7)];
  const coral = material("#cf5236", 0.5);
  const felt = relief(weave("#c95439", "#8a3422", [9, 9]), 0.95, 0.5);
  const clay = material("#b9674a", 0.8);
  const soil = material("#20160f", 1);
  const glass = keep(new THREE.MeshStandardMaterial({
    color: "#a8d4da", roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.1, depthWrite: false, 
  }));
  glass.onBeforeCompile = inRoom;

  yield studio.ready;
  const environment = new THREE.PMREMGenerator(renderer);
  const reflections = keep(environment.fromScene(studio.scene, 0.03));
  scene.environment = reflections.texture;
  around.uRoomEnv.value = reflections.texture;
  scene.environmentIntensity = 0.16;
  trash.push(environment);

  yield;
  const add = (
    parent: THREE.Object3D, geometry: THREE.BufferGeometry, surface: THREE.Material,
    x: number, y: number, z: number, turn: [number, number, number] = [0, 0, 0],
  ) => {
    const mesh = new THREE.Mesh(keep(geometry), surface);
    mesh.position.set(x, y, z);
    mesh.rotation.set(...turn);
    const solid = surface instanceof THREE.MeshStandardMaterial && !surface.transparent;
    mesh.castShadow = solid;
    mesh.receiveShadow = solid;
    parent.add(mesh);
    return mesh;
  };
  const block = (w: number, h: number, d: number, round = 0.008) =>
    round ? new RoundedBoxGeometry(w, h, d, 3, Math.min(round, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d);
  const tube = (top: number, bottom: number, h: number) => new THREE.CylinderGeometry(top, bottom, h, 28);
  const sheet = (w: number, h: number) => new THREE.PlaneGeometry(w, h);
  const flat: [number, number, number] = [-Math.PI / 2, 0, 0];

  const plant = (parent: THREE.Object3D, x: number, y: number, z: number, size: number, pot: THREE.Material = pale) => {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.scale.setScalar(size);
    parent.add(group);
    add(group, tube(0.17, 0.12, 0.3), pot, 0, 0.15, 0);
    add(group, tube(0.155, 0.155, 0.02), soil, 0, 0.295, 0);
    for (let i = 0; i < 22; i++) {
      const long = 0.42 + random() * 0.4;
      const shape = new THREE.PlaneGeometry(0.11, long, 2, 8);
      const at = shape.getAttribute("position");
      for (let n = 0; n < at.count; n++) {
        const up = at.getY(n) / long + 0.5;
        at.setXYZ(n, at.getX(n) * Math.sin(Math.min(up * 1.15 + 0.06, 1) * Math.PI) * 1.5,
          up * long * (1 - up * 0.3), up * up * long * 0.62 + Math.abs(at.getX(n)) * 0.35);
      }
      shape.computeVertexNormals();
      const blade = add(group, shape, i % 3 ? leaf : leafLight, 0, 0.29 + random() * 0.12, 0);
      blade.rotation.set(0, (i / 22) * Math.PI * 4 + random(), 0);
    }
  };
  const mug = (parent: THREE.Object3D, x: number, y: number, z: number, surface: THREE.Material) => {
    add(parent, tube(0.042, 0.036, 0.095), surface, x, y + 0.048, z);
    add(parent, tube(0.037, 0.037, 0.004), soil, x, y + 0.093, z);
    add(parent, new THREE.TorusGeometry(0.026, 0.006, 10, 24), surface, x + 0.05, y + 0.05, z);
  };
  const books = (parent: THREE.Object3D, x: number, y: number, z: number, width: number) => {
    const covers = [...paper, pale, black, white];
    for (let at = 0; at < width;) {
      const thick = 0.022 + random() * 0.035;
      const tall = 0.19 + random() * 0.11;
      add(parent, block(thick, tall, 0.17, 0.003), covers[Math.floor(random() * covers.length)],
        x + at + thick / 2, y + tall / 2, z, [0, 0, random() > 0.9 ? -0.12 : 0]);
      at += thick + 0.003;
    }
  };
  const shelf = (parent: THREE.Object3D, x: number, y: number, z: number, width: number) => {
    add(parent, block(width, 0.035, 0.26), walnut, x, y, z);
    books(parent, x - width / 2 + 0.05, y + 0.018, z, width * (0.35 + random() * 0.3));
  };
  const keyboard = (parent: THREE.Object3D, y: number, z: number, body: THREE.Material, cap: string, lit: string) => {
    add(parent, block(0.44, 0.022, 0.15), body, 0, y + 0.011, z);
    const caps = new THREE.InstancedMesh(keep(block(0.0245, 0.012, 0.0245, 0.003)), material(cap, 0.55), 14 * 5);
    const under = new THREE.InstancedMesh(keep(block(0.027, 0.002, 0.027, 0)), glow(lit, 1.2), 14 * 5);
    const place = new THREE.Matrix4();
    for (let i = 0; i < 70; i++) {
      const [column, row] = [i % 14, Math.floor(i / 14)];
      const [kx, kz] = [(column - 6.5) * 0.03, z + (row - 2) * 0.0275];
      caps.setMatrixAt(i, place.makeTranslation(kx, y + 0.029, kz));
      under.setMatrixAt(i, place.makeTranslation(kx, y + 0.0225, kz));
    }
    caps.castShadow = caps.receiveShadow = true;
    parent.add(under, caps);
  };
  const chair = (parent: THREE.Object3D, x: number, z: number, turn: number, fabric: THREE.Material) => {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = turn;
    parent.add(group);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(group, block(0.3, 0.03, 0.045), black, Math.cos(a) * 0.15, 0.08, Math.sin(a) * 0.15, [0, -a, 0]);
      add(group, new THREE.SphereGeometry(0.032, 14, 10), black, Math.cos(a) * 0.29, 0.032, Math.sin(a) * 0.29);
    }
    add(group, tube(0.028, 0.028, 0.36), steel, 0, 0.27, 0);
    add(group, block(0.52, 0.09, 0.5, 0.04), fabric, 0, 0.49, 0);
    add(group, block(0.48, 0.6, 0.07, 0.034), fabric, 0, 0.92, -0.25, [-0.12, 0, 0]);
    [-0.29, 0.29].forEach((side) => {
      add(group, block(0.05, 0.03, 0.27), black, side, 0.7, 0.02);
      add(group, block(0.03, 0.2, 0.04), black, side, 0.59, -0.04);
    });
  };
  const deskLamp = (parent: THREE.Object3D, x: number, y: number, z: number, shade: THREE.Material) => {
    add(parent, tube(0.075, 0.08, 0.02), shade, x, y + 0.01, z);
    add(parent, tube(0.008, 0.008, 0.36), brass, x + 0.05, y + 0.18, z, [0, 0, -0.3]);
    add(parent, tube(0.008, 0.008, 0.32), brass, x + 0.0, y + 0.44, z + 0.02, [0, 0, 0.75]);
    add(parent, new THREE.ConeGeometry(0.075, 0.11, 28, 1, true), shade, x - 0.115, y + 0.53, z + 0.02, [0, 0, -0.3]);
    add(parent, new THREE.SphereGeometry(0.03, 18, 12), glow("#ffd9a0", 6), x - 0.12, y + 0.5, z + 0.02);
  };
  const desk = (parent: THREE.Object3D, top: THREE.Material, legs: THREE.Material, width = 2.3) => {
    add(parent, block(width, 0.045, 0.9, 0.012), top, 0, 0.72, 14.72);
    [-1, 1].forEach((side) => {
      add(parent, block(0.05, 0.7, 0.05), legs, side * (width / 2 - 0.12), 0.35, 14.38);
      add(parent, block(0.05, 0.7, 0.05), legs, side * (width / 2 - 0.12), 0.35, 15.06);
      add(parent, block(0.05, 0.05, 0.72), legs, side * (width / 2 - 0.12), 0.68, 14.72);
    });
  };
  const TOP = 0.743; // height of every desk top

  const monitors: { wide: THREE.Group; narrow: THREE.Group }[] = [];
  const monitor = (parent: THREE.Object3D, body: THREE.Material) => {
    const made = (["wide", "narrow"] as const).map((kind) => {
      const { width, height } = SCREEN[kind];
      const group = new THREE.Group();
      parent.add(group);
      add(group, block(width + 0.034, height + 0.034, 0.03, 0.012), body, 0, SCREEN.y, SCREEN.radius - 0.0165);
      add(group, sheet(width, height), picture(1024, Math.round((1024 * height) / width), (pen, w, h) => {
        const back = pen.createLinearGradient(0, 0, w, h);
        back.addColorStop(0, "#0b2c34");
        back.addColorStop(1, "#04151a");
        pen.fillStyle = back;
        pen.fillRect(0, 0, w, h);
        const bar = kind === "wide" ? h * 0.062 : h * 0.045;
        pen.fillStyle = "#123c45";
        pen.fillRect(0, 0, w, bar);
        ["#ff6b4a", "#fbc765", "#5ed3d8"].forEach((color, i) => {
          pen.fillStyle = color;
          pen.beginPath();
          pen.arc(bar * (0.62 + i * 0.6), bar / 2, bar * 0.17, 0, 7);
          pen.fill();
        });
        pen.fillStyle = "#a5c5c9";
        pen.font = `600 ${bar * 0.46}px ${fontFamily}`;
        pen.textAlign = "center";
        pen.textBaseline = "middle";
        pen.fillText("TalentFlow", w / 2, bar / 2);
      }), 0, SCREEN.y, SCREEN.radius);
      const foot = SCREEN.y - height / 2;
      add(group, block(0.07, foot - TOP + 0.1, 0.025), steel, 0, (foot + TOP) / 2 + 0.04, SCREEN.radius - 0.05);
      add(group, block(0.28, 0.012, 0.2), steel, 0, TOP + 0.006, SCREEN.radius - 0.04);
      return group;
    });
    monitors.push({ wide: made[0], narrow: made[1] });
  };

  const panels: { left: THREE.Group; right: THREE.Group; closed: number; travel: number }[] = [];
  const windows = (parent: THREE.Object3D, width: number, height: number, z: number, travel: number) => {
    const sides = [-1, 1].map((side) => {
      const group = new THREE.Group();
      parent.add(group);
      add(group, sheet(width / 2, height), glass, 0, height / 2, 0);
      add(group, block(0.06, height, 0.07), black, -width / 4 + 0.03, height / 2, 0);
      add(group, block(0.06, height, 0.07), black, width / 4 - 0.03, height / 2, 0);
      add(group, block(width / 2, 0.06, 0.07), black, 0, 0.03, 0);
      add(group, block(width / 2, 0.06, 0.07), black, 0, height - 0.03, 0);
      group.position.set((side * width) / 4, 0, z);
      return group;
    });
    panels.push({ left: sides[0], right: sides[1], closed: width / 4, travel });
  };

  const shell = (parent: THREE.Object3D, wall: THREE.Material, back: THREE.Material, floor: THREE.Material, light: string) => {
    const { width, height, back: end, front } = ROOM;
    const [depth, middle] = [front - end, (front + end) / 2];
    add(parent, sheet(width, depth), floor, 0, 0, middle, flat);
    add(parent, sheet(width, depth), white, 0, height, middle, [Math.PI / 2, 0, 0]);
    add(parent, sheet(width, height), back, 0, height / 2, end);
    add(parent, sheet(depth, height), wall, -width / 2, height / 2, middle, [0, Math.PI / 2, 0]);
    add(parent, sheet(depth, height), wall, width / 2, height / 2, middle, [0, -Math.PI / 2, 0]);
    add(parent, block(width, 0.1, 0.02, 0), black, 0, 0.05, end + 0.01);
    [-2.2, 2.2].forEach((x) => {
      add(parent, block(1.3, 0.03, 3.6), black, x, height - 0.02, 16.6);
      add(parent, sheet(1.22, 3.52), glow(light, 1.5), x, height - 0.037, 16.6, [Math.PI / 2, 0, 0]);
    });
    windows(parent, width, height, front - 0.05, width / 2 - 0.35);
  };

  const group = new THREE.Group();
  scene.add(group);
  const room = (angle: number, floor: number) => {
    const made = new THREE.Group();
    made.rotation.y = THREE.MathUtils.degToRad(angle);
    made.position.y = floor;
    made.visible = false;
    group.add(made);
    return made;
  };

  // 1. The product designer's studio: oak, plants and a wall of ideas
  const studioRoom = room(OFFICES[0].angle, OFFICES[0].floor);
  shell(studioRoom, material("#d9d2c2", 0.9), material("#275b60", 0.9),
    relief(boards("#8f704e", "#3b2614", [3, 2.5]), 0.3, 1.2), "#fff0dc");
  yield group;
  desk(studioRoom, oak, white);
  monitor(studioRoom, black);
  keyboard(studioRoom, TOP, 15.0, white, "#f4f1ea", "#bfae90");
  add(studioRoom, block(0.34, 0.012, 0.23), black, 0.62, TOP + 0.008, 14.95, [0, -0.12, 0]);
  add(studioRoom, tube(0.004, 0.005, 0.16), white, 0.66, TOP + 0.02, 14.93, [0, 0.5, Math.PI / 2]);
  mug(studioRoom, -0.5, TOP, 14.98, coral);
  deskLamp(studioRoom, -0.88, TOP, 14.62, coral);
  plant(studioRoom, 0.92, TOP, 14.55, 0.52, clay);
  ["#ff6b4a", "#fbc765", "#5ed3d8", "#046473", "#f7f0e1", "#8f5b3a"].forEach((color, i) =>
    add(studioRoom, block(0.05, 0.003, 0.17, 0.001), material(color, 0.6), -0.66 + i * 0.004, TOP + 0.003 + i * 0.003, 15.0, [0, 0.9 - i * 0.2, 0]));
  yield;
  add(studioRoom, block(2.5, 1.5, 0.04), oak, -2.55, 1.95, ROOM.back + 0.03);
  add(studioRoom, sheet(2.4, 1.4), material("#ffffff", 0.95, { map: speckle("#b98d5c", ["#8a6238", "#d6b183", "#6d4a28"], 5200, 2, [2, 1]) }), -2.55, 1.95, ROOM.back + 0.052);
  yield;
  const ideas = ["#ff6b4a", "#f7f0e1", "#5ed3d8", "#fbc765", "#0b6a76", "#ffffff"];
  for (let i = 0; i < 19; i++) {
    const [w, h] = [0.2 + random() * 0.16, 0.16 + random() * 0.2];
    const color = ideas[i % ideas.length];
    const note = material("#ffffff", 0.8, {
      map: paint(128, 128, (pen) => {
        pen.fillStyle = color;
        pen.fillRect(0, 0, 128, 128);
        pen.fillStyle = "#06282d";
        pen.globalAlpha = 0.65;
        if (i % 3 === 0) { pen.beginPath(); pen.arc(64, 52, 26, 0, 7); pen.fill(); pen.fillRect(26, 96, 76, 7); }
        else if (i % 3 === 1) { pen.fillRect(16, 18, 96, 44); pen.fillRect(16, 74, 60, 7); pen.fillRect(16, 90, 82, 7); }
        else for (let n = 0; n < 5; n++) pen.fillRect(16, 22 + n * 18, 40 + ((n * 31) % 50), 6);
      }),
    });
    add(studioRoom, sheet(w, h), note, -3.5 + (i % 7) * 0.32, 1.5 + Math.floor(i / 7) * 0.42 + random() * 0.05,
      ROOM.back + 0.058 + i * 0.0005, [0, 0, (random() - 0.5) * 0.14]);
  }
  yield;
  [1.25, 1.75, 2.25].forEach((y) => shelf(studioRoom, 2.5, y, ROOM.back + 0.14, 2.1));
  plant(studioRoom, 3.1, 1.77, ROOM.back + 0.15, 0.55, white);
  plant(studioRoom, -3.5, 0, 14.4, 1.9);
  plant(studioRoom, 3.6, 0, 15.0, 1.5, clay);
  yield;
  add(studioRoom, sheet(4.4, 3), relief(speckle("#c9bca2", ["#a08d6c", "#efe6d2", "#b5a484"], 15000, 1.8, [4, 3]), 1, 3), 0, 0.008, 16.7, flat);
  chair(studioRoom, 1.75, 15.9, -2.2, teal);

  yield group;
  // 2. The frontend engineer's den: code, cables and teal light
  const denRoom = room(OFFICES[1].angle, OFFICES[1].floor);
  const code = (lines: number) => picture(640, 400, (pen, w, h) => {
    pen.fillStyle = "#071a20";
    pen.fillRect(0, 0, w, h);
    const inks = ["#5ed3d8", "#ff8a6b", "#fbc765", "#b9e6e8", "#7be3a3"];
    for (let i = 0; i < lines; i++) {
      let x = 34 + [0, 1, 2, 2, 1, 2, 3, 2, 1][i % 9] * 20;
      pen.fillStyle = "#35616a";
      pen.fillRect(10, 16 + i * 14.6, 12, 5);
      for (let n = 0; n < 2 + Math.floor(random() * 5) && x < w - 90; n++) {
        const long = 18 + random() * 62;
        pen.fillStyle = inks[Math.floor(random() * inks.length)];
        pen.fillRect(x, 15 + i * 14.6, long, 7);
        x += long + 9;
      }
    }
  }, 1.5);
  shell(denRoom, material("#2b4047", 0.85), material("#22393f", 0.8),
    relief(speckle("#1e2c30", ["#2e4348", "#121c1f", "#24555c"], 15000, 1.6, [4, 3]), 1, 3), "#bfe9ee");
  yield;
  desk(denRoom, walnut, black, 2.9);
  monitor(denRoom, black);
  [-1, 1].forEach((side) => {
    add(denRoom, block(0.66, 0.42, 0.03, 0.01), black, side * 0.93, 1.22, 14.71, [0, -side * 0.42, 0]);
    add(denRoom, sheet(0.63, 0.39), code(26), side * 0.923, 1.22, 14.728, [0, -side * 0.42, 0]);
    add(denRoom, block(0.05, 0.3, 0.03), black, side * 0.95, 0.88, 14.67);
    add(denRoom, block(0.24, 0.012, 0.18), black, side * 0.95, TOP + 0.006, 14.68);
    add(denRoom, block(0.16, 0.26, 0.17, 0.02), black, side * 1.32, TOP + 0.13, 14.9, [0, -side * 0.5, 0]);
    add(denRoom, block(0.02, ROOM.height - 0.3, 0.02, 0), glow("#0ab3b8", 3.4), side * 1.9, ROOM.height / 2, ROOM.back + 0.03);
  });
  add(denRoom, block(3.8, 0.02, 0.02, 0), glow("#0ab3b8", 3.4), 0, ROOM.height - 0.16, ROOM.back + 0.03);
  keyboard(denRoom, TOP, 15.0, black, "#1d2a2e", "#0ad0d6");
  add(denRoom, block(0.9, 0.004, 0.36, 0.002), black, 0.12, TOP + 0.001, 15.0);
  add(denRoom, new THREE.SphereGeometry(0.038, 20, 14).scale(0.85, 0.55, 1.35), black, 0.34, TOP + 0.02, 15.0);
  mug(denRoom, -0.44, TOP, 14.95, teal);
  add(denRoom, new THREE.TorusGeometry(0.085, 0.012, 14, 40, Math.PI), black, 0.62, TOP + 0.09, 14.98, [-0.2, 0.4, 0]);
  [-0.08, 0.08].forEach((x) => add(denRoom, tube(0.04, 0.04, 0.035), coral, 0.62 + x, TOP + 0.075, 14.98 - x * 0.4, [0, 0.4, Math.PI / 2]));
  yield;
  const rack = picture(256, 512, (pen, w, h) => {
    pen.fillStyle = "#0a1215";
    pen.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      pen.fillStyle = "#16262b";
      pen.fillRect(12, 10 + i * 31, w - 24, 24);
      for (let n = 0; n < 12; n++) {
        pen.fillStyle = ["#0ad0d6", "#7be3a3", "#ff6b4a", "#16383f"][Math.floor(random() * 4)];
        pen.fillRect(24 + n * 12, 19 + i * 31, 6, 6);
      }
    }
  }, 1.7);
  [-3.3, 3.3].forEach((x) => {
    add(denRoom, block(0.8, 2.2, 0.75, 0.02), black, x, 1.1, 13.5);
    add(denRoom, sheet(0.7, 2.05), rack, x, 1.1, 13.88);
  });
  yield;
  shelf(denRoom, 0, 2.35, ROOM.back + 0.14, 2.6);
  plant(denRoom, 1.05, 2.37, ROOM.back + 0.15, 0.5, black);
  plant(denRoom, -3.6, 0, 15.6, 1.5, black);
  chair(denRoom, -1.8, 15.95, 2.3, felt);

  yield;
  // 3. The marketing lead's office: posters, a neon sign and launch plans
  const launchRoom = room(OFFICES[2].angle, OFFICES[2].floor);
  shell(launchRoom, material("#e6d9c6", 0.9), relief(
    paint(512, 512, (pen, w, h) => {
      pen.fillStyle = "#5a3a2e";
      pen.fillRect(0, 0, w, h);
      for (let row = 0; row < 16; row++) for (let n = -1; n < 8; n++) {
        const shade = 0.8 + random() * 0.35;
        pen.fillStyle = `rgb(${132 * shade}, ${90 * shade}, ${74 * shade})`;
        pen.fillRect(n * 64 + (row % 2) * 32 + 2, row * 32 + 2, 60, 28);
        pen.fillStyle = "#2a120c";
        for (let i = 0; i < 9; i++) pen.fillRect(n * 64 + (row % 2) * 32 + 4 + random() * 54, row * 32 + 4 + random() * 22, 1 + random() * 3, 1 + random() * 2);
      }
    }, [5, 3]), 0.92, 5), material("#ffffff", 0.5, { map: speckle("#cfc8ba", ["#e8593b", "#0b6a76", "#8d8676", "#ffffff"], 900, 6, [4, 3]) }), "#ffecd6");
  yield;
  desk(launchRoom, white, brass);
  monitor(launchRoom, black);
  keyboard(launchRoom, TOP, 15.0, pale, "#ffffff", "#ff9a7a");
  mug(launchRoom, 0.46, TOP, 14.98, white);
  deskLamp(launchRoom, 0.95, TOP, 14.6, teal);
  [0, 1, 2].forEach((i) => add(launchRoom, block(0.24, 0.012, 0.31, 0.003), [coral, white, teal][i], -0.72 + i * 0.012, TOP + 0.007 + i * 0.012, 14.95, [0, 0.2 - i * 0.16, 0]));
  plant(launchRoom, -0.98, TOP, 14.55, 0.5, teal);
  yield;
  const poster = (x: number, draw: Paint) => {
    add(launchRoom, block(1.04, 1.44, 0.035), black, x, 2.0, ROOM.back + 0.03);
    add(launchRoom, sheet(0.98, 1.38), material("#ffffff", 0.7, { map: paint(512, 720, draw) }), x, 2.0, ROOM.back + 0.052);
  };
  poster(-3.3, (pen, w, h) => {
    pen.fillStyle = "#0b6a76"; pen.fillRect(0, 0, w, h);
    pen.fillStyle = "#fbc765"; pen.beginPath(); pen.arc(w / 2, h * 0.42, 150, 0, 7); pen.fill();
    pen.fillStyle = "#06282d"; pen.fillRect(0, h * 0.62, w, h * 0.4);
    pen.fillStyle = "#f7f0e1"; for (let i = 0; i < 5; i++) pen.fillRect(70 + i * 78, h * 0.62 - 60 - ((i * 67) % 150), 60, 220 + ((i * 67) % 150));
  });
  poster(-2.05, (pen, w, h) => {
    pen.fillStyle = "#f7f0e1"; pen.fillRect(0, 0, w, h);
    pen.fillStyle = "#e8593b"; pen.beginPath(); pen.moveTo(90, 330); pen.lineTo(360, 170); pen.lineTo(360, 510); pen.fill(); pen.fillRect(120, 380, 80, 170);
    pen.strokeStyle = "#0b6a76"; pen.lineWidth = 24;
    [70, 120].forEach((r) => { pen.beginPath(); pen.arc(360, 340, r, -0.8, 0.8); pen.stroke(); });
  });
  yield;
  const neon = add(launchRoom, sheet(2.5, 0.75), picture(1024, 307, (pen, w, h) => {
    pen.font = `400 190px "Caveat Brush", cursive`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.shadowColor = "#ff6b4a";
    pen.shadowBlur = 34;
    pen.fillStyle = "#ffd3c4";
    pen.fillText("TalentFlow", w / 2, h / 2);
    pen.fillText("TalentFlow", w / 2, h / 2);
  }, 2.4), 0.35, 2.5, ROOM.back + 0.08);
  neon.renderOrder = 3;
  yield;
  add(launchRoom, block(1.9, 1.25, 0.03), steel, 3.0, 1.75, ROOM.back + 0.03);
  add(launchRoom, sheet(1.82, 1.17), material("#ffffff", 0.3, {
    map: paint(728, 468, (pen, w, h) => {
      pen.fillStyle = "#fbfaf6"; pen.fillRect(0, 0, w, h);
      [90, 150, 130, 220, 290].forEach((tall, i) => { pen.fillStyle = i === 4 ? "#e8593b" : "#0ab3b8"; pen.fillRect(50 + i * 62, 400 - tall, 42, tall); });
      pen.strokeStyle = "#06282d"; pen.lineWidth = 5;
      pen.beginPath(); pen.moveTo(40, 402); pen.lineTo(370, 402); pen.moveTo(60, 270); pen.lineTo(180, 210); pen.lineTo(330, 70); pen.stroke();
      ["#fbc765", "#ff8a6b", "#5ed3d8", "#fbc765", "#7be3a3", "#ff8a6b"].forEach((color, i) => { pen.fillStyle = color; pen.fillRect(440 + (i % 3) * 88, 80 + Math.floor(i / 3) * 100, 72, 78); });
    }),
  }), 3.0, 1.75, ROOM.back + 0.048);
  add(launchRoom, block(1.9, 0.4, 0.85, 0.1), teal, -3.1, 0.3, 15.4, [0, Math.PI / 2, 0]);
  add(launchRoom, block(1.9, 0.75, 0.24, 0.1), teal, -3.75, 0.5, 15.4, [0, Math.PI / 2, 0]);
  add(launchRoom, block(0.44, 0.4, 0.15, 0.07), coral, -3.45, 0.66, 14.9, [0, Math.PI / 2, 0.2]);
  plant(launchRoom, 3.6, 0, 14.6, 1.7, white);
  chair(launchRoom, 1.8, 15.95, -2.3, felt);

  yield;
  // 4. The lobby, with the reception desk the steps rise from
  const lobby = room(360, 0.04);
  {
    const { width, height, back, front } = HALL;
    const [depth, middle] = [front - back, (front + back) / 2];
    add(lobby, sheet(width, depth), material("#ffffff", 0.1, { map: marble([5, 4]), envMapIntensity: 1.6 }), 0, 0, middle, flat);
    add(lobby, sheet(width, depth), material("#1b2a2e", 0.9), 0, height, middle, [Math.PI / 2, 0, 0]);
    add(lobby, sheet(width, height), material("#1d3a40", 0.8), 0, height / 2, back);
    [-1, 1].forEach((side) =>
      add(lobby, sheet(depth, height), material("#31494d", 0.7), (side * width) / 2, height / 2, middle, [0, -side * Math.PI / 2, 0]));

    yield;
    // Wooden slats, washed by light from below
    const slats = new THREE.InstancedMesh(keep(block(0.09, 6.4, 0.12, 0)), walnut, 84);
    const place = new THREE.Matrix4();
    for (let i = 0; i < 84; i++) slats.setMatrixAt(i, place.makeTranslation((i - 41.5) * 0.17, 3.2, back + 0.08));
    slats.receiveShadow = true;
    lobby.add(slats);
    add(lobby, block(14.4, 0.05, 0.05, 0), glow("#ffbf78", 2.6), 0, 0.04, back + 0.3);
    add(lobby, block(14.4, 0.05, 0.05, 0), glow("#ffbf78", 2.6), 0, 6.5, back + 0.12);

    yield;
    // The desk itself
    const [deep, tall] = [0.95, DESK.height - 0.04];
    const mid = DESK.back + deep / 2;
    add(lobby, block(6.6, 0.07, deep + 0.12, 0.02), material("#ffffff", 0.12, { map: marble([2, 0.4]) }), 0, tall, mid);
    add(lobby, block(6.4, tall - 0.12, deep - 0.1, 0.02), walnut, 0, (tall - 0.12) / 2 + 0.08, mid - 0.02);
    const ribs = new THREE.InstancedMesh(keep(block(0.05, tall - 0.18, 0.04)), walnut, 78);
    for (let i = 0; i < 78; i++) ribs.setMatrixAt(i, place.makeTranslation((i - 38.5) * 0.082, (tall - 0.18) / 2 + 0.1, DESK.back + deep - 0.05));
    ribs.castShadow = ribs.receiveShadow = true;
    lobby.add(ribs);
    add(lobby, block(6.4, 0.018, 0.02, 0), glow("#ffcf94", 3), 0, tall - 0.06, DESK.back + deep + 0.01);
    add(lobby, block(6.4, 0.03, 0.03, 0), glow("#0ab3b8", 4), 0, 0.05, DESK.back + deep - 0.02);
    add(lobby, block(2.5, 0.52, 0.03, 0.01), black, 0, 0.66, DESK.back + deep);
    add(lobby, sheet(2.3, 0.43), picture(1024, 192, (pen, w, h) => {
      pen.font = `800 128px ${fontFamily}`;
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.fillStyle = "#eafcfc";
      pen.fillText("TalentFlow", w / 2 + 50, h / 2 + 6, w - 190);
      pen.fillStyle = "#5ed3d8";
      pen.beginPath();
      [[104, 26], [52, 108], [92, 108], [78, 166], [134, 82], [94, 82]].forEach(([x, y]) => pen.lineTo(x, y));
      pen.fill();
    }, 1.7), 0, 0.66, DESK.back + deep + 0.017);
    add(lobby, new THREE.SphereGeometry(0.055, 28, 14, 0, 7, 0, Math.PI / 2), brass, 2.35, tall + 0.045, mid + 0.18);
    add(lobby, new THREE.SphereGeometry(0.01, 10, 8), brass, 2.35, tall + 0.105, mid + 0.18);
    plant(lobby, 2.95, tall + 0.035, mid, 0.62, brass);
    add(lobby, block(0.36, 0.02, 0.26, 0.004), white, -2.8, tall + 0.045, mid + 0.12, [0, 0.2, 0]);
    add(lobby, tube(0.004, 0.005, 0.15), black, -2.76, tall + 0.06, mid + 0.13, [0, 0.8, Math.PI / 2]);

    yield;
    // Columns, lifts, places to wait
    const stone = material("#ffffff", 0.2, { map: marble([1, 3]) });
    [-8.2, 8.2].forEach((x) => [13.2, 20.5].forEach((z) => add(lobby, tube(0.55, 0.55, height), stone, x, height / 2, z)));
    [7.9, 9.6].forEach((x) => {
      add(lobby, block(1.35, 2.7, 0.06, 0.01), brass, x, 1.35, back + 0.05);
      add(lobby, block(0.012, 2.6, 0.07, 0), black, x, 1.32, back + 0.05);
      add(lobby, block(0.3, 0.09, 0.03, 0), glow("#ff6b4a", 3), x, 2.85, back + 0.06);
    });
    [-6.4, 6.4].forEach((x) => {
      const turn = x < 0 ? Math.PI / 2 : -Math.PI / 2;
      add(lobby, block(2.3, 0.42, 0.95, 0.12), teal, x, 0.32, 18, [0, turn, 0]);
      add(lobby, block(2.3, 0.85, 0.26, 0.12), teal, x + Math.sign(x) * 0.45, 0.55, 18, [0, turn, 0]);
      add(lobby, tube(0.42, 0.42, 0.03), stone, x - Math.sign(x) * 1.25, 0.42, 18);
      add(lobby, tube(0.03, 0.03, 0.4), brass, x - Math.sign(x) * 1.25, 0.2, 18);
      plant(lobby, x + Math.sign(x) * 0.6, 0, 15.6, 2.7, white);
      plant(lobby, x + Math.sign(x) * 2.6, 0, 24.4, 3.0, clay);
    });
    [[-3.4, 5.6], [-2.2, 6.4], [-1.0, 5.3], [0.3, 6.1], [1.5, 5.4], [2.6, 6.5], [3.6, 5.7]].forEach(([x, y]) => {
      add(lobby, new THREE.SphereGeometry(0.19, 28, 18), glow("#ffd4a0", 6), x, y, 14.6);
      add(lobby, tube(0.007, 0.007, height - y), brass, x, (height + y) / 2, 14.6);
    });

    yield;
    // The glass front with sliding doors in the middle
    const [doorWidth, doorHeight] = [3.6, 3.2];
    [-1, 1].forEach((side) => add(lobby, sheet((width - doorWidth) / 2, height), glass, (side * (width + doorWidth)) / 4, height / 2, front - 0.05));
    add(lobby, sheet(doorWidth, height - doorHeight), glass, 0, (height + doorHeight) / 2, front - 0.05);
    for (let x = -11; x <= 11; x += 2.2) {
      if (Math.abs(x) > 1.8) add(lobby, block(0.08, height, 0.16), black, x, height / 2, front - 0.05);
    }
    [-1.84, 1.84].forEach((x) => add(lobby, block(0.09, height, 0.18), black, x, height / 2, front - 0.05));
    add(lobby, block(width, 0.12, 0.18), black, 0, doorHeight + 0.06, front - 0.05);
    windows(lobby, doorWidth, doorHeight, front - 0.12, doorWidth / 2);
    add(lobby, sheet(3.2, 2), material("#141b1d", 1), 0, 0.006, front - 1.4, flat);
  }
  yield;
  const rooms = [studioRoom, denRoom, launchRoom, lobby];

  const office = { key: [1.3, 3.2, 17.4], aim: [0, 0.7, 14.4], warm: [-1.3, 1.35, 15.0], cool: [0.6, 2.3, 14.2] };
  const light = [
    { ...office, colors: ["#fff0d8", "#ffb776", "#9fe3e6"], power: [21, 0.9, 0.1] },
    { ...office, colors: ["#d5f3f6", "#ff9a6b", "#2fd3da"], power: [14, 0.6, 0.35] },
    { ...office, warm: [1.2, 1.35, 15.0], cool: [0.35, 2.45, 13.7], colors: ["#fff0dc", "#ffc08a", "#ff7a58"], power: [19, 0.9, 0.7] },
    { key: [3.5, 8.4, 22], aim: [0, 0.8, 15], warm: [0, 4.6, 16.4], cool: [0, 7.4, 13.2], colors: ["#ffe9cc", "#ffc88c", "#ffb164"], power: [210, 46, 26] },
  ];
  let lit = -1;

  // World boxes of the rooms, a little larger than the rooms themselves
  const holes = [...OFFICES.map(({ angle, floor }) => ({ angle, floor, box: ROOM })), { angle: 360, floor: 0, box: HALL }]
    .map(({ angle, floor, box }): [THREE.Vector3, THREE.Vector3] => {
      const turn = new THREE.Euler(0, THREE.MathUtils.degToRad(angle), 0);
      const a = new THREE.Vector3(-box.width / 2, 0, box.back - 0.05).applyEuler(turn);
      const b = new THREE.Vector3(box.width / 2, 0, box.front + 0.4).applyEuler(turn);
      return [
        new THREE.Vector3(Math.min(a.x, b.x), floor - 0.02, Math.min(a.z, b.z)),
        new THREE.Vector3(Math.max(a.x, b.x), floor + box.height + 0.02, Math.max(a.z, b.z)),
      ];
    });

  const pictures: THREE.Texture[] = [];

  return {
    capture(index) {
      const [low, high] = holes[index];
      const eye = low.clone().add(high).multiplyScalar(0.5);
      const seen = keep(environment.fromScene(scene, 0, 0.1, 60, { position: eye }));
      pictures[index] = seen.texture;
    },
    group,
    holes,
    count: rooms.length,
    visit(index, near, open, wide, time) {
      rooms.forEach((item, i) => { item.visible = i === index; });
      if (index < 0) {
        key.intensity = warm.intensity = cool.intensity = 0;
        return;
      }
      const setting = light[index];
      scene.environmentIntensity = pictures[index] ? [0.72, 1.3, 0.72, 1.5][index] * (index === 3 ? 1 : 0.35 + 0.65 * near) : 0.35;
      around.uRoomEnv.value = pictures[index] ?? reflections.texture;
      if (lit !== index) {
        around.uRoomLow.value.copy(holes[index][0]);
        around.uRoomHigh.value.copy(holes[index][1]);
        around.uRoomEye.value.copy(holes[index][0]).add(holes[index][1]).multiplyScalar(0.5);
        lit = index;
        lamps.rotation.copy(rooms[index].rotation);
        lamps.position.copy(rooms[index].position);
        key.position.fromArray(setting.key);
        key.target.position.fromArray(setting.aim);
        key.angle = index === 3 ? 0.75 : 1;
        warm.position.fromArray(setting.warm);
        cool.position.fromArray(setting.cool);
        [key, warm, cool].forEach((lamp, i) => lamp.color.set(setting.colors[i]));
        renderer.shadowMap.needsUpdate = true;
      }
      // The lights come on as the camera arrives.
      const on = index === 3 ? 0.7 + 0.3 * near : 0.12 + 0.88 * near;
      key.intensity = setting.power[0] * on;
      warm.intensity = setting.power[1] * on;
      cool.intensity = setting.power[2] * on;
      (neon.material as THREE.MeshBasicMaterial).opacity = 0.93 + 0.07 * Math.sin(time * 9) * Math.sin(time * 2.3);
      const pair = panels[index];
      const at = pair.closed + pair.travel * open;
      pair.left.position.x = -at;
      pair.right.position.x = at;
      const screen = monitors[index];
      if (screen && screen.wide.visible !== wide) renderer.shadowMap.needsUpdate = true;
      monitors.forEach((item) => { item.wide.visible = wide; item.narrow.visible = !wide; });
    },
  };
}
