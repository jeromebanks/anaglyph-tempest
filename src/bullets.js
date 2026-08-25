import * as THREE from 'three';
import { TUNNEL_DEPTH } from './tunnel.js';

const MAX_BULLETS = 48;
export const BULLET_SPEED = 30;

export class BulletSystem {
  constructor(scene) {
    this.scene = scene;
    this.bullets = [];
    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(MAX_BULLETS * 6), 3);
    this.geo.setAttribute('position', this.posAttr);
    this.mesh = new THREE.LineSegments(
      this.geo,
      new THREE.LineBasicMaterial({ color: 0xffffff })
    );
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  fire(x, y, lane) {
    if (this.bullets.length >= MAX_BULLETS) return false;
    this.bullets.push({ x, y, z: -0.05, lane });
    return true;
  }

  update(dt, game) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      const zPrev = b.z;
      b.z -= BULLET_SPEED * dt;
      let consumed = false;

      for (const s of [...game.spikes.list]) {
        if (s.lane === b.lane && Math.abs(s.z - b.z) < 0.42) {
          game.destroySpike(s);
          consumed = true;
          break;
        }
      }
      if (!consumed) {
        const killed = game.enemies.hitTest(b.lane, zPrev, b.z, game);
        if (killed) consumed = true;
      }
      if (consumed || b.z < -TUNNEL_DEPTH - 0.5) {
        this.bullets.splice(i, 1);
      }
    }
    this._rebuild();
  }

  _rebuild() {
    const arr = this.posAttr.array;
    const n = Math.min(this.bullets.length, MAX_BULLETS);
    for (let i = 0; i < n; i++) {
      const b = this.bullets[i];
      arr[i * 6] = b.x;
      arr[i * 6 + 1] = b.y;
      arr[i * 6 + 2] = b.z + 0.85;
      arr[i * 6 + 3] = b.x;
      arr[i * 6 + 4] = b.y;
      arr[i * 6 + 5] = b.z;
    }
    this.geo.setDrawRange(0, n * 2);
    this.posAttr.needsUpdate = true;
  }

  clear() {
    this.bullets.length = 0;
    this._rebuild();
  }
}

const MAX_SPIKES = 160;

export class SpikeSystem {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(MAX_SPIKES * 6), 3);
    this.geo.setAttribute('position', this.posAttr);
    this.mesh = new THREE.LineSegments(
      this.geo,
      new THREE.LineBasicMaterial({ color: 0xff8830 })
    );
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  add(lane, z) {
    if (this.list.length >= MAX_SPIKES) return;
    for (const s of this.list) {
      if (s.lane === lane && Math.abs(s.z - z) < 0.35) return;
    }
    this.list.push({ lane, z });
    this._rebuild();
  }

  hasNear(lane, z, radius) {
    return this.list.some((s) => s.lane === lane && Math.abs(s.z - z) < radius && s.z > -TUNNEL_DEPTH + 0.2);
  }

  anyOnLaneNearRim(lane, rimZ) {
    return this.list.some((s) => s.lane === lane && s.z > rimZ);
  }

  pruneNearRim(zMin) {
    const before = this.list.length;
    this.list = this.list.filter((s) => s.z < zMin);
    if (this.list.length !== before) this._rebuild();
  }

  remove(s) {
    const i = this.list.indexOf(s);
    if (i >= 0) {
      this.list.splice(i, 1);
      this._rebuild();
    }
  }

  _rebuild() {
    const arr = this.posAttr.array;
    const n = Math.min(this.list.length, MAX_SPIKES);
    for (let i = 0; i < n; i++) {
      const s = this.list[i];
      const mid = this.tunnel ? this.tunnel.laneMid(s.lane) : { x: 0, y: 0 };
      arr[i * 6] = mid.x;
      arr[i * 6 + 1] = mid.y;
      arr[i * 6 + 2] = s.z;
      arr[i * 6 + 3] = mid.x;
      arr[i * 6 + 4] = mid.y;
      arr[i * 6 + 5] = s.z - 0.55;
    }
    this.geo.setDrawRange(0, n * 2);
    this.posAttr.needsUpdate = true;
  }

  setTunnel(tunnel) {
    this.tunnel = tunnel;
  }

  clear() {
    this.list.length = 0;
    this._rebuild();
  }
}
