const TAU = Math.PI * 2;

function ring(n, fn) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const p = fn(a);
    if (Array.isArray(p)) pts.push(p);
    else pts.push([Math.cos(a) * p, Math.sin(a) * p]);
  }
  return pts;
}

function superellipse(a, e) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const k = 2 / e;
  return [Math.sign(c) * Math.pow(Math.abs(c), k), Math.sign(s) * Math.pow(Math.abs(s), k)];
}

function polyR(a, sides) {
  const sector = TAU / sides;
  let t = a % sector;
  if (t < 0) t += sector;
  t -= sector / 2;
  return Math.cos(Math.PI / sides) / Math.cos(t);
}

function angleDist(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return Math.abs(d);
}

export const SHAPES = [
  { name: 'CIRCLE', points: ring(16, () => 1) },
  { name: 'SQUARE', points: ring(16, (a) => superellipse(a, 4)) },
  { name: 'HEXAGON', points: ring(12, (a) => polyR(a, 6)) },
  {
    name: 'PLUS',
    points: [
      [-0.42, 1], [0.42, 1], [0.42, 0.42], [1, 0.42],
      [1, -0.42], [0.42, -0.42], [0.42, -1], [-0.42, -1],
      [-0.42, -0.42], [-1, -0.42], [-1, 0.42], [-0.42, 0.42]
    ]
  },
  { name: 'ARROWHEAD', points: ring(10, (a) => 0.75 - 0.3 * Math.sin(a)) },
  { name: 'STAR', points: ring(16, (a) => 1 - 0.55 * Math.pow(0.5 + 0.5 * Math.cos(a * 8), 2)) },
  { name: 'FLOWER', points: ring(18, (a) => 0.78 + 0.22 * Math.cos(a * 6)) },
  {
    name: 'HORSESHOE',
    points: ring(16, (a) => {
      const d = angleDist(a, Math.PI / 2);
      return 0.85 - 0.32 * Math.exp(-(d * d) / (2 * 0.35 * 0.35));
    })
  },
  {
    name: 'BAR',
    points: [
      [-1, 0.42], [-0.34, 0.42], [0.34, 0.42], [1, 0.42],
      [1, -0.42], [0.34, -0.42], [-0.34, -0.42], [-1, -0.42]
    ]
  },
  { name: 'DIAMOND', points: ring(12, (a) => polyR(a, 4)) }
];
