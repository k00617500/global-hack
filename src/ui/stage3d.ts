import {
  AmbientLight, BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DirectionalLight, DoubleSide, ExtrudeGeometry, Group,
  Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, Shape as Outline, SRGBColorSpace, TubeGeometry, Vector3, WebGLRenderer, BackSide, CircleGeometry,
  ACESFilmicToneMapping, MeshPhysicalMaterial, PMREMGenerator, MeshBasicMaterial, RepeatWrapping,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AREAS, inkOf } from '../shop/catalog.ts';
import type { Shape } from '../shop/types.ts';
import { tee } from './tee.ts';
import { drawArt, loadImage } from './art.ts';

export interface Look { readonly shape: Shape; readonly ink: string; readonly label: string; readonly image?: string | undefined }
function texture(look: Look, image: HTMLImageElement | undefined) {
  const [w, h] = AREAS[look.shape];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  if (look.shape === 'sticker') {
    c.fillStyle = '#eef3f1';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      c.save();
      c.translate(w * (0.27 + 0.46 * (i % 2)), h * (0.19 + 0.31 * Math.floor(i / 2)));
      const s = w * 0.4;
      c.beginPath();
      if (i % 3 === 0) c.arc(0, 0, s / 2, 0, 7); else c.roundRect(-s / 2, -s / 2, s, s, i % 3 === 1 ? 30 : 110);
      c.fillStyle = '#fff'; c.lineWidth = 18; c.strokeStyle = '#fff'; c.stroke(); c.clip();
      c.translate(-s / 2, -s / 2);
      drawArt(c, s, s, look.ink, look.label + i, image);
      c.restore();
    }
  } else drawArt(c, w, h, look.ink, look.label, image);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
let grain: CanvasTexture | undefined;
/** A plain weave as a height map: threads over and under, with the unevenness real cotton has. */
function weave() {
  if (grain) return grain;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  const data = c.createImageData(256, 256);
  let seed = 7;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    seed = (seed * 16807) % 2147483647;
    const over = (Math.floor(x / 4) + Math.floor(y / 4)) % 2;
    const round = Math.sin((((over ? x : y) % 4) + 0.5) * (Math.PI / 4));
    const v = 60 + round * 150 + (seed % 46);
    data.data.set([v, v, v, 255], (y * 256 + x) * 4);
  }
  c.putImageData(data, 0, 0);
  grain = new CanvasTexture(canvas);
  grain.wrapS = grain.wrapT = RepeatWrapping;
  grain.repeat.set(6, 6);
  return grain;
}
let tooth: CanvasTexture | undefined;
/** The fine, uneven surface of uncoated paper and card, so that flat print still catches the light. */
function paper() {
  if (tooth) return tooth;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  const data = c.createImageData(256, 256);
  let seed = 11;
  for (let i = 0; i < 256 * 256; i++) { seed = (seed * 16807) % 2147483647; const v = 100 + (seed % 70); data.data.set([v, v, v, 255], i * 4); }
  c.putImageData(data, 0, 0);
  tooth = new CanvasTexture(canvas);
  tooth.wrapS = tooth.wrapT = RepeatWrapping;
  tooth.repeat.set(3, 3);
  return tooth;
}
/** Cotton and canvas: matte, with the soft glow at grazing angles that fibres give. */
const cloth = (color: string, roughness = 0.85) => new MeshPhysicalMaterial({ color, roughness, side: DoubleSide, bumpMap: weave(), bumpScale: 0.6, sheen: 0.5, sheenRoughness: 0.7, sheenColor: '#ffffff' });
/** A soft patch of shade under the piece, so that it sits in a room and not on a flat backdrop. */
function shadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const fade = c.createRadialGradient(64, 64, 4, 64, 64, 64);
  fade.addColorStop(0, 'rgba(0,0,0,.55)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = fade;
  c.fillRect(0, 0, 128, 128);
  const patch = new Mesh(new PlaneGeometry(3, 3), new MeshBasicMaterial({ map: new CanvasTexture(canvas), transparent: true, depthWrite: false }));
  patch.rotation.x = -Math.PI / 2;
  patch.position.y = -1.32;
  return patch;
}
function bend(geometry: BufferGeometry, z: (x: number, y: number) => number) {
  const p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + z(p.getX(i), p.getY(i)));
  geometry.computeVertexNormals();
  return geometry;
}
const tube = (points: readonly (readonly [number, number, number])[], radius: number, material: MeshStandardMaterial) =>
  new Mesh(new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 40, radius, 10), material);

