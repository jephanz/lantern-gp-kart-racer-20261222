// Race simulation: eight karts on a segment track, AI rivals with named
// styles, twelve lantern-box items, drift boost, slipstream, hazards and
// shortcuts. Pure logic, no drawing — render.js reads this state each frame.

import { RACERS, ITEMS, LAPS_PER_RACE } from "./data.js";
import { buildTrack, segmentAt, SEG_LEN, seededRandom } from "./track.js";

export const MAX_SPEED = 1460;
const ACCEL = 660;
const BRAKE = 1150;
const DRAG = 260;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function makeRacer(def, gridSlot, solo) {
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2 === 0 ? -0.42 : 0.42;
  return {
    def,
    name: def.name,
    isPlayer: def.style === "player",
    progress: solo ? 0 : -row * 620 - 300,
    x: solo ? 0 : col,
    speed: 0,
    steerVis: 0,
    lap: 1,
    lapStart: 0,
    lastLap: null,
    bestLap: null,
    finished: false,
    finishTime: null,
    item: null,
    itemWait: 0,
    boost: 0,
    spin: 0,
    shield: 0,
    star: 0,
    magnet: 0,
    umbrella: 0,
    rainSlip: 0,
    drifting: false,
    driftDir: 0,
    driftCharge: 0,
    slipCharge: 0,
    coins: 0,
    offroad: false,
    inShortcut: false,
    hazardNow: false,
    aiLane: col,
    aiLaneTimer: 0,
    aiPhase: gridSlot * 1.37,
    place: gridSlot + 1,
  };
}

export class Race {
  constructor(trackDef, options = {}) {
    this.trackDef = trackDef;
    this.mode = options.mode || "gp";
    this.laps = options.laps || LAPS_PER_RACE;
    this.solo = !!options.solo;
    this.rand = seededRandom(options.seed || 12345);
    this.track = buildTrack(trackDef, options.seed || 7);
    const gridOrder = [3, 0, 5, 1, 6, 2, 7, 4];
    this.racers = this.solo
      ? [makeRacer(RACERS[0], 0, true)]
      : gridOrder.map((defIdx, slot) => makeRacer(RACERS[defIdx], slot, false));
    this.player = this.racers.find((r) => r.isPlayer);
    this.traps = [];
    this.shots = [];
    this.events = [];
    this.time = 0;
    this.state = "countdown";
    this.countdown = 3.4;
    this.countBeeped = 4;
    this.gasHeldFor = 0;
    this.waveActive = false;
    this.toast = "";
    this.toastTimer = 0;
    this.updatePlaces();
  }

  emit(type, racer, extra = {}) {
    this.events.push({ type, racer, ...extra });
  }

  say(text) {
    this.toast = text;
    this.toastTimer = 2.6;
  }

  updatePlaces() {
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((r, i) => { r.place = i + 1; });
    return sorted;
  }

  rankings() {
    return this.updatePlaces();
  }

  respawnPlayer() {
    const p = this.player;
    p.x = 0;
    p.speed = Math.min(p.speed, MAX_SPEED * 0.35);
    p.spin = Math.max(p.spin, 0.25);
    this.say("Respawn ke tengah lintasan!");
  }

  update(dt, input) {
    this.toastTimer = Math.max(0, this.toastTimer - dt);
    if (this.state === "countdown") {
      this.countdown -= dt;
      const whole = Math.ceil(this.countdown);
      if (whole !== this.countBeeped && whole >= 0 && whole <= 3) {
        this.countBeeped = whole;
        this.emit("beep", this.player, { final: whole === 0 });
      }
      if (input.gas) this.gasHeldFor += dt; else this.gasHeldFor = 0;
      if (this.countdown <= 0) {
        this.state = "racing";
        this.emit("beep", this.player, { final: true });
        if (this.gasHeldFor > 0.08 && this.gasHeldFor < 0.62) {
          this.player.boost = 1.25;
          this.say("MINI-TURBO START! 🔥");
          this.emit("boost", this.player);
        } else if (this.gasHeldFor >= 0.62) {
          this.player.spin = 0.7;
          this.say("Ban selip! Gas terlalu awal…");
          this.emit("hit", this.player);
        } else {
          this.say("GO! Kejar Monsoon Cup!");
        }
      }
      return;
    }
    if (this.state !== "racing") return;
    this.time += dt;
    this.waveActive = this.trackDef.hazard === "wave" && Math.sin(this.time * 0.55) > 0.35;

    for (const racer of this.racers) {
      if (racer.isPlayer) this.drivePlayer(racer, dt, input);
      else this.driveAI(racer, dt);
    }
    this.collideRacers(dt);
    this.updateTraps(dt);
    this.updateShots(dt);
    for (const box of this.track.boxes) box.respawn = Math.max(0, box.respawn - dt);
    this.updatePlaces();
    if (this.player.finished && this.state === "racing") {
      this.state = "finished";
      this.emit("finish", this.player);
    }
  }

