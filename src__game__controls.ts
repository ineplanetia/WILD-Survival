import type { Survival } from './Survival';

export class Controls {
  private events = new AbortController();
  private keys = new Set<string>();
  private drag: { id: number; x: number; y: number; moved: number; attack: boolean } | null = null;
  private locked = false;
  private holding = false;
  private holdTimer = 0;
  private active = true;
  sensitivity = 1;
  stick = { x: 0, y: 0, run: false };
  touchAttack = false;

  constructor(private canvas: HTMLCanvasElement, private game: Survival, pause: () => void, bag: () => void) {
    const { signal } = this.events;
    window.addEventListener('keydown', (event: KeyboardEvent) => {
      if (!this.active || event.metaKey || event.ctrlKey || event.altKey) return;
      const code = event.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft'].includes(code)) event.preventDefault();
      this.keys.add(code);
      if (event.repeat) return;
      if (code.startsWith('Digit')) {
        const n = Number(code.slice(5));
        if (n >= 1 && n <= 9) game.selectHotbar(n - 1);
        if (n === 0) game.selected = -1;
      }
      switch (code) {
        case 'Space': game.jump(); break;
        case 'KeyF': game.use(); break;
        case 'KeyQ': game.selected = -1; break;
        case 'Tab': event.preventDefault(); bag(); break;
      }
    }, { signal });
    window.addEventListener('keyup', e => this.keys.delete(e.code), { signal });
    canvas.addEventListener('contextmenu', e => e.preventDefault(), { signal });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas;
      if (was && !this.locked && this.active) pause();
    }, { signal });
    document.addEventListener('mousemove', e => {
      if (this.locked && this.active) this.pan(e.movementX, e.movementY, false);
    }, { signal });
    canvas.addEventListener('wheel', e => {
      if (!this.active) return;
      e.preventDefault();
      const current = game.selected < 0 ? 0 : game.selected;
      const next = (current + (e.deltaY > 0 ? 1 : -1) + 9) % 9;
      game.equipInSlot(next);
    }, { passive: false, signal });
    canvas.addEventListener('pointerdown', e => {
      if (!this.active || this.drag) return;
      e.preventDefault();
      if (e.button === 2) { game.selected = -1; return; }
      if (this.locked) {
        if (e.button === 0) { this.holding = true; game.use(); }
        return;
      }
      canvas.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, attack: e.button === 0 };
      if (e.button === 0) {
        this.holdTimer = window.setTimeout(() => {
          if (this.drag && this.drag.moved < 7) { this.holding = true; game.use(); }
        }, 190);
      }
    }, { signal });
    canvas.addEventListener('pointermove', e => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id || !this.active || this.locked) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      d.moved += Math.hypot(dx, dy);
      this.pan(dx, dy, e.pointerType !== 'mouse');
      d.x = e.clientX;
      d.y = e.clientY;
    }, { signal });
    const finish = (e: PointerEvent) => {
      if (this.drag && this.drag.id !== e.pointerId) return;
      if (this.active && e.type === 'pointerup' && !this.holding && this.drag?.attack && this.drag.moved < 7) {
        game.use();
        if (e.pointerType === 'mouse' && canvas.requestPointerLock && !this.locked) {
          try { void canvas.requestPointerLock()?.catch(() => {}); } catch { /* Drag look stays available. */ }
        }
      }
      this.holding = false;
      this.drag = null;
      clearTimeout(this.holdTimer);
    };
    canvas.addEventListener('pointerup', finish, { signal });
    canvas.addEventListener('pointercancel', finish, { signal });
  }

  pan(dx: number, dy: number, touch: boolean) {
    const scale = (touch ? 3.1 / Math.max(370, this.canvas.clientWidth * 0.64) : 0.0035) * this.sensitivity;
    this.game.look(dx * scale, dy * scale);
  }

  jump() { if (this.active) this.game.jump(); }
  attack() { if (this.active) this.game.use(); }

  setActive(active: boolean) {
    this.active = active;
    if (active) return;
    this.keys.clear();
    this.drag = null;
    this.holding = this.touchAttack = this.locked = false;
    this.stick = { x: 0, y: 0, run: false };
    clearTimeout(this.holdTimer);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  update(dt: number) {
    if (!this.active) return;
    const key = (code: string) => this.keys.has(code) ? 1 : 0;
    const turn = dt * 2.35 * this.sensitivity;
    this.game.look((key('ArrowRight') - key('ArrowLeft')) * turn, (key('ArrowDown') - key('ArrowUp')) * turn * 0.73);
    this.game.update(dt, {
      forward: key('KeyW') - key('KeyS') - this.stick.y,
      right: key('KeyD') - key('KeyA') + this.stick.x,
      sprint: this.stick.run || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      using: this.holding || this.touchAttack || this.keys.has('KeyF'),
    });
  }

  dispose() {
    this.setActive(false);
    this.events.abort();
  }
}
