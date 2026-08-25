import * as THREE from 'three';

export class Player {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.mat = new THREE.LineBasicMaterial({ color: 0xffffff });
    const g = new THREE.BufferGeometry();
    const claw = [
      [-0.3, 0.02, -0.1, -0.22],
      [0.3, 0.02, 0.1, -0.22],
      [-0.3, 0.02, 0.3, 0.02],
      [-0.06, 0.02, 0, -0.14],
      [0.06, 0.02, 0, -0.14]
    ];
    const verts = [];
    for (const [x1, y1, x2, y2] of claw) {
      verts.push(new THREE.Vector3(x1, y1, 0));
      verts.push(new THREE.Vector3(x2, y2, 0));
    }
    g.setFromPoints(verts);
    this.mesh = new THREE.LineSegments(g, this.mat);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.tunnel = null;
    this.lane = 0;
    this.prevLane = 0;
    this.s = 0;
    this.targetS = 0;
    this.cool = 0;
    this.repeatT = 0;
    this.alive = false;
    this.pos = new THREE.Vector3();
    this._dir2 = new THREE.Vector2();
    this._m4 = new THREE.Matrix4();
    this._zAxis = new THREE.Vector3(0, 0, 1);
  }

  setLevel(tunnel, hue) {
    this.tunnel = tunnel;
    this.mat.color.setHSL(hue / 360, 0.55, 0.85);
    this.s = tunnel.arcCenterOfLane(Math.floor(tunnel.n / 2));
    this.targetS = this.s;
    this.lane = tunnel.laneAtArc(this.s);
    this.prevLane = this.lane;
    this.cool = 0;
    this.alive = true;
    this.setVisible(true);
    this.place();
  }

  setVisible(v) {
    this.alive = v;
    this.group.visible = v;
  }

  update(dt, game) {
    if (!this.alive || !this.tunnel) return;
    const inp = game.input;
    const tunnel = this.tunnel;
    const perim = tunnel.perimeter;
    const laneArc = perim / tunnel.n;

    let keyDir = 0;
    if (inp.hit('ArrowLeft') || inp.hit('KeyA')) keyDir = -1;
    else if (inp.hit('ArrowRight') || inp.hit('KeyD')) keyDir = 1;
    if (keyDir !== 0) {
      this.repeatT = 0.16;
    } else {
      const leftHeld = inp.down('ArrowLeft') || inp.down('KeyA');
      const rightHeld = inp.down('ArrowRight') || inp.down('KeyD');
      if (leftHeld || rightHeld) {
        this.repeatT -= dt;
        if (this.repeatT <= 0) {
          keyDir = leftHeld ? -1 : 1;
          this.repeatT = 0.16;
        }
      }
    }
    if (keyDir !== 0) {
      this.targetS += keyDir * laneArc;
    }

    const m = game.mouse;
    if (m.moved) {
      m.moved = false;
      const dxm = m.x - game.cx;
      const dym = game.cy - m.y;
      if (dxm * dxm + dym * dym > 100) {
        this.targetS = tunnel.sFromAngle(Math.atan2(dym, dxm));
      }
    }

    let d = this.targetS - this.s;
    d %= perim;
    if (d > perim / 2) d -= perim;
    if (d < -perim / 2) d += perim;
    const ease = 1 - Math.exp(-16 * dt);
    let step = d * ease;
    if (Math.abs(d) < laneArc * 0.02) step = d;
    this.s += step;
    if (this.s < 0) this.s += perim;
    if (this.s >= perim) this.s -= perim;
    this.targetS = this.s + (d - step);
    if (this.targetS < 0) this.targetS += perim;
    if (this.targetS >= perim) this.targetS -= perim;

    this.lane = tunnel.laneAtArc(this.s);
    if (this.lane !== this.prevLane) {
      this.prevLane = this.lane;
      if (game.state === 'playing' && game.grace <= 0) {
        game.checkSpikeEntry(this.lane);
      }
    }

    this.cool -= dt;
    if (
      (inp.down('Space') || inp.down('KeyW') || m.fire) &&
      this.cool <= 0 &&
      game.state === 'playing'
    ) {
      this.fire(game);
    }

    this.place();
  }

  fire(game) {
    const p = this.pos;
    if (game.bullets.fire(p.x, p.y, this.lane)) {
      this.cool = 0.21;
      game.sfx.shoot();
    }
  }

  place() {
    if (!this.tunnel) return;
    this.tunnel.sampleArc(this.s, this.pos, this._dir2);
    const radial = this._radial || (this._radial = new THREE.Vector2());
    radial.copy(this.pos).normalize();
    this._m4.makeBasis(
      new THREE.Vector3(this._dir2.x, this._dir2.y, 0),
      new THREE.Vector3(radial.x, radial.y, 0),
      this._zAxis
    );
    this.mesh.quaternion.setFromRotationMatrix(this._m4);
    this.mesh.position.copy(this.pos);
    this.mesh.position.x += radial.x * 0.05;
    this.mesh.position.y += radial.y * 0.05;
    this.mesh.position.z = 0.02;
  }
}