  topSpeed(racer, seg) {
    let top = MAX_SPEED * racer.def.speed;
    top *= 1 + Math.min(10, racer.coins) * 0.006;
    if (racer.boost > 0) top *= 1.38;
    if (racer.star > 0) top *= 1.22;
    if (racer.slipCharge > 0.35) top *= 1.1;
    if (racer.rainSlip > 0) top *= 0.82;
    if (racer.offroad && !racer.inShortcut) top *= 0.46;
    if (seg.hazard && racer.umbrella <= 0) {
      if (this.trackDef.hazard === "ash") top *= 0.8;
      if (this.trackDef.hazard === "plank") top *= 0.86;
      if (this.trackDef.hazard === "wave" && this.waveActive) top *= 0.78;
    }
    return top;
  }

  moveRacer(racer, dt, steer, gas, brake) {
    const seg = segmentAt(this.track, racer.progress);
    const speedRatio = racer.speed / MAX_SPEED;
    racer.offroad = Math.abs(racer.x) > seg.width;
    racer.inShortcut = !!(
      seg.shortcut && this.trackDef.shortcut &&
      Math.sign(racer.x) === this.trackDef.shortcut.side &&
      Math.abs(racer.x) > seg.width && Math.abs(racer.x) < 1.85
    );
    racer.hazardNow = seg.hazard;

    for (const key of ["boost", "shield", "star", "magnet", "umbrella", "rainSlip"]) {
      racer[key] = Math.max(0, racer[key] - dt);
    }

    if (racer.spin > 0) {
      racer.spin -= dt;
      racer.speed = Math.max(0, racer.speed - BRAKE * 0.85 * dt);
      racer.x += Math.sin(this.time * 22 + racer.aiPhase) * dt * 0.7;
    } else {
      const top = this.topSpeed(racer, seg);
      if (gas) racer.speed += ACCEL * racer.def.accel * dt * (racer.boost > 0 ? 1.7 : 1);
      else racer.speed -= DRAG * dt;
      if (brake) racer.speed -= BRAKE * dt;
      if (racer.speed > top) racer.speed = Math.max(top, racer.speed - DRAG * 1.6 * dt);
      racer.speed = clamp(racer.speed, 0, MAX_SPEED * 1.55);

      const grip = racer.rainSlip > 0 ? 0.45 : 1;
      const steerPower = 2.35 * racer.def.handling * grip * (racer.drifting ? 1.45 : 1);
      racer.x += steer * steerPower * dt * clamp(speedRatio * 1.6, 0.12, 1);
      // Centrifugal push throws the kart wide on a bend.
      racer.x -= seg.curve * speedRatio * speedRatio * dt * 0.30 * (2 - racer.def.handling);
      if (seg.hazard && racer.umbrella <= 0 && racer.speed > MAX_SPEED * 0.3) {
        if (this.trackDef.hazard === "puddle") racer.x += Math.sin(this.time * 9 + racer.aiPhase) * dt * 1.5;
        if (this.trackDef.hazard === "wave" && this.waveActive) racer.x += dt * 1.1;
        if (this.trackDef.hazard === "plank") racer.x += Math.sin(this.time * 17 + racer.aiPhase) * dt * 0.8;
      }
    }
    racer.steerVis += ((racer.drifting ? racer.driftDir : steer) - racer.steerVis) * Math.min(1, dt * 9);

    const prev = racer.progress;
    const gain = racer.speed * dt * (racer.inShortcut ? 1.38 : 1);
    racer.progress += gain;
    if (Math.abs(racer.x) > 2.7) {
      racer.x = clamp(racer.x, -1.2, 1.2);
      racer.speed *= 0.45;
      if (racer.isPlayer) this.say("Keluar jauh! Ditarik balik ke lintasan.");
    }
    this.crossPickups(racer, prev);
    this.crossTraps(racer, prev);

    const lapNow = Math.floor(racer.progress / this.track.length) + 1;
    if (lapNow > racer.lap && racer.progress > 0) {
      const lapTime = this.time - racer.lapStart;
      if (racer.lap >= 1 && lapTime > 5) {
        racer.lastLap = lapTime;
        if (!racer.bestLap || lapTime < racer.bestLap) racer.bestLap = lapTime;
        if (racer.isPlayer) {
          this.emit("lap", racer, { lap: lapNow, lapTime });
          this.say(lapNow > this.laps ? "FINISH!" : `Lap ${lapNow}/${this.laps} — ${lapTime.toFixed(2)}s`);
        }
      }
      racer.lap = lapNow;
      racer.lapStart = this.time;
      if (lapNow > this.laps && !racer.finished) {
        racer.finished = true;
        racer.finishTime = this.time;
      }
    }
  }

