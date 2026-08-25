import * as THREE from 'three';

export const SCORE = { flipper: 150, tanker: 100, spiker: 50, fuseball: 250 };
const RIM_Z = -0.08;

function laneDiff(a, b, n) {
  let d = (a - b) % n;
  if (d > n / 2) d -= n;
  if (d < -n / 2) d += n;
  return d;
}

function wrapLane(l, n) {
  return ((l % n) + n) % n;
}

function geomFromPairs(pairs) {
  const verts = [];
  for (const [x1, y1, x2, y2] of pairs) {
    verts.push(new THREE.Vector3(x1, y1, 0));
    verts.push(new THREE.Vector3(x2, y2, 0));
  }
  return new THREE.BufferGeometry().setFromPoints(verts);
}

function octaEdges(r) {
  const v = [
    [r, 0, 0], [-r, 0, 0],
    [0, r, 0], [0, -r, 0],
    [0, 0, r], [0, 0, -r]
  ];
  const pairs = [
    [0, 2], [0, 3], [1, 2], [1, 3],
    [0, 4], [0, 5], [1, 4], [1, 5],
    [2, 4], [2, 5], [3, 4], [3, 5]
  ];
  const verts = [];
  for (const [a, b] of pairs) {
    verts.push(new THREE.Vector3(...v[a]));
    verts.push(new THREE.Vector3(...v[b]));
  }
  return new THREE.BufferGeometry().setFromPoints(verts);
}

let GEO = null;
let MAT = null;

function initShared() {
  if (GEO) return;
  GEO = {
    flipper: geomFromPairs([
      [-0.2, 0.14, 0, 0], [0, 0, 0.2, 0.14],
      [-0.2, -0.14, 0, 0], [0, 0, 0.2, -0.14],
      [-0.2, 0.14, -0.2, -0.14], [0.2, 0.14, 0.2, -0.14]
    ]),
    tanker: octaEdges(0.17),
    spiker: geomFromPairs([
      [-0.16, -0.1, 0, 0.13], [0, 0.13, 0.16, -0.1]
    ])
  };
  const ico = new THREE.IcosahedronGeometry(0.13, 0);
  GEO.fuseball = new THREE.EdgesGeometry(ico);
  ico.dispose();
  MAT = {
    flipper: new THREE.LineBasicMaterial({ color: 0xffd23c }),
    tanker: new THREE.LineBasicMaterial({ color: 0xff5ce6 }),
    spiker: new THREE.LineBasicMaterial({ color: 0x51ff7e }),
    fuseball: new THREE.LineBasicMaterial({ color: 0x8fd4ff })
  };
}

class Enemy {
  constructor(type, lane, z, speed, level) {
    this.type = type;
    this.lane = lane;
    this.z = z;
    this.speed = speed;
    this.level = level;
    this.alive = true;
    this.mode = 'travel';
    this.flipT = 1.2 + Math.random() * 0.8;
    this.laneFrom = lane;
    this.animDiff = 0;
    this.animT = -1;
    this.dropT = 0.4;
    this.restT = 0.5;
    this.transitT = -1;
    this.vIdx = lane;
    this.vFrom = lane;
    this.spin = Math.random() * Math.PI;
  }

  isAnimating() {
    return this.animT >= 0;
  }

  laneCoord() {
    if (this.animT < 0) return this.lane;
    const t = Math.min(1, this.animT);
    const s = t * t * (3 - 2 * t);
    return this.laneFrom + this.animDiff * s;
  }
}

