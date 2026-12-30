import * as THREE from "three";

// Textures made on the graphics card while the page loads, so nothing has to be downloaded.
// All of them repeat without a seam.

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const tools = /* glsl */ `
  varying vec2 vUv;
  float hash(vec2 p, float period) {
    p = mod(p, period);
    vec3 q = fract(vec3(p.xyx) * 0.1031 + period * 0.013);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 uv, float period) {
    vec2 p = uv * period, i = floor(p), f = fract(p);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(hash(i, period), hash(i + vec2(1, 0), period), f.x),
      mix(hash(i + vec2(0, 1), period), hash(i + vec2(1, 1), period), f.x), f.y);
  }
  float layers(vec2 uv, float period) {
    float sum = 0.0, size = 0.5;
    for (int i = 0; i < 6; i++) { sum += noise(uv, period) * size; period *= 2.0; size *= 0.5; }
    return sum;
  }
  // Distance to the nearest and second nearest pebble
  vec2 pebbles(vec2 uv, float period) {
    vec2 p = uv * period, i = floor(p), f = fract(p);
    vec2 near = vec2(8.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = vec2(x, y);
      vec2 at = c + vec2(hash(i + c, period), hash(i + c + 0.37, period)) - f;
      float d = dot(at, at);
      near = d < near.x ? vec2(d, near.x) : vec2(near.x, min(near.y, d));
    }
    return sqrt(near);
  }
  float height(vec2 uv) {
    return (1.0 - pebbles(uv, 96.0).x) * 0.7 + noise(uv, 256.0) * 0.3;
  }
`;

// Red: stains and clouds. Green: gravel in asphalt and concrete. Blue: fine grain. Alpha: cracks.
const grain = /* glsl */ `
  ${tools}
  void main() {
    vec2 warp = vec2(layers(vUv, 8.0), layers(vUv + 0.31, 8.0)) - 0.5;
    vec2 cell = pebbles(vUv + warp * 0.12, 5.0);
    float crack = 1.0 - smoothstep(0.0, 0.022, cell.y - cell.x);
    crack *= smoothstep(0.46, 0.56, noise(vUv + 0.17, 6.0));
    gl_FragColor = vec4(smoothstep(0.18, 0.8, layers(vUv, 4.0)), height(vUv),
      noise(vUv, 512.0) * 0.6 + noise(vUv + 0.5, 128.0) * 0.4, crack);
  }
`;
// Red and green: the slope of the gravel. Blue and alpha: the slope of water.
const relief = /* glsl */ `
  ${tools}
  void main() {
    vec2 e = vec2(1.0 / 1024.0, 0.0);
    vec2 gravel = vec2(height(vUv + e.xy) - height(vUv - e.xy), height(vUv + e.yx) - height(vUv - e.yx));
    e.x *= 3.0;
    vec2 water = vec2(layers(vUv + e.xy, 12.0) - layers(vUv - e.xy, 12.0), layers(vUv + e.yx, 12.0) - layers(vUv - e.yx, 12.0));
    gl_FragColor = vec4(gravel * 1.6, water * 4.0) * 0.5 + 0.5;
  }
`;

const bake = async (renderer: THREE.WebGLRenderer, fragmentShader: string) => {
  const target = new THREE.WebGLRenderTarget(1024, 1024, {
    depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 2,
  });
  const material = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader, depthTest: false, depthWrite: false });
  const shape = new THREE.PlaneGeometry(2, 2);
  const quad = new THREE.Mesh(shape, material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene().add(quad);
  const camera = new THREE.Camera();
  await renderer.compileAsync(scene, camera); // drawing before this is done would freeze the page
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  shape.dispose();
  material.dispose();
  return target;
};
export const bakeGrain = (renderer: THREE.WebGLRenderer) => bake(renderer, grain);
export const bakeRelief = (renderer: THREE.WebGLRenderer) => bake(renderer, relief);

/** A twig full of leaves; many of these make a tree. Red holds the light, alpha the shape. */
export const paintLeaves = (random: () => number) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const pen = canvas.getContext("2d")!;
  for (let i = 0; i < 150; i++) {
    const turn = random() * Math.PI * 2;
    const far = Math.sqrt(random()) * 205;
    const long = 34 + random() * 26;
    const light = Math.round(80 + (i / 150) * 110 + random() * 60);
    pen.save();
    pen.translate(256 + Math.cos(turn) * far, 256 + Math.sin(turn) * far);
    pen.rotate(turn + (random() - 0.5) * 2.2);
    pen.fillStyle = `rgb(${light}, ${light}, ${light})`;
    pen.beginPath();
    pen.moveTo(-long / 2, 0);
    pen.quadraticCurveTo(0, -long * 0.42, long / 2, 0);
    pen.quadraticCurveTo(0, long * 0.42, -long / 2, 0);
    pen.fill();
    pen.strokeStyle = "rgba(20, 20, 20, 0.45)";
    pen.lineWidth = 1.6;
    pen.beginPath();
    pen.moveTo(-long / 2, 0);
    pen.lineTo(long / 2, 0);
    pen.stroke();
    pen.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
};