  drivePlayer(p, dt, input) {
    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const wantDrift = input.drift && steer !== 0 && p.speed > MAX_SPEED * 0.42 && p.spin <= 0;
    if (wantDrift) {
      if (!p.drifting) { p.drifting = true; p.driftDir = steer; p.driftCharge = 0; }
      const seg = segmentAt(this.track, p.progress);
      const bonus = Math.sign(seg.curve) === -p.driftDir ? 1.5 : 1;
      p.driftCharge += dt * bonus;
    } else if (p.drifting) {
      p.drifting = false;
      const tier = p.driftCharge >= 2.3 ? 3 : p.driftCharge >= 1.4 ? 2 : p.driftCharge >= 0.65 ? 1 : 0;
      if (tier > 0) {
        p.boost = Math.max(p.boost, 0.55 + tier * 0.5);
        this.say(`DRIFT BOOST x${tier}!`);
        this.emit("boost", p);
      }
      p.driftCharge = 0;
    }
    if (input.itemPressed && p.item) this.useItem(p);
    this.updateSlipstream(p, dt);
    this.moveRacer(p, dt, steer, input.gas, input.brake);
  }

  driveAI(r, dt) {
    const seg = segmentAt(this.track, r.progress);
    const ahead = segmentAt(this.track, r.progress + SEG_LEN * 9);
    r.aiLaneTimer -= dt;
    if (r.aiLaneTimer <= 0) {
      r.aiLaneTimer = 1.2 + this.rand() * 2.2;
      if (r.def.style === "aggressive") {
        const prey = this.racers.filter((o) => o !== r && o.progress > r.progress && o.progress - r.progress < 2600)
          .sort((a, b) => a.progress - b.progress)[0];
        r.aiLane = prey ? prey.x : (this.rand() * 1.2 - 0.6);
      } else if (r.def.style === "drifter") {
        r.aiLane = clamp(-Math.sign(ahead.curve || 1) * 0.62, -0.75, 0.75);
      } else {
        r.aiLane = this.rand() * 1.3 - 0.65;
      }
      // Dodge a trap sitting in the lane ahead.
      for (const trap of this.traps) {
        const d = trap.progress - r.progress;
        if (d > 0 && d < 1500 && Math.abs(trap.x - r.aiLane) < 0.45) r.aiLane = trap.x > 0 ? -0.65 : 0.65;
      }
      // Steer for an item box when empty-handed.
      if (!r.item) {
        for (const box of this.track.boxes) {
          const boxPos = box.seg * SEG_LEN;
          const rel = ((boxPos - (r.progress % this.track.length)) + this.track.length) % this.track.length;
          if (rel > 0 && rel < 4200 && box.respawn <= 0) { r.aiLane = box.x; break; }
        }
      }
    }
    const steer = clamp((r.aiLane - r.x) * 2.4, -1, 1);
    const curveSlow = 1 - Math.abs(ahead.curve) * 0.038 * (2.1 - r.def.handling);
    const rubber = clamp(1 + (this.player.progress - r.progress) / 90000, 0.93, 1.07);
    const target = MAX_SPEED * r.def.speed * curveSlow * rubber *
      (r.boost > 0 ? 1.35 : 1) * (r.star > 0 ? 1.2 : 1);
    const gas = r.speed < target;
    const brake = r.speed > target * 1.14 && Math.abs(ahead.curve) > 3.4;

    // Drifters charge through bends and fire the boost on exit.
    if (r.def.style === "drifter" && Math.abs(seg.curve) > 2.2 && r.speed > MAX_SPEED * 0.5) {
      r.drifting = true;
      r.driftDir = Math.sign(seg.curve) || 1;
      r.driftCharge += dt;
    } else if (r.drifting) {
      r.drifting = false;
      if (r.driftCharge > 0.8) r.boost = Math.max(r.boost, 0.9);
      r.driftCharge = 0;
    }

    if (r.item) {
      r.itemWait -= dt;
      const eager = r.def.style === "spammer" ? 0.25 : 1.4;
      if (r.itemWait <= 0 && this.rand() < dt / eager) this.useItem(r);
    }
    this.updateSlipstream(r, dt);
    this.moveRacer(r, dt, steer, gas, brake);
  }

