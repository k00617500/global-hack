import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Group, Mesh, MeshStandardMaterial, DoubleSide, PlaneGeometry, Shape as Outline, ShapeGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** A soft garment: the flat pattern is cut into small triangles, then puffed and draped. */
function pattern() {
  const s = new Outline();
  s.moveTo(-0.3, 1.02); s.bezierCurveTo(-0.24, 0.74, 0.24, 0.74, 0.3, 1.02);
  s.bezierCurveTo(0.48, 0.98, 0.66, 0.92, 0.78, 0.82); // shoulder
  s.bezierCurveTo(1.0, 0.64, 1.18, 0.38, 1.3, 0.14); // outer sleeve
  s.quadraticCurveTo(1.14, 0.02, 0.94, -0.02); // cuff
  s.quadraticCurveTo(0.82, 0.14, 0.68, 0.24); // under the arm
  s.bezierCurveTo(0.6, -0.14, 0.62, -0.6, 0.68, -1.08);
  s.quadraticCurveTo(0, -1.17, -0.68, -1.08);
  s.bezierCurveTo(-0.62, -0.6, -0.6, -0.14, -0.68, 0.24);
  s.quadraticCurveTo(-0.82, 0.14, -0.94, -0.02);
  s.quadraticCurveTo(-1.14, 0.02, -1.3, 0.14);
  s.bezierCurveTo(-1.18, 0.38, -1.0, 0.64, -0.78, 0.82);
  s.bezierCurveTo(-0.66, 0.92, -0.48, 0.98, -0.3, 1.02);
  return s;
}
/** Splits the longest side until every side is short, so neighbours always share their new points. */
function fine(flat: BufferGeometry, most = 0.06) {
  const p = flat.getAttribute('position');
  const out: number[] = [];
  const cut = (a: Vector2, b: Vector2, c: Vector2) => {
    const ab = a.distanceToSquared(b), bc = b.distanceToSquared(c), ca = c.distanceToSquared(a);
    const long = Math.max(ab, bc, ca);
    if (long <= most * most) { out.push(a.x, a.y, 0, b.x, b.y, 0, c.x, c.y, 0); return; }
    if (long === ab) { const m = a.clone().lerp(b, 0.5); cut(a, m, c); cut(m, b, c); }
    else if (long === bc) { const m = b.clone().lerp(c, 0.5); cut(b, m, a); cut(m, c, a); }
    else { const m = c.clone().lerp(a, 0.5); cut(c, m, b); cut(m, a, b); }
  };
  for (let i = 0; i < p.count; i += 3) cut(...([0, 1, 2].map((k) => new Vector2(p.getX(i + k), p.getY(i + k))) as [Vector2, Vector2, Vector2]));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  return mergeVertices(g);
}
/** How far the cloth stands out at a point: rounded at every edge, with a few folds where cotton hangs. */
function drape(edge: readonly Vector2[]) {
  const near = (x: number, y: number) => {
    let best = Infinity;
    for (let i = 0; i < edge.length; i++) {
      const a = edge[i]!, b = edge[(i + 1) % edge.length]!;
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(x - a.x - t * dx, y - a.y - t * dy));
    }
    return best;
  };
  return (x: number, y: number) => {
    const d = Math.min(1, near(x, y) / 0.26);
    const puff = 0.15 * Math.sqrt(d * (2 - d));
    const waist = 0.022 * Math.sin(y * 10 + x * 5) * Math.exp(-((y + 0.62) ** 2) * 9);
    const arm = 0.026 * Math.sin((Math.abs(x) + y) * 17) * Math.exp(-((Math.abs(x) - 0.58) ** 2 + (y - 0.2) ** 2) * 16);
    return puff + (waist + arm + 0.012 * Math.sin(x * 6.5) * (1 - y) * 0.5) * d;
  };
}
const line = (points: readonly Vector3[], radius: number, material: MeshStandardMaterial) =>
  new Mesh(new TubeGeometry(new CatmullRomCurve3([...points]), 48, radius, 8), material);

/** The cloth is the same for every ink, and cutting it is the slow part, so it is done once. */
function cut() {
  const shape = pattern();
  const z = drape(shape.getPoints(10));
  const flat = new ShapeGeometry(shape, 10).toNonIndexed();
  const front = fine(flat);
  flat.dispose();
  const p = front.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, z(p.getX(i), p.getY(i)));
  const back = front.clone();
  const q = back.getAttribute('position');
  for (let i = 0; i < q.count; i++) q.setZ(i, -q.getZ(i));
  front.computeVertexNormals();
  back.computeVertexNormals();
  return { z, halves: [front, back] };
}
let shared: ReturnType<typeof cut> | undefined;

export function tee(print: MeshStandardMaterial, trim: string): Group {
  const g = new Group();
  const cotton = new MeshStandardMaterial({ color: '#eef1ee', roughness: 0.94, side: DoubleSide });
  const seam = new MeshStandardMaterial({ color: '#d5dbd7', roughness: 0.9 });
  shared ??= cut();
  const { z, halves } = shared;
  for (const half of halves) g.add(new Mesh(half.clone(), cotton));
  const chest = new PlaneGeometry(0.76, 0.87, 24, 28);
  chest.translate(0, -0.06, 0);
  const c = chest.getAttribute('position');
  for (let i = 0; i < c.count; i++) c.setZ(i, z(c.getX(i), c.getY(i)) + 0.007);
  chest.computeVertexNormals();
  g.add(new Mesh(chest, print));
  // The inside of the back, seen through the neck, then the ribbed collar around it.
  const neck = new Outline();
  neck.moveTo(-0.3, 1.02); neck.bezierCurveTo(-0.24, 0.74, 0.24, 0.74, 0.3, 1.02); neck.quadraticCurveTo(0, 0.94, -0.3, 1.02);
  const inside = new Mesh(new ShapeGeometry(neck, 16), new MeshStandardMaterial({ color: '#c6cdc9', roughness: 1, side: DoubleSide }));
  inside.position.z = -0.02;
  const rib = new MeshStandardMaterial({ color: trim, roughness: 0.8 });
  const at = (x: number, y: number, lift = 0.012) => new Vector3(x, y, z(x, y) + lift);
  g.add(inside,
    line([[-0.3, 1.02], [-0.2, 0.86], [0, 0.81], [0.2, 0.86], [0.3, 1.02]].map(([x, y]) => at(x!, y!, 0.02)), 0.03, rib),
    line([[-0.3, 1.02], [0, 0.97], [0.3, 1.02]].map(([x, y]) => at(x!, y!, -0.01)), 0.022, rib));
  for (const s of [-1, 1]) {
    g.add(line([[0.72, 0.84], [0.66, 0.58], [0.66, 0.4], [0.69, 0.25]].map(([x, y]) => at(s * x!, y!, 0.001)), 0.006, seam),
      line([[1.22, 0.16], [1.1, 0.08], [0.93, 0.04]].map(([x, y]) => at(s * x!, y!, 0.001)), 0.005, seam));
  }
  g.add(line([-0.62, -0.31, 0, 0.31, 0.62].map((x) => at(x, -1.04 - 0.07 * (1 - (x / 0.65) ** 2), 0.001)), 0.005, seam));
  return g;
}