/** One tree: a trunk with branches (part 0) and twigs turned every way (part 1), about one unit wide and high. */
export const treeShape = (random: () => number) => {
  const position: number[] = [], bump: number[] = [], uv: number[] = [], index: number[] = [];
  const point = (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number) => {
    position.push(p.x, p.y, p.z);
    bump.push(n.x, n.y, n.z);
    uv.push(u, v);
    return position.length / 3 - 1;
  };
  const limb = (from: THREE.Vector3, to: THREE.Vector3, thick: number, thin: number) => {
    const along = to.clone().sub(from).normalize();
    const side = new THREE.Vector3(0.3, 0.1, 1).cross(along).normalize();
    const other = along.clone().cross(side);
    const sides = 6;
    const first = position.length / 3;
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const out = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
      point(from.clone().addScaledVector(out, thick), out, -1 - i / sides, 0);
      point(to.clone().addScaledVector(out, thin), out, -1 - i / sides, 1);
    }
    for (let i = 0; i < sides; i++) {
      const n = first + i * 2;
      index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  };
  limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.01, 0.46, 0.01), 0.028, 0.018);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + random();
    limb(new THREE.Vector3(0, 0.3 + i * 0.035, 0),
      new THREE.Vector3(Math.cos(a) * 0.24, 0.55 + random() * 0.2, Math.sin(a) * 0.24), 0.012, 0.004);
  }
  // The crown is made of a few round clumps, like a real one.
  const clumps = Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4;
    const r = i === 0 ? 0 : 0.13 + random() * 0.12;
    return new THREE.Vector4(Math.cos(a) * r, 0.5 + random() * 0.32, Math.sin(a) * r, 0.13 + random() * 0.07);
  });
  const middle = new THREE.Vector3(0, 0.62, 0);
  for (let i = 0; i < 84; i++) {
    const c = clumps[i % clumps.length];
    const out = new THREE.Vector3(random() - 0.5, random() - 0.42, random() - 0.5).normalize();
    const at = new THREE.Vector3(c.x, c.y, c.z).addScaledVector(out, c.w);
    const n = at.clone().sub(middle).normalize().lerp(out, 0.45).normalize();
    const u = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).cross(out).normalize();
    const v = out.clone().cross(u).addScaledVector(out, (random() - 0.5) * 0.9).normalize();
    const size = 0.085 + random() * 0.05;
    const corner = (a: number, b: number) =>
      point(at.clone().addScaledVector(u, a * size).addScaledVector(v, b * size), n, (a + 1) / 2, (b + 1) / 2);
    const [p, q, r, s] = [corner(-1, -1), corner(1, -1), corner(-1, 1), corner(1, 1)];
    index.push(p, q, r, r, q, s);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute("aBump", new THREE.Float32BufferAttribute(bump, 3));
  shape.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(index);
  return shape;
};

/** A car, in meters, driving towards +z. Its body is stretched over outlines from bumper to bumper. */
export const carShape = () => {
  // z, half width, sill, shoulder, roof, half width of the roof
  const outlines = [
    [-2.28, 0.6, 0.42, 0.72, 0.8, 0.5], [-2.2, 0.8, 0.27, 0.86, 0.95, 0.68], [-1.95, 0.88, 0.22, 0.92, 1.02, 0.74],
    [-1.55, 0.9, 0.2, 0.93, 1.13, 0.7], [-1.0, 0.91, 0.2, 0.92, 1.38, 0.6], [-0.4, 0.91, 0.2, 0.91, 1.45, 0.6],
    [0.15, 0.91, 0.2, 0.9, 1.43, 0.6], [0.6, 0.91, 0.2, 0.89, 1.22, 0.63], [1.05, 0.9, 0.2, 0.87, 0.97, 0.7],
    [1.6, 0.89, 0.21, 0.8, 0.88, 0.7], [2.0, 0.83, 0.24, 0.7, 0.78, 0.64], [2.2, 0.72, 0.3, 0.6, 0.66, 0.54], [2.27, 0.55, 0.4, 0.52, 0.56, 0.42],
  ];
  const position: number[] = [], part: number[] = [], index: number[] = [];
  outlines.forEach(([z, wide, sill, shoulder, roof, narrow]) => {
    const half = [
      [wide * 0.86, sill], [wide * 0.98, sill + 0.1], [wide, (sill + shoulder) / 2 + 0.05], [wide * 0.96, shoulder],
      [(wide * 0.92 + narrow) / 2, (shoulder + roof) / 2 + 0.01], [narrow, roof - 0.03], [narrow * 0.55, roof],
    ];
    [...half, ...[...half].reverse().map(([x, y]) => [-x, y])].forEach(([x, y]) => { position.push(x, y, z); part.push(0); });
  });
  const ring = 14;
  for (let i = 0; i < outlines.length - 1; i++) for (let n = 0; n < ring - 1; n++) {
    const a = i * ring + n;
    index.push(a, a + 1, a + ring, a + 1, a + ring + 1, a + ring);
  }
  [0, outlines.length - 1].forEach((end) => {
    for (let n = 1; n < ring - 1; n++) {
      const [a, b, c] = [end * ring, end * ring + n, end * ring + n + 1];
      index.push(...(end ? [a, b, c] : [a, c, b]));
    }
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  const normal = [...shape.getAttribute("normal").array];
  [[-0.8, 1.38], [0.8, 1.38], [-0.8, -1.4], [0.8, -1.4]].forEach(([x, z]) => {
    const wheel = new THREE.CylinderGeometry(0.33, 0.33, 0.23, 14).rotateZ(Math.PI / 2).translate(x, 0.33, z);
    const first = position.length / 3;
    position.push(...wheel.getAttribute("position").array);
    normal.push(...wheel.getAttribute("normal").array);
    for (let i = 0; i < wheel.getAttribute("position").count; i++) part.push(1);
    index.push(...[...wheel.index!.array].map((n) => n + first));
    wheel.dispose();
  });
  shape.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  shape.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 1));
  shape.setIndex(index);
  return shape;
};
