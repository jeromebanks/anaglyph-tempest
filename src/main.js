import * as THREE from 'three';
import { AnaglyphRenderer } from './stereo.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { Tunnel, TUNNEL_DEPTH } from './tunnel.js';
import { SHAPES } from './shapes.js';
import { Player } from './player.js';
import { EnemyManager } from './enemies.js';
import { BulletSystem, SpikeSystem } from './bullets.js';
import { Particles } from './effects.js';

const $id = (id) => document.getElementById(id);

class Game {
  constructor() {
    const w = window.innerWidth;
    const h = window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(w, h);
    this.renderer.setClearColor(0x000000, 1);
    $id('app').appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x000000, 5, 18);

    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.1, 50);
    this.camera.position.set(0, 0, 1.6);

    this.stereo = new AnaglyphRenderer(this.renderer, {
      eyeSeparation: 0.036,
      zeroParallaxDepth: 1.35
    });

    this.input = new Input();
    this.input.onKeyDown = () => this.sfx?.ensure();
    this.input.attach();

    this.sfx = new Sfx();

    this.mouse = { x: w / 2, y: h / 2, fire: false, moved: false };
    this.cx = w / 2;
    this.cy = h / 2;
    this.renderer.domElement.style.cursor = 'crosshair';
    window.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.moved = true;
    });
    window.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.sfx?.ensure();
      if (this.state === 'attract' || this.state === 'gameover') {
        this.startGame();
        return;
      }
      this.mouse.fire = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.fire = false;
    });
    document.addEventListener('fullscreenchange', () => {
      this.onResize();
    });

    this.tunnel = new Tunnel(this.scene);
    this.enemies = new EnemyManager(this.scene);
    this.bullets = new BulletSystem(this.scene);
    this.spikes = new SpikeSystem(this.scene);
    this.particles = new Particles(this.scene);
    this.player = new Player(this.scene);
    this.initStars();

    this.el = {
      score: $id('hud-score'),
      mid: $id('hud-mid'),
      right: $id('hud-right'),
      msgWrap: $id('msg-wrap'),
      msgMain: $id('msg-main'),
      msgSub: $id('msg-sub'),
      msgPrompt: $id('msg-prompt'),
      flash: $id('flash'),
      mute: $id('mute-ind')
    };

    this.state = 'attract';
    this.paused = false;
    this.stateT = 0;
    this.score = 0;
    this.lives = 3;
    this.level = 1;
    this.nextExtra = 20000;
    this.quota = 0;
    this.spawned = 0;
    this.spawnTimer = 0;
    this.lastSpawnLane = -1;
    this.zapUsed = false;
    this.grace = 0;

    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing' && !this.paused) {
        this.paused = true;
        this.showMsg('PAUSED', '', false);
      }
    });

    this.clock = new THREE.Clock();
    this.toAttract();
    this.renderer.setAnimationLoop(() => this.frame());
    window.game = this;
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.cx = w / 2;
    this.cy = h / 2;
    this.stereo.resize(w, h, this.renderer.getPixelRatio());
  }

  toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }

  toAttract() {
    this.state = 'attract';
    this.player.setVisible(false);
    this.enemies.clear();
    this.bullets.clear();
    this.spikes.clear();
    this.particles.clear();
    this.buildTunnel(1);
    this.showMsg('ANAGLYPH TEMPEST', 'A STEREO TUNNEL SHOOTER', true);
    this.updateHud();
  }

  buildTunnel(levelNum) {
    const shape = SHAPES[(levelNum - 1) % SHAPES.length];
    const hue = (188 + (levelNum - 1) * 47) % 360;
    this.currentShapeName = shape.name;
    this.tunnel.group.rotation.z = 0;
    this.tunnel.build(shape.points, hue);
    this.spikes.setTunnel(this.tunnel);
  }

  beginLevel() {
    this.buildTunnel(this.level);
    this.enemies.clear();
    this.bullets.clear();
    this.spikes.clear();
    this.particles.clear();
    this.prepareLevel();
    this.player.setLevel(this.tunnel, (188 + (this.level - 1) * 47) % 360);
    this.state = 'levelstart';
    this.stateT = 1.7;
    this.showMsg(`LEVEL ${this.level}`, this.currentShapeName, false);
    this.updateHud();
  }

  prepareLevel() {
    this.quota = Math.min(8 + this.level * 3, 40);
    this.spawned = 0;
    this.spawnTimer = 1.1;
    this.lastSpawnLane = -1;
    this.zapUsed = false;
    this.grace = 0;
    this.paused = false;
    this.updateHud();
  }

  startWarp() {
    this.enemies.clear();
    this.bullets.clear();
    this.spikes.clear();
    this.particles.clear();
    this.warpPhase = 0;
    this.warpT = 0;
    this.trailT = 0;
    this.state = 'warp';
    this.sfx.warpLaunch();
  }

  initStars() {
    const N = 320;
    this.starCount = N;
    const pos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      const x = (Math.random() * 2 - 1) * 26;
      const y = (Math.random() * 2 - 1) * 26;
      const z = -70 + Math.random() * 85;
      pos[i * 6] = x;
      pos[i * 6 + 1] = y;
      pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x;
      pos[i * 6 + 4] = y;
      pos[i * 6 + 5] = z - 1;
    }
    const geo = new THREE.BufferGeometry();
    this.starAttr = new THREE.BufferAttribute(pos, 3);
    geo.setAttribute('position', this.starAttr);
    this.stars = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({
        color: 0xaaccee,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      })
    );
    this.stars.frustumCulled = false;
    this.stars.visible = false;
    this.scene.add(this.stars);
  }

  updateStars(dt, speed) {
    if (speed <= 0) return;
    const arr = this.starAttr.array;
    const len = Math.min(3.2, 0.25 + speed * 0.045);
    for (let i = 0; i < this.starCount; i++) {
      const j = i * 6;
      arr[j + 2] += speed * dt;
      if (arr[j + 2] > 15) arr[j + 2] -= 85;
      arr[j + 5] = arr[j + 2] - len;
    }
    this.starAttr.needsUpdate = true;
  }

  updateWarp(dt) {
    this.warpT += dt;
    const T = this.warpT;
    const player = this.player;

    if (this.warpPhase === 0) {
      const p = Math.min(1, T / 1.1);
      player.mesh.position.z = -(p * p) * 45;
      player.mesh.rotateZ(dt * 6 * (1 + p * 8));
      this.trailT -= dt;
      if (this.trailT <= 0) {
        this.trailT = 0.05;
        this.particles.explode(player.mesh.position, 0x88ccff, 3, 0.6, 0.5);
      }
      if (p >= 1) {
        this.warpPhase = 1;
        this.warpT = 0;
        this.stars.visible = true;
        this.sfx.warpWhoosh();
      }
    } else if (this.warpPhase === 1) {
      const p = Math.min(1, T / 1.6);
      this.tunnel.group.position.z = p * p * 5;
      this.updateStars(dt, 70 * Math.sin(p * Math.PI));
      if (p >= 1) {
        this.warpPhase = 2;
        this.warpT = 0;
        this.buildTunnel(this.level);
        this.prepareLevel();
        this.tunnel.group.position.z = -90;
        const n = this.tunnel.n;
        const lane = player.lane % n;
        player.lane = lane;
        player.prevLane = lane;
        player.tunnel = this.tunnel;
        player.s = this.tunnel.arcCenterOfLane(lane);
        player.targetS = player.s;
        this.showMsg(`LEVEL ${this.level}`, this.currentShapeName, false);
      }
    } else if (this.warpPhase === 2) {
      const p = Math.min(1, T / 1.5);
      const e = 1 - Math.pow(1 - p, 3);
      this.tunnel.group.position.z = -90 * (1 - e);
      this.updateStars(dt, 70 * (1 - e));
      player.place();
      player.mesh.position.z = this.tunnel.group.position.z + 0.02;
      player.mesh.rotateZ(dt * 10 * (1 - p));
      if (p >= 1) {
        this.warpPhase = 3;
        this.warpT = 0;
        this.stars.visible = false;
        this.tunnel.group.position.z = 0;
        this.sfx.levelUp();
      }
    } else {
      player.place();
      if (this.warpT >= 0.4) {
        this.sfx.warpArrive();
        this.state = 'playing';
        this.grace = 0.8;
        this.hideMsg();
      }
    }
  }

  startGame() {
    this.score = 0;
    this.lives = 3;
    this.level = 1;
    this.nextExtra = 20000;
    this.sfx.ensure();
    this.beginLevel();
  }

  showMsg(main, sub, prompt) {
    this.el.msgMain.textContent = main;
    this.el.msgSub.textContent = sub || '';
    this.el.msgPrompt.classList.toggle('hidden', !prompt);
    this.el.msgWrap.classList.remove('hidden');
  }

  hideMsg() {
    this.el.msgWrap.classList.add('hidden');
  }

  updateHud() {
    this.el.score.textContent = `SCORE ${String(this.score).padStart(6, '0')}`;
    this.el.right.textContent = `LVL ${String(this.level).padStart(2, '0')}`;
    this.el.mid.textContent = '\u25B2'.repeat(Math.max(0, this.lives));
  }

  addScore(n) {
    this.score += n;
    while (this.score >= this.nextExtra) {
      this.lives++;
      this.nextExtra += 20000;
      this.sfx.extraLife();
    }
    this.updateHud();
  }

  addSpike(lane, z) {
    this.spikes.add(lane, z);
  }

  destroySpike(s) {
    this.spikes.remove(s);
    this.addScore(10);
    this.sfx.tone({ f0: 720, f1: 190, dur: 0.06, type: 'square', vol: 0.28 });
  }

  checkSpikeEntry(lane) {
    if (this.state === 'playing' && this.grace <= 0 && this.spikes.anyOnLaneNearRim(lane, -0.55)) {
      this.killPlayer();
    }
  }

  killPlayer() {
    if (this.state !== 'playing') return;
    this.state = 'dying';
    this.stateT = 1.7;
    this.player.setVisible(false);
    const p = this.player.pos.clone();
    p.z = 0.05;
    this.particles.explode(p, 0xaaddff, 70, 3.6, 1.25);
    this.particles.explode(p, 0xff8844, 40, 2.2, 0.9);
    this.sfx.playerDie();
  }

  afterDeath() {
    this.lives--;
    this.updateHud();
    if (this.lives <= 0) {
      this.gameOver();
      return;
    }
    this.enemies.cullDeep(-4.5);
    this.spikes.pruneNearRim(-1.4);
    this.grace = 1.4;
    this.player.setVisible(true);
    this.state = 'playing';
  }

  gameOver() {
    this.state = 'gameover';
    this.showMsg('GAME OVER', `FINAL SCORE ${this.score}`, true);
  }

  fireZapper() {
    if (this.zapUsed || this.enemies.count === 0) return;
    this.zapUsed = true;
    this.enemies.killAll(this);
    this.sfx.zapper();
    const f = this.el.flash;
    f.classList.remove('on');
    void f.offsetWidth;
    f.classList.add('on');
  }

  pickType() {
    const l = this.level;
    const weights = [['flipper', 10]];
    if (l >= 2) weights.push(['tanker', 4]);
    if (l >= 3) weights.push(['spiker', 3]);
    if (l >= 4) weights.push(['fuseball', 3]);
    let total = 0;
    for (const [, wt] of weights) total += wt;
    let r = Math.random() * total;
    for (const [type, wt] of weights) {
      r -= wt;
      if (r <= 0) return type;
    }
    return 'flipper';
  }

  pickLane() {
    const n = this.tunnel.n;
    let lane;
    do {
      lane = Math.floor(Math.random() * n);
    } while (lane === this.lastSpawnLane && n > 1);
    this.lastSpawnLane = lane;
    return lane;
  }

  updateSpawner(dt) {
    if (this.spawned >= this.quota) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    const interval = Math.max(0.85, 2.1 - this.level * 0.09);
    this.spawnTimer = interval * (0.7 + Math.random() * 0.6);
    let burst = 1;
    if (Math.random() < Math.min(0.08 + this.level * 0.03, 0.35)) burst = 2;
    for (let k = 0; k < burst && this.spawned < this.quota; k++) {
      this.enemies.spawn(this.pickType(), this.pickLane(), -TUNNEL_DEPTH - k * 0.9, this.level);
      this.spawned++;
    }
    this.sfx.spawnThud();
  }

  updatePlaying(dt) {
    if (this.input.hit('KeyP')) {
      this.paused = true;
      this.showMsg('PAUSED', '', false);
      return;
    }
    if (this.grace > 0) this.grace -= dt;
    this.player.update(dt, this);
    if (this.grace <= 0) this.updateSpawner(dt);
    this.enemies.update(dt, this);
    if (this.state !== 'playing') return;
    this.bullets.update(dt, this);
    if (this.input.hit('KeyZ')) this.fireZapper();
    if (this.spawned >= this.quota && this.enemies.count === 0) {
      this.addScore(this.level * 100);
      this.level++;
      this.startWarp();
    }
  }

  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.update(dt);
    this.stereo.setBaseCamera(this.camera);
    this.stereo.render(this.scene);
    this.input.endFrame();
  }

  update(dt) {
    if (this.input.hit('KeyM')) {
      const muted = this.sfx.toggleMute();
      this.el.mute.classList.toggle('hidden', !muted);
    }
    if (this.input.hit('KeyF')) {
      this.toggleFullscreen();
    }

    switch (this.state) {
      case 'attract':
        this.tunnel.group.rotation.z += dt * 0.12;
        if (this.input.hit('Enter')) this.startGame();
        break;

      case 'levelstart':
        this.stateT -= dt;
        if (this.stateT <= 0) {
          this.state = 'playing';
          this.hideMsg();
        }
        break;

      case 'playing':
        this.updatePlaying(dt);
        break;

      case 'warp':
        this.updateWarp(dt);
        break;

      case 'dying':
        this.stateT -= dt;
        if (this.stateT <= 0) this.afterDeath();
        break;

      case 'gameover':
        this.tunnel.group.rotation.z += dt * 0.12;
        if (this.input.hit('Enter')) this.startGame();
        break;
    }

    this.particles.update(dt);
  }
}

new Game();
