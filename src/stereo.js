import * as THREE from 'three';

const VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAG = /* glsl */`
uniform sampler2D mapLeft;
uniform sampler2D mapRight;
uniform float shift;
varying vec2 vUv;
void main() {
  vec3 l = texture2D(mapLeft, vUv + vec2(shift, 0.0)).rgb;
  vec3 r = texture2D(mapRight, vUv - vec2(shift, 0.0)).rgb;
  gl_FragColor = vec4(l.r, r.g, r.b, 1.0);
  #include <colorspace_fragment>
}`;

export class AnaglyphRenderer {
  constructor(renderer, opts = {}) {
    this.renderer = renderer;
    this.eyeSeparation = opts.eyeSeparation ?? 0.055;
    this.zeroParallaxDepth = opts.zeroParallaxDepth ?? 2.4;
    this.rtL = null;
    this.rtR = null;
    this.camL = new THREE.PerspectiveCamera();
    this.camR = new THREE.PerspectiveCamera();
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
    );
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        mapLeft: { value: null },
        mapRight: { value: null },
        shift: { value: 0 }
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false
    });
    this.quad = new THREE.Mesh(this.geo, this.material);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.cam = new THREE.Camera();
    this._right = new THREE.Vector3();
    this.resize(
      renderer.domElement.clientWidth || window.innerWidth,
      renderer.domElement.clientHeight || window.innerHeight,
      renderer.getPixelRatio()
    );
  }

  resize(width, height, pixelRatio) {
    const dw = Math.max(2, Math.floor(width * pixelRatio));
    const dh = Math.max(2, Math.floor(height * pixelRatio));
    if (this.rtL) this.rtL.dispose();
    if (this.rtR) this.rtR.dispose();
    this.rtL = new THREE.WebGLRenderTarget(dw, dh);
    this.rtR = new THREE.WebGLRenderTarget(dw, dh);
    this.dw = dw;
    this.dh = dh;
  }

  setBaseCamera(cam) {
    const focalPx = (this.dh * 0.5) / Math.tan(THREE.MathUtils.degToRad(cam.fov) * 0.5);
    for (const c of [this.camL, this.camR]) {
      c.fov = cam.fov;
      c.near = cam.near;
      c.far = cam.far;
      c.aspect = cam.aspect;
      c.updateProjectionMatrix();
      c.position.copy(cam.position);
      c.quaternion.copy(cam.quaternion);
    }
    this._right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    const half = this.eyeSeparation * 0.5;
    this.camL.position.addScaledVector(this._right, -half);
    this.camR.position.addScaledVector(this._right, half);
    const shiftPx = (focalPx * this.eyeSeparation) / (2 * this.zeroParallaxDepth);
    this.material.uniforms.shift.value = shiftPx / this.dw;
  }

  render(scene) {
    const r = this.renderer;
    r.setRenderTarget(this.rtL);
    r.render(scene, this.camL);
    r.setRenderTarget(this.rtR);
    r.render(scene, this.camR);
    r.setRenderTarget(null);
    this.material.uniforms.mapLeft.value = this.rtL.texture;
    this.material.uniforms.mapRight.value = this.rtR.texture;
    r.render(this.scene, this.cam);
  }

  dispose() {
    this.rtL?.dispose();
    this.rtR?.dispose();
    this.geo.dispose();
    this.material.dispose();
  }
}
