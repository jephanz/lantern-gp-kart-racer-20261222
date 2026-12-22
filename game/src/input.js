// Keyboard + touch input. Keys are tracked as held state for driving, with
// edge events queued for one-shot actions (item, pause, mute, restart).

const KEYMAP = {
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  ArrowUp: "gas", KeyW: "gas",
  ArrowDown: "brake", KeyS: "brake",
  ShiftLeft: "drift", ShiftRight: "drift", KeyK: "drift",
  Space: "item", KeyJ: "item", KeyE: "item",
};

export class Input {
  constructor(onFirstTouch) {
    this.held = { left: false, right: false, gas: false, brake: false, drift: false, item: false };
    this.pressed = new Set();
    this.onFirstTouch = onFirstTouch;
    window.addEventListener("keydown", (ev) => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(ev.code)) ev.preventDefault();
      const action = KEYMAP[ev.code];
      if (action && !this.held[action]) this.pressed.add(action);
      if (action) this.held[action] = true;
      if (!ev.repeat) this.pressed.add(ev.code);
      this.onFirstTouch();
    });
    window.addEventListener("keyup", (ev) => {
      const action = KEYMAP[ev.code];
      if (action) this.held[action] = false;
    });
    window.addEventListener("blur", () => {
      for (const k of Object.keys(this.held)) this.held[k] = false;
    });
    this.bindTouch("t-left", "left");
    this.bindTouch("t-right", "right");
    this.bindTouch("t-gas", "gas");
    this.bindTouch("t-brake", "brake");
    this.bindTouch("t-drift", "drift");
    this.bindTouch("t-item", "item");
  }

  bindTouch(id, action) {
    const el = document.getElementById(id);
    if (!el) return;
    const down = (ev) => {
      ev.preventDefault();
      if (!this.held[action]) this.pressed.add(action);
      this.held[action] = true;
      this.onFirstTouch();
    };
    const up = (ev) => {
      ev.preventDefault();
      this.held[action] = false;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointerleave", up);
    el.addEventListener("pointercancel", up);
  }

  consume(action) {
    if (this.pressed.has(action)) {
      this.pressed.delete(action);
      return true;
    }
    return false;
  }

  endFrame() {
    this.pressed.clear();
  }
}