export class EnemyManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.list = [];
    this._pos = new THREE.Vector3();
    initShared();
  }

  get count() {
    return this.list.length;
  }

  clear() {
    for (const e of this.list) {
      e.alive = false;
      this.group.remove(e.mesh);
    }
    this.list.length = 0;
  }

  spawn(type, lane, z, level) {
    let speed;
    switch (type) {
      case 'flipper': speed = Math.min(1.5 + level * 0.12, 3.1); break;
      case 'tanker': speed = Math.min(1.15 + level * 0.06, 2.1); break;
      case 'spiker': speed = Math.min(1.05 + level * 0.07, 2.2); break;
      default: speed = Math.min(0.9 + level * 0.05, 1.8);
    }
    const e = new Enemy(type, lane, z, speed, level);
    e.mesh = new THREE.LineSegments(GEO[type], MAT[type]);
    e.mesh.frustumCulled = false;
    this.group.add(e.mesh);
    this.list.push(e);
    return e;
  }

  hitTest(lane, zPrev, zCur, game) {
    const lo = Math.min(zPrev, zCur) - 0.18;
    const hi = Math.max(zPrev, zCur) + 0.18;
    for (const e of this.list) {
      if (!e.alive || e.z < lo || e.z > hi) continue;
      if (e.type === 'fuseball') {
        if (e.transitT >= 0) continue;
        if (lane !== e.vIdx && lane !== wrapLane(e.vIdx - 1, game.tunnel.n)) continue;
      } else if (e.lane !== lane) {
        continue;
      }
      this.kill(e, game);
      return true;
    }
    return false;
  }

  kill(e, game) {
    if (!e.alive) return;
    e.alive = false;
    this.group.remove(e.mesh);
    const col = MAT[e.type].color.getHex();
    game.particles.explode(e.mesh.position, col, e.type === 'tanker' ? 34 : 24, e.type === 'fuseball' ? 3.2 : 2.4);
    game.addScore(SCORE[e.type]);
    game.sfx.enemyDie();
    if (e.type === 'tanker') {
      const n = game.tunnel.n;
      const z = Math.min(e.z, -1.2);
      this.spawn('flipper', wrapLane(e.lane - 1, n), z, e.level);
      this.spawn('flipper', wrapLane(e.lane + 1, n), z, e.level);
      game.sfx.tankerSplit();
    }
  }

  killAll(game) {
    for (const e of [...this.list]) this.kill(e, game);
    this.list = this.list.filter((e) => e.alive);
  }

  cullDeep(minZ) {
    for (const e of this.list) {
      if (e.z < minZ) {
        e.alive = false;
        this.group.remove(e.mesh);
      }
    }
    this.list = this.list.filter((e) => e.alive);
  }

  update(dt, game) {
    const tunnel = game.tunnel;
    const player = game.player;
    const frozen = game.state === 'playing' && game.grace > 0;
    for (const e of this.list) {
      if (!e.alive) continue;
      if (!frozen) this._advance(e, dt, game);

      if (e.type === 'fuseball') {
        const a = tunnel.vertex(e.vFrom);
        const b = tunnel.vertex(e.vIdx);
        const t = e.transitT < 0 ? 1 : Math.min(1, e.transitT);
        const s = t * t * (3 - 2 * t);
        this._pos.set(a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s, e.z);
        const j = 0.85 + Math.random() * 0.4;
        e.mesh.scale.setScalar(j);
      } else {
        tunnel.midOnLane(e.laneCoord(), this._pos);
        this._pos.z = e.z;
        if (e.type === 'flipper') {
          e.spin += dt * (e.isAnimating() ? 14 : 2.2);
          e.mesh.rotation.z = e.spin;
        } else if (e.type === 'tanker') {
          e.mesh.rotation.x += dt * 1.6;
          e.mesh.rotation.y += dt * 0.9;
        }
      }
      e.mesh.position.copy(this._pos);
    }
    if (this.list.some((e) => !e.alive)) {
      this.list = this.list.filter((e) => e.alive);
    }
  }

  _startFlip(e, dir, n) {
    e.laneFrom = e.lane;
    e.animDiff = dir;
    e.lane = wrapLane(e.lane + dir, n);
    e.animT = 0;
  }

  _advance(e, dt, game) {
    const n = game.tunnel.n;
    const player = game.player;

    if (e.animT >= 0) {
      e.animT += dt / 0.11;
      if (e.animT >= 1) e.animT = -1;
    }
    if (e.transitT >= 0) {
      e.transitT += dt / 0.28;
      if (e.transitT >= 1) {
        e.transitT = -1;
        e.mode = 'rest';
        e.restT = 0.45 + Math.random() * 0.4;
      }
    }

    switch (e.type) {
      case 'flipper': this._advFlipper(e, dt, game, n, player); break;
      case 'tanker': e.z += e.speed * dt; break;
      case 'spiker': this._advSpiker(e, dt, game, n, player); break;
      case 'fuseball': this._advFuseball(e, dt, game, n, player); break;
    }

    if (
      e.z > -0.25 &&
      player.alive &&
      game.state === 'playing' &&
      game.grace <= 0 &&
      this._threatens(e, player, n)
    ) {
      game.killPlayer();
    }
  }

  _threatens(e, player, n) {
    if (e.type === 'fuseball') {
      return e.vIdx === player.lane || e.vIdx === wrapLane(player.lane + 1, n);
    }
    return e.lane === player.lane;
  }

  _advFlipper(e, dt, game, n, player) {
    if (e.mode === 'travel') {
      e.z += e.speed * dt;
      e.flipT -= dt;
      if (e.flipT <= 0) {
        e.flipT = 1.4 + Math.random();
        if (!e.isAnimating() && e.z < -1.5 && Math.random() < 0.65) {
          this._startFlip(e, Math.random() < 0.5 ? -1 : 1, n);
        }
      }
      if (e.z >= RIM_Z) {
        e.z = RIM_Z;
        e.mode = 'hunt';
        e.flipT = 0.35;
      }
    } else {
      e.flipT -= dt;
      if (e.flipT <= 0 && !e.isAnimating()) {
        const diff = laneDiff(player.lane, e.lane, n);
        const dir = diff === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(diff);
        this._startFlip(e, dir, n);
        e.flipT = Math.max(0.26, 0.5 - e.level * 0.02);
        if (e.z > -2.5) game.sfx.flip();
      }
    }
  }

  _advSpiker(e, dt, game, n, player) {
    if (e.z < RIM_Z) {
      e.z += e.speed * 0.72 * dt;
      if (e.z >= RIM_Z) e.z = RIM_Z;
    }
    e.dropT -= dt;
    if (e.dropT <= 0) {
      e.dropT = 0.42;
      if (!game.spikes.hasNear(e.lane, e.z, 0.35)) {
        game.addSpike(e.lane, e.z);
      }
      if (e.z >= RIM_Z - 0.01 && !e.isAnimating() && Math.random() < 0.3) {
        const diff = laneDiff(player.lane, e.lane, n);
        const dir = diff === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(diff);
        this._startFlip(e, dir, n);
      }
    }
  }

  _advFuseball(e, dt, game, n, player) {
    e.z += e.speed * 0.85 * dt;
    if (e.z > RIM_Z) e.z = RIM_Z;
    if (e.mode === 'rest') {
      e.restT -= dt;
      if (e.restT <= 0 && e.transitT < 0) {
        const diff = laneDiff(player.lane, e.vIdx, n);
        const dir = Math.abs(diff) < 0.5 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(diff);
        e.vFrom = e.vIdx;
        e.vIdx = wrapLane(e.vIdx + dir, n);
        e.transitT = 0;
        e.mode = 'transit';
      }
    }
  }
}
