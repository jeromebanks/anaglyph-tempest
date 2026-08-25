const CAPTURED = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'Space', 'KeyA', 'KeyD', 'KeyZ', 'KeyP', 'KeyM', 'Enter'
]);

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    this.onKeyDown = null;
    this._kd = (e) => {
      if (CAPTURED.has(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      this.onKeyDown?.(e.code);
    };
    this._ku = (e) => {
      this.keys.delete(e.code);
    };
    this._blur = () => {
      this.keys.clear();
    };
  }

  attach() {
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    window.addEventListener('blur', this._blur);
  }

  detach() {
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
    window.removeEventListener('blur', this._blur);
  }

  down(code) {
    return this.keys.has(code);
  }

  hit(code) {
    return this.pressed.has(code);
  }

  endFrame() {
    this.pressed.clear();
  }
}
