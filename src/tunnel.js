import * as THREE from 'three';

export const TUNNEL_DEPTH = 12;

export class Tunnel {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.points = [];
    this.n = 0;
    this.cum = [];
    this.perimeter = 0;
    this._v2a = new THREE.Vector2();
  }

  build(shapePoints, hue) {
    this.clear();
    this.group.position.z = 0;
    this.points = shapePoints.map((p) => new THREE.Vector2(p[0], p[1]));
    this.n = this.points.length;
    this.cum = [0];
    for (let i = 1; i <= this.n; i++) {
      const a = this.points[i - 1];
      const b = this.points[i % this.n];
      this.cum.push(this.cum[i - 1] + a.distanceTo(b));
    }
    this.perimeter = this.cum[this.n];

    const rimCol = new THREE.Color().setHSL(hue / 360, 0.32, 0.75);
    const railCol = new THREE.Color().setHSL(hue / 360, 0.28, 0.48);
    const dimCol = new THREE.Color().setHSL(hue / 360, 0.25, 0.34);

    this.group.add(this._loop(0, rimCol, 1));
    this.group.add(this._loop(-TUNNEL_DEPTH, dimCol, 0.55));
    this.group.add(this._rails(railCol));
    for (const z of [-3, -6, -9]) {
      this.group.add(this._loop(z, dimCol, 0.18));
    }
    this.buildAngleMap();
  }

  _vertsAt(z) {
    return this.points.map((p) => new THREE.Vector3(p.x, p.y, z));
  }

  _loop(z, color, opacity) {
    const ringVerts = this._vertsAt(z);
    const geo = new THREE.BufferGeometry().setFromPoints(ringVerts.concat([ringVerts[0]]));
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    return new THREE.Line(geo, mat);
  }

  _rails(color) {
    const verts = [];
    for (let i = 0; i < this.n; i++) {
      const p = this.points[i];
      verts.push(new THREE.Vector3(p.x, p.y, 0));
      verts.push(new THREE.Vector3(p.x, p.y, -TUNNEL_DEPTH));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(verts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.4 });
    return new THREE.LineSegments(geo, mat);
  }

  clear() {
    while (this.group.children.length) {
      const c = this.group.children.pop();
      c.geometry.dispose();
      c.material.dispose();
    }
  }

  vertex(i) {
    return this.points[((i % this.n) + this.n) % this.n];
  }

  buildAngleMap() {
    const N = 512;
    this.angleMap = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      this.angleMap[i] = this._rayArc(Math.cos(a), Math.sin(a));
    }
  }

  _rayArc(dx, dy) {
    let bestT = -1;
    let bestArc = 0;
    for (let i = 0; i < this.n; i++) {
      const p1 = this.points[i];
      const p2 = this.points[(i + 1) % this.n];
      const ex = p2.x - p1.x;
      const ey = p2.y - p1.y;
      const det = ex * dy - ey * dx;
      if (Math.abs(det) < 1e-9) continue;
      const t = (ex * p1.y - ey * p1.x) / det;
      const u = (dx * p1.y - dy * p1.x) / det;
      if (t > 0 && u >= 0 && u <= 1 && (bestT < 0 || t < bestT)) {
        bestT = t;
        bestArc = this.cum[i] + u * (this.cum[i + 1] - this.cum[i]);
      }
    }
    return bestArc;
  }

  sFromAngle(angle) {
    const TAU = Math.PI * 2;
    let a = angle % TAU;
    if (a < 0) a += TAU;
    const N = this.angleMap.length;
    const f = (a / TAU) * N;
    const i0 = Math.floor(f) % N;
    const i1 = (i0 + 1) % N;
    const t = f - Math.floor(f);
    return this.angleMap[i0] * (1 - t) + this.angleMap[i1] * t;
  }

  laneAtArc(s) {
    let ss = s % this.perimeter;
    if (ss < 0) ss += this.perimeter;
    let i = 0;
    while (i < this.n - 1 && this.cum[i + 1] <= ss) i++;
    return i;
  }

  laneMid(lane) {
    const a = this.vertex(lane);
    const b = this.vertex(lane + 1);
    return this._v2a.set((a.x + b.x) / 2, (a.y + b.y) / 2).clone();
  }

  midOnLane(laneFrac, out) {
    const lf = ((laneFrac % this.n) + this.n) % this.n;
    const l0 = Math.floor(lf);
    const t = lf - l0;
    const a = this.vertex(l0);
    const b = this.vertex(l0 + 1);
    out.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 0);
    return out;
  }

  arcCenterOfLane(lane) {
    const l = ((lane % this.n) + this.n) % this.n;
    const len = this.cum[l + 1] - this.cum[l];
    return this.cum[l] + len / 2;
  }

  sampleArc(s, outPos, outDir) {
    let ss = s % this.perimeter;
    if (ss < 0) ss += this.perimeter;
    let i = 0;
    while (i < this.n - 1 && this.cum[i + 1] <= ss) i++;
    const segLen = this.cum[i + 1] - this.cum[i] || 1e-6;
    const t = (ss - this.cum[i]) / segLen;
    const a = this.vertex(i);
    const b = this.vertex(i + 1);
    outPos.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 0.02);
    outDir.set(b.x - a.x, b.y - a.y).normalize();
    return this;
  }
}