  updateSlipstream(r, dt) {
    let drafting = false;
    for (const o of this.racers) {
      if (o === r) continue;
      const d = o.progress - r.progress;
      if (d > 180 && d < 950 && Math.abs(o.x - r.x) < 0.34) drafting = true;
    }
    if (drafting && r.speed > MAX_SPEED * 0.5) {
      r.slipCharge += dt;
      if (r.slipCharge >= 1.25) {
        r.slipCharge = 0;
        r.boost = Math.max(r.boost, 0.8);
        if (r.isPlayer) { this.say("SLIPSTREAM BOOST!"); this.emit("boost", r); }
      }
    } else {
      r.slipCharge = Math.max(0, r.slipCharge - dt * 2);
    }
  }

  collideRacers(dt) {
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        const d = Math.abs(a.progress - b.progress);
        if (d > 300 || Math.abs(a.x - b.x) > 0.44) continue;
        const push = (a.x <= b.x ? -1 : 1) * dt * 2.6;
        a.x += push;
        b.x -= push;
        if (a.star > 0 && b.star <= 0) this.hitRacer(b, a, "bintang");
        else if (b.star > 0 && a.star <= 0) this.hitRacer(a, b, "bintang");
        const faster = a.speed > b.speed ? a : b;
        const slower = faster === a ? b : a;
        if (faster.def.style === "aggressive") slower.speed *= 1 - dt * 0.7;
        faster.speed *= 1 - dt * 0.35;
      }
    }
  }

  crossPickups(racer, prev) {
    const len = this.track.length;
    const prevMod = ((prev % len) + len) % len;
    const nowMod = ((racer.progress % len) + len) % len;
    const crossed = (pos) => (prevMod <= nowMod ? pos >= prevMod && pos <= nowMod : pos >= prevMod || pos <= nowMod);
    if (!racer.item) {
      for (const box of this.track.boxes) {
        if (box.respawn > 0) continue;
        if (crossed(box.seg * SEG_LEN) && Math.abs(racer.x - box.x) < 0.46) {
          box.respawn = 7;
          racer.item = this.rollItem(racer);
          racer.itemWait = 0.6 + this.rand() * 1.6;
          if (racer.isPlayer) {
            this.say(`Dapat ${racer.item.name}! [Space]`);
            this.emit("pickup", racer, { item: racer.item });
          }
          break;
        }
      }
    }
    for (const coin of this.track.coins) {
      const lap = Math.floor(racer.progress / len);
      if (!coin.takenBy) coin.takenBy = {};
      if (coin.takenBy[racer.name] === lap) continue;
      const near = crossed(coin.seg * SEG_LEN) && Math.abs(racer.x - coin.x) < 0.42;
      const magnetized = racer.magnet > 0 &&
        Math.abs(((coin.seg * SEG_LEN - nowMod + len * 1.5) % len) - len / 2) < 1000;
      if (near || magnetized) {
        coin.takenBy[racer.name] = lap;
        racer.coins += 1;
        if (racer.isPlayer) this.emit("coin", racer);
      }
    }
  }

  rollItem(racer) {
    const place = racer.place;
    const pool = [];
    const add = (id, w) => { for (let i = 0; i < w; i++) pool.push(id); };
    if (place <= 2) { add("pisang", 3); add("batik", 3); add("payung", 2); add("oli", 2); add("cabai", 2); add("klakson", 1); }
    else if (place <= 5) { add("cabai", 3); add("petasan", 2); add("magnet", 2); add("batik", 2); add("pisang", 1); add("hujan", 1); add("klakson", 2); }
    else { add("roket", 3); add("bintang", 2); add("tukar", 2); add("hujan", 2); add("cabai", 2); add("petasan", 1); }
    const id = pool[Math.floor(this.rand() * pool.length)];
    return ITEMS.find((it) => it.id === id);
  }

  crossTraps(racer, prev) {
    for (const trap of this.traps) {
      if (trap.owner === racer && this.time - trap.born < 2.5) continue;
      if (prev < trap.progress && racer.progress >= trap.progress) {
        const radius = trap.kind === "oli" ? 0.72 : 0.42;
        if (Math.abs(racer.x - trap.x) < radius) {
          trap.dead = true;
          this.hitRacer(racer, trap.owner, trap.kind);
        }
      }
    }
    this.traps = this.traps.filter((t) => !t.dead);
  }

  updateTraps(dt) {
    for (const trap of this.traps) trap.life -= dt;
    this.traps = this.traps.filter((t) => t.life > 0);
  }

  updateShots(dt) {
    for (const shot of this.shots) {
      shot.life -= dt;
      if (shot.kind === "roket" && shot.target) {
        shot.x += clamp(shot.target.x - shot.x, -1, 1) * dt * 2.4;
        shot.progress += (shot.owner.speed + 1050) * dt;
      } else {
        shot.progress += 2650 * dt;
      }
      for (const r of this.racers) {
        if (r === shot.owner || r.finished) continue;
        if (Math.abs(r.progress - shot.progress) < 330 && Math.abs(r.x - shot.x) < 0.52) {
          shot.life = 0;
          this.emit("explosion", r);
          this.hitRacer(r, shot.owner, shot.kind);
          for (const other of this.racers) {
            if (other !== r && other !== shot.owner &&
                Math.abs(other.progress - shot.progress) < 700 && Math.abs(other.x - shot.x) < 0.8) {
              this.hitRacer(other, shot.owner, shot.kind);
            }
          }
          break;
        }
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
  }

  hitRacer(victim, attacker, cause) {
    if (victim.star > 0 || victim.spin > 0.4) return;
    if (victim.shield > 0) {
      victim.shield = 0;
      if (victim.isPlayer) { this.say("Perisai Batik menangkis serangan!"); this.emit("pickup", victim); }
      return;
    }
    victim.spin = 1.15;
    victim.boost = 0;
    victim.drifting = false;
    victim.driftCharge = 0;
    if (victim.isPlayer) {
      this.say(`Kena ${cause} dari ${attacker ? attacker.name : "lintasan"}! Berputar!`);
      this.emit("hit", victim);
    } else if (attacker && attacker.isPlayer) {
      this.say(`${victim.name} kena ${cause}-mu!`);
      this.emit("hit", victim);
    }
  }

  useItem(racer) {
    const item = racer.item;
    if (!item) return;
    racer.item = null;
    const sorted = this.rankings();
    const ahead = sorted[racer.place - 2] || null;
    switch (item.id) {
      case "cabai":
        racer.boost = Math.max(racer.boost, 2.5);
        break;
      case "batik":
        racer.shield = 14;
        break;
      case "payung":
        racer.umbrella = 11;
        break;
      case "magnet":
        racer.magnet = 9;
        break;
      case "bintang":
        racer.star = 6.5;
        racer.boost = Math.max(racer.boost, 2);
        break;
      case "pisang":
      case "oli":
        this.traps.push({
          kind: item.id, owner: racer,
          progress: racer.progress - 420, x: racer.x,
          born: this.time, life: 30, dead: false,
        });
        break;
      case "petasan":
        this.shots.push({ kind: "petasan", owner: racer, target: null, progress: racer.progress + 420, x: racer.x, life: 2.2 });
        break;
      case "roket":
        this.shots.push({ kind: "roket", owner: racer, target: ahead, progress: racer.progress + 420, x: racer.x, life: 4 });
        break;
      case "tukar": {
        const target = ahead || sorted[1];
        if (target && target !== racer) {
          const p = racer.progress; const x = racer.x; const s = racer.speed;
          racer.progress = target.progress; racer.x = target.x; racer.speed = target.speed;
          target.progress = p; target.x = x; target.speed = s;
          if (racer.isPlayer) this.say(`Tukar posisi dengan ${target.name}!`);
          this.emit("swap", racer);
        }
        break;
      }
      case "hujan":
        for (const other of this.racers) {
          if (other !== racer && Math.abs(other.progress - racer.progress) < 9000) other.rainSlip = 6;
        }
        if (racer.isPlayer) this.say("Hujan lokal! Rival jadi licin 🌧");
        break;
      case "klakson":
        this.emit("horn", racer);
        for (const other of this.racers) {
          if (other === racer) continue;
          const d = Math.abs(other.progress - racer.progress);
          if (d < 1900 && Math.abs(other.x - racer.x) < 1.25) {
            other.x += (other.x >= racer.x ? 1 : -1) * 0.85;
            if (d < 800) this.hitRacer(other, racer, "klakson");
          }
        }
        break;
      default:
        break;
    }
    if (racer.isPlayer) this.emit("use", racer, { item });
  }
}