function build(look: Look, map: CanvasTexture): Group {
  const g = new Group();
  // Ink on cloth keeps the weave showing through. Ink on paper and card has a low silk shine.
  const fabric = look.shape === 'tee' || look.shape === 'tote';
  const print = new MeshPhysicalMaterial({ map, side: DoubleSide, ...(fabric ? { roughness: 0.82, bumpMap: weave(), bumpScale: 0.6, sheen: 0.3, sheenRoughness: 0.8 } : { roughness: 0.62, bumpMap: paper(), bumpScale: 0.35, clearcoat: 0.08, clearcoatRoughness: 0.35 }) });
  const [deep] = inkOf(look.ink);
  if (look.shape === 'poster' || look.shape === 'sticker') {
    g.add(new Mesh(bend(new PlaneGeometry(1.55, 2.19, 40, 1), (x) => 0.16 * Math.cos(x * 1.9)), print));
  } else if (look.shape === 'banner') {
    g.add(new Mesh(bend(new PlaneGeometry(2.6, 0.97, 60, 1), (x) => 0.09 * Math.sin(x * 3.6)), print));
    for (const x of [-1.34, 1.34]) { const pole = new Mesh(new CylinderGeometry(0.03, 0.03, 2, 16), cloth('#aab8b8', 0.3)); pole.position.set(x, -0.25, x > 0 ? -0.09 : 0.09); g.add(pole); }
  } else if (look.shape === 'tee') {
    g.add(tee(print, deep));
  } else if (look.shape === 'tote') {
    const s = new Outline();
    s.moveTo(-0.82, 0.55); s.lineTo(0.82, 0.55); s.lineTo(0.88, -1.05); s.quadraticCurveTo(0, -1.13, -0.88, -1.05); s.closePath();
    g.add(new Mesh(new ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.06, bevelSegments: 4 }), cloth('#ece3cf')));
    const front = new Mesh(new PlaneGeometry(1.18, 1.18), print);
    front.position.set(0, -0.28, 0.212);
    g.add(front);
    for (const z of [0.18, -0.03]) g.add(tube([[-0.42, 0.45, z], [-0.4, 0.95, z], [0, 1.28, z], [0.4, 0.95, z], [0.42, 0.45, z]], 0.035, cloth('#d9cdb2')));
  } else if (look.shape === 'mug') {
    const glaze = new MeshPhysicalMaterial({ color: '#f4f6f4', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, side: DoubleSide });
    g.add(new Mesh(new CylinderGeometry(0.78, 0.74, 1.5, 72, 1, true), new MeshPhysicalMaterial({ map, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 })));
    g.add(new Mesh(new CylinderGeometry(0.72, 0.68, 1.5, 72, 1, true), new MeshStandardMaterial({ color: deep, roughness: 0.3, side: BackSide })));
    const rim = tube(Array.from({ length: 25 }, (_, i) => [0.75 * Math.cos((i / 24) * Math.PI * 2), 0.75, 0.75 * Math.sin((i / 24) * Math.PI * 2)] as const), 0.03, glaze);
    const base = new Mesh(new CircleGeometry(0.74, 48), glaze);
    base.rotation.x = Math.PI / 2; base.position.y = -0.74;
    g.add(rim, base, tube([[0.74, 0.45, 0], [1.1, 0.48, 0], [1.24, 0.05, 0], [1.08, -0.4, 0], [0.72, -0.42, 0]], 0.085, glaze));
  } else if (look.shape === 'cards') {
    for (let i = 0; i < 4; i++) {
      const edge = cloth(deep, 0.5);
      const card = new Mesh(new BoxGeometry(1.9, 1.08, 0.035), [edge, edge, edge, edge, print, cloth('#f6f8f6')]);
      card.position.set(0.16 * (i - 1.5), 0.17 * (1.5 - i), 0.16 * (i - 1.5));
      card.rotation.z = 0.09 * (1.5 - i);
      g.add(card);
    }
  } else {
    const side = new MeshStandardMaterial({ map, roughness: 0.6 });
    g.add(new Mesh(new BoxGeometry(1.4, 1.1, 1.4), side));
    const lid = new Mesh(new BoxGeometry(1.5, 0.3, 1.5), cloth(deep, 0.5));
    lid.position.set(0, 0.68, 0);
    g.add(lid);
    const ribbon = new MeshStandardMaterial({ color: new Color(inkOf(look.ink)[2]), roughness: 0.4 });
    for (const [x, z] of [[0.16, 1.53], [1.53, 0.16]] as const) { const r = new Mesh(new BoxGeometry(x, 0.315, z), ribbon); r.position.copy(lid.position); g.add(r); }
  }
  return g;
}
function dispose(group: Group) {
  group.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    (o.geometry as BufferGeometry).dispose();
    for (const m of [o.material].flat() as MeshStandardMaterial[]) { m.map?.dispose(); m.dispose(); }
  });
}
const REST: Readonly<Record<Shape, readonly [number, number]>> = {
  poster: [0.06, -0.42], tee: [0.05, -0.35], tote: [0.06, -0.42], mug: [0.24, -2.1], sticker: [0.05, 0.4], cards: [0.2, -0.45], banner: [0.06, -0.35], box: [0.42, -0.68],
};
/** One scene that can be mounted live or used to photograph products for lists. */
export function makeStage(canvas?: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ ...(canvas ? { canvas } : {}), antialias: true, alpha: true, preserveDrawingBuffer: !canvas });
  // Light from a whole room, and film-like highlights, are what make glaze and cloth read as real.
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const maker = new PMREMGenerator(renderer);
  const room = maker.fromScene(new RoomEnvironment(), 0.04);
  maker.dispose();
  let lost = false;
  renderer.domElement.addEventListener('webglcontextlost', () => { lost = true; });
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 30);
  camera.position.z = 5.5;
  scene.environment = room.texture;
  scene.environmentIntensity = 0.55;
  scene.add(new AmbientLight('#ffffff', 0.35));
  scene.add(shadow());
  for (const [x, y, z, power] of [[2.5, 3, 4, 1.9], [-4, 1, 2, 0.6], [0, 2.5, -4, 1.4]] as const) { const light = new DirectionalLight('#ffffff', power); light.position.set(x, y, z); scene.add(light); }
  const pivot = new Group();
  scene.add(pivot);
  let held: Group | undefined;
  let asked = 0;
  return {
    pivot,
    lost: () => lost,
    size(w: number, h: number, ratio = 1) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.position.z = 5.5 / Math.min(1, camera.aspect);
      camera.updateProjectionMatrix();
    },
    async show(look: Look) {
      const turn = ++asked;
      const image = await loadImage(look.image);
      if (turn !== asked) return false;
      if (held) { pivot.remove(held); dispose(held); }
      held = build(look, texture(look, image));
      pivot.add(held);
      return true;
    },
    rest: (shape: Shape) => REST[shape],
    draw: () => renderer.render(scene, camera),
    photo: () => renderer.domElement.toDataURL('image/webp', 0.86),
    close() { asked++; if (held) dispose(held); room.dispose(); renderer.dispose(); if (canvas) renderer.forceContextLoss(); },
  };
}
const shots = new Map<string, string>();
let studio: ReturnType<typeof makeStage> | undefined;
let line: Promise<unknown> = Promise.resolve();
const keyOf = (l: Look) => [l.shape, l.ink, l.label, l.image?.length ?? 0, l.image?.slice(-40)].join('|');
/** A product photo, taken once and kept. Requests queue behind a single renderer. */
export function shoot(look: Look): Promise<string> {
  const key = keyOf(look);
  const job = line.then(async () => {
    const known = shots.get(key);
    if (known) return known;
    if (studio?.lost()) { studio.close(); studio = undefined; }
    studio ??= makeStage();
    studio.size(360, 360);
    await studio.show(look);
    const [x, y] = studio.rest(look.shape);
    studio.pivot.rotation.set(x, y, 0);
    studio.draw();
    const url = studio.photo();
    // A photo from a lost context is blank. Show it once at most, and take it again next time.
    if (studio.lost()) return url;
    if (shots.size > 80) shots.clear();
    shots.set(key, url);
    return url;
  });
  line = job.catch(() => undefined);
  return job;
}
