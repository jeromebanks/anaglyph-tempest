import * as THREE from 'three';
import { SHAPES } from '../src/shapes.js';
import { Tunnel } from '../src/tunnel.js';
import { SpikeSystem } from '../src/bullets.js';

class FakeScene {
  add() {}
  remove() {}
}

let failures = 0;
const assert = (cond, msg) => {
  if (!cond) {
    failures++;
    console.error('FAIL:', msg);
  }
};

for (const s of SHAPES) {
  assert(s.points.length >= 8, `${s.name} has ${s.points.length} points`);
  for (const [x, y] of s.points) {
    assert(Number.isFinite(x) && Number.isFinite(y), `${s.name} non-finite point`);
  }
  const rMax = Math.max(...s.points.map(([x, y]) => Math.hypot(x, y)));
  assert(rMax > 0.5 && rMax < 1.5, `${s.name} radius out of range: ${rMax}`);
  let crossings = 0;
  for (let i = 0; i < s.points.length; i++) {
    const [x1, y1] = s.points[i];
    const [x2, y2] = s.points[(i + 1) % s.points.length];
    if (y1 > 0 !== y2 > 0) {
      const ix = x1 + ((0 - y1) / (y2 - y1)) * (x2 - x1);
      if (ix > 0) crossings++;
    }
  }
  assert(crossings % 2 === 1, `${s.name} origin not inside polygon`);
}

const t = new Tunnel(new FakeScene());
t.build(SHAPES[0].points, 200);
assert(t.n === 16, `circle lanes ${t.n}`);

for (let lane = 0; lane < t.n; lane++) {
  const mid = t.laneMid(lane);
  const arc = t.arcCenterOfLane(lane);
  const p = new THREE.Vector3();
  const d = new THREE.Vector2();
  t.sampleArc(arc, p, d);
  const err = Math.hypot(p.x - mid.x, p.y - mid.y);
  assert(err < 1e-6, `arc center mismatch lane ${lane}: ${err}`);
  assert(Math.abs(d.length() - 1) < 1e-6, `tangent not unit lane ${lane}`);
}

const wrap = new THREE.Vector3();
t.midOnLane(-1.5, wrap);
assert(Number.isFinite(wrap.x), 'midOnLane wraps negatives');
t.midOnLane(t.n + 2.25, wrap);
assert(Number.isFinite(wrap.x), 'midOnLane wraps overflow');

for (const shape of SHAPES) {
  t.build(shape.points, 200);
  for (let lane = 0; lane < t.n; lane++) {
    const arc = t.arcCenterOfLane(lane);
    assert(t.laneAtArc(arc) === lane, `${shape.name} laneAtArc(arcCenter(${lane})) != ${lane}`);
    const mid = t.laneMid(lane);
    const ang = Math.atan2(mid.y, mid.x);
    const s = t.sFromAngle(ang);
    const back = t.laneAtArc(s);
    const p = new THREE.Vector3();
    const d2 = new THREE.Vector2();
    t.sampleArc(s, p, d2);
    const err = Math.hypot(p.x - mid.x, p.y - mid.y);
    assert(err < 0.05, `${shape.name} angle->arc->pos err lane ${lane}: ${err.toFixed(4)} (lane ${back})`);
  }
  assert(
    Math.abs(t.sFromAngle(-1) - t.sFromAngle(-1 + Math.PI * 2)) < 1e-6,
    `${shape.name} sFromAngle not periodic`
  );
}

const sp = new SpikeSystem(new FakeScene());
sp.setTunnel(t);
sp.add(3, -4);
sp.add(3, -4.1);
assert(sp.list.length === 1, `dedupe failed: ${sp.list.length}`);
assert(sp.hasNear(3, -4.05, 0.35), 'hasNear miss');
assert(!sp.anyOnLaneNearRim(3, -0.55), 'near-rim false positive');
sp.pruneNearRim(-1.4);
assert(sp.list.length === 1, 'prune removed deep spike');

console.log(failures === 0 ? 'ALL SMOKE TESTS PASSED' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
