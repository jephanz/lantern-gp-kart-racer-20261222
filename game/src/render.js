// Pseudo-3D road renderer + HUD. The road is a list of segments projected
// from a chase camera behind the player kart; curves accumulate sideways
// offset, hills lift the horizon, and every prop, item box, coin, trap and
// rival kart is placed by the same projection so the scene reads as depth.

import { SEG_LEN, ROAD_HALF } from "./track.js";
import { MAX_SPEED } from "./race.js";

const W = 1280;
const H = 720;
const CAM_HEIGHT = 1180;
const CAM_DEPTH = 0.84;
const CAM_DIST = 1500;
const DRAW_SEGS = 96;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function fmtTime(t) {
  if (t == null || !isFinite(t)) return "--:--.--";
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.frame = 0;
  }

  draw(race, view = {}) {
    this.frame += 1;
    const ctx = this.ctx;
    const def = race.trackDef;
    const player = race.player;
    this.drawSky(race, view);
    const projected = this.projectRoad(race);
    this.drawRoad(race, projected);
    this.drawSprites(race, projected, view);
    this.drawPlayerKart(race, view);
    if (def.rain) this.drawRain(race);
    this.drawHUD(race, view);
    if (race.state === "countdown") this.drawCountdown(race);
  }

  drawSky(race, view) {
    const ctx = this.ctx;
    const def = race.trackDef;
    const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    grad.addColorStop(0, def.sky[0]);
    grad.addColorStop(0.55, def.sky[1]);
    grad.addColorStop(1, def.sky[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // Sun or moon disc, low on the Raja Ampat sunset, high elsewhere.
    const sunset = def.id === "ampat";
    ctx.fillStyle = sunset ? "#ffd166" : "rgba(255,246,200,0.92)";
    ctx.beginPath();
    ctx.arc(W * 0.78, sunset ? H * 0.34 : H * 0.16, sunset ? 58 : 40, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = "rgba(255,255,255,0.38)";
    for (let i = 0; i < 7; i++) {
      const cx = ((i * 263 + this.frame * 0.25) % (W + 260)) - 130;
      const cy = 150 + (i % 3) * 38;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 74, 20, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 44, cy + 6, 52, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Two parallax silhouette ridges; the near one scrolls with the road.
    const scroll = (race.player.progress * 0.012) % 320;
    this.ridge(def.far, H * 0.46, 64, scroll * 0.4, 11);
    this.ridge(def.near, H * 0.52, 46, scroll, 23);
    ctx.fillStyle = def.ground[0];
    ctx.fillRect(0, H * 0.52, W, H * 0.48);
  }

  ridge(color, baseY, amp, scroll, seedStep) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, baseY + amp);
    for (let x = 0; x <= W; x += 40) {
      const n = Math.sin((x + scroll) * 0.011 + seedStep) + Math.sin((x + scroll) * 0.004 + seedStep * 2);
      ctx.lineTo(x, baseY - Math.abs(n) * amp * 0.55);
    }
    ctx.lineTo(W, baseY + amp);
    ctx.closePath();
    ctx.fill();
  }

  projectRoad(race) {
    const track = race.track;
    const player = race.player;
    const camZ = player.progress - CAM_DIST;
    const baseAbs = Math.floor(camZ / SEG_LEN);
    const basePct = (camZ - baseAbs * SEG_LEN) / SEG_LEN;
    const playerSeg = track.segments[((Math.floor(player.progress / SEG_LEN) % track.segCount) + track.segCount) % track.segCount];
    const camY = CAM_HEIGHT + playerSeg.y1 + (playerSeg.y2 - playerSeg.y1) * ((player.progress % SEG_LEN) / SEG_LEN);
    const camX = player.x * ROAD_HALF * 0.82;
    const out = [];
    let x = 0;
    let dx = -(playerSeg.curve * basePct);
    for (let n = 0; n < DRAW_SEGS; n++) {
      const abs = baseAbs + n;
      const seg = track.segments[((abs % track.segCount) + track.segCount) % track.segCount];
      const z1 = abs * SEG_LEN;
      const z2 = z1 + SEG_LEN;
      const p1 = this.project(x, seg.y1, z1, camX, camY, camZ, seg.width);
      const p2 = this.project(x + dx, seg.y2, z2, camX, camY, camZ, seg.width);
      x += dx;
      dx += seg.curve;
      out.push({ seg, abs, p1, p2, clip: H });
    }
    // Horizon clipping, near to far.
    let maxY = H;
    for (const item of out) {
      item.clip = maxY;
      if (item.p2.y >= item.p1.y || item.p2.y >= maxY) item.hidden = true;
      else maxY = item.p2.y;
    }
    return out;
  }

  project(worldX, worldY, worldZ, camX, camY, camZ, widthFactor) {
    const dz = Math.max(1, worldZ - camZ);
    const scale = CAM_DEPTH / dz;
    return {
      scale,
      x: W / 2 + scale * (worldX - camX) * (W / 2),
      y: H / 2 - scale * (worldY - camY) * (H / 2),
      w: scale * ROAD_HALF * (W / 2) * widthFactor,
      rawW: scale * ROAD_HALF * (W / 2),
    };
  }

  poly(points, color) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  drawRoad(race, projected) {
    const ctx = this.ctx;
    const def = race.trackDef;
    for (let n = projected.length - 1; n >= 0; n--) {
      const { seg, p1, p2, clip, hidden } = projected[n];
      if (hidden || p2.y >= clip) continue;
      const band = Math.floor(seg.index / 3) % 2;
      ctx.fillStyle = def.ground[band];
      ctx.fillRect(0, p2.y, W, p1.y - p2.y + 1);
      const r1 = p1.w * 1.14;
      const r2 = p2.w * 1.14;
      this.poly([[p1.x - r1, p1.y], [p1.x + r1, p1.y], [p2.x + r2, p2.y], [p2.x - r2, p2.y]], def.rumble[band]);
      this.poly([[p1.x - p1.w, p1.y], [p1.x + p1.w, p1.y], [p2.x + p2.w, p2.y], [p2.x - p2.w, p2.y]], def.road[band]);
      if (seg.shortcut && def.shortcut) {
        const side = def.shortcut.side;
        const s1a = p1.x + side * p1.rawW * 1.02;
        const s1b = p1.x + side * p1.rawW * 1.78;
        const s2a = p2.x + side * p2.rawW * 1.02;
        const s2b = p2.x + side * p2.rawW * 1.78;
        this.poly([[s1a, p1.y], [s1b, p1.y], [s2b, p2.y], [s2a, p2.y]], "rgba(255,209,102,0.75)");
      }
      if (seg.hazard) {
        const colors = { puddle: "rgba(90,160,230,0.55)", ash: "rgba(210,200,190,0.55)", plank: "rgba(120,72,40,0.55)", wave: "rgba(64,200,220,0.55)" };
        this.poly([[p1.x - p1.w * 0.92, p1.y], [p1.x + p1.w * 0.92, p1.y], [p2.x + p2.w * 0.92, p2.y], [p2.x - p2.w * 0.92, p2.y]], colors[def.hazard] || colors.puddle);
      }
      if (band === 0) {
        const l1 = p1.w * 0.035;
        const l2 = p2.w * 0.035;
        for (const laneX of [-0.34, 0.34]) {
          this.poly([
            [p1.x + laneX * p1.w - l1, p1.y], [p1.x + laneX * p1.w + l1, p1.y],
            [p2.x + laneX * p2.w + l2, p2.y], [p2.x + laneX * p2.w - l2, p2.y],
          ], def.lane);
        }
      }
      if (seg.index === 0) this.drawStartLine(p1, p2);
    }
  }

  drawStartLine(p1, p2) {
    const ctx = this.ctx;
    const cols = 10;
    for (let i = 0; i < cols; i++) {
      const t0 = -1 + (2 * i) / cols;
      const t1 = -1 + (2 * (i + 1)) / cols;
      this.poly([
        [p1.x + t0 * p1.w, p1.y], [p1.x + t1 * p1.w, p1.y],
        [p2.x + t1 * p2.w, p2.y], [p2.x + t0 * p2.w, p2.y],
      ], i % 2 ? "#111827" : "#f8fafc");
    }
    // Finish arch with the cup banner.
    const postH = p1.rawW * 1.15;
    ctx.fillStyle = "#7c2d12";
    ctx.fillRect(p1.x - p1.rawW * 1.22, p1.y - postH, Math.max(3, p1.rawW * 0.07), postH);
    ctx.fillRect(p1.x + p1.rawW * 1.15, p1.y - postH, Math.max(3, p1.rawW * 0.07), postH);
    const bannerW = p1.rawW * 2.44;
    const bannerH = Math.max(10, p1.rawW * 0.34);
    ctx.fillStyle = "#f97316";
    ctx.fillRect(p1.x - bannerW / 2, p1.y - postH, bannerW, bannerH);
    if (bannerH > 17) {
      ctx.fillStyle = "#fff7ed";
      ctx.font = `900 ${Math.floor(bannerH * 0.62)}px Trebuchet MS, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("🏮 FINISH • MONSOON CUP 🏮", p1.x, p1.y - postH + bannerH / 2);
    }
  }

  screenPos(projected, progress, x) {
    const abs = Math.floor(progress / SEG_LEN);
    const item = projected.find((p) => p.abs === abs);
    if (!item || item.hidden) return null;
    const pct = (progress - abs * SEG_LEN) / SEG_LEN;
    const scale = item.p1.scale + (item.p2.scale - item.p1.scale) * pct;
    const centerX = item.p1.x + (item.p2.x - item.p1.x) * pct;
    const y = item.p1.y + (item.p2.y - item.p1.y) * pct;
    return {
      x: centerX + scale * x * ROAD_HALF * (W / 2),
      y,
      scale,
      clip: item.clip,
      roadW: item.p1.rawW + (item.p2.rawW - item.p1.rawW) * pct,
    };
  }

  drawSprites(race, projected, view) {
    const ctx = this.ctx;
    const def = race.trackDef;
    // Roadside props and billboards, far to near.
    for (let n = projected.length - 1; n >= 0; n--) {
      const { seg, p1, clip, hidden } = projected[n];
      if (hidden) continue;
      if (seg.decorL) this.drawProp(seg.decorL, p1.x - p1.rawW * 1.75, p1.y, p1.scale, clip, seg.index);
      if (seg.decorR) this.drawProp(seg.decorR, p1.x + p1.rawW * 1.75, p1.y, p1.scale, clip, seg.index + 50);
      if (seg.sign) this.drawBillboard(seg.sign, p1.x + p1.rawW * 2.5, p1.y, p1.scale, clip);
      if (seg.hazard && seg.index % 5 === 0) {
        this.label(def.hazardLabel, p1.x, p1.y - p1.rawW * 0.22, clamp(p1.rawW * 0.11, 9, 26), "#fff");
      }
      if (seg.shortcut && def.shortcut && seg.index % 9 === 0) {
        this.label(def.shortcut.label, p1.x + def.shortcut.side * p1.rawW * 1.4, p1.y - p1.rawW * 0.3, clamp(p1.rawW * 0.1, 9, 24), "#ffe9a8");
      }
    }
    // Coins and lantern item boxes for the current lap.
    const len = race.track.length;
    const lapBase = Math.floor(Math.max(0, race.player.progress) / len) * len;
    for (const coin of race.track.coins) {
      for (const base of [lapBase, lapBase + len]) {
        const pos = this.screenPos(projected, base + coin.seg * SEG_LEN, coin.x);
        if (!pos) continue;
        const r = clamp(pos.roadW * 0.075, 2, 26);
        const bob = Math.sin(this.frame * 0.12 + coin.seg) * r * 0.25;
        ctx.fillStyle = "#fbbf24";
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = Math.max(1, r * 0.18);
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y - r * 1.5 + bob, r * (0.55 + 0.4 * Math.abs(Math.sin(this.frame * 0.08 + coin.seg))), r, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
    }
    for (const box of race.track.boxes) {
      if (box.respawn > 0) continue;
      for (const base of [lapBase, lapBase + len]) {
        const pos = this.screenPos(projected, base + box.seg * SEG_LEN, box.x);
        if (!pos) continue;
        const s = clamp(pos.roadW * 0.34, 6, 92);
        const bob = Math.sin(this.frame * 0.1 + box.seg * 2) * s * 0.08;
        const y = pos.y - s * 0.95 + bob;
        ctx.fillStyle = "rgba(255,190,60,0.35)";
        ctx.beginPath(); ctx.arc(pos.x, y, s * 0.85, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ff8c1a";
        ctx.strokeStyle = "#fff3c4";
        ctx.lineWidth = Math.max(1.5, s * 0.07);
        this.roundRect(pos.x - s / 2, y - s / 2, s, s, s * 0.18);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#fff7ed";
        ctx.font = `900 ${Math.floor(s * 0.72)}px Trebuchet MS, sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("🏮", pos.x, y + s * 0.03);
      }
    }
    for (const trap of race.traps) {
      const pos = this.screenPos(projected, trap.progress, trap.x);
      if (!pos) continue;
      const s = clamp(pos.roadW * (trap.kind === "oli" ? 0.85 : 0.4), 5, 110);
      if (trap.kind === "oli") {
        ctx.fillStyle = "rgba(20,16,30,0.82)";
        ctx.beginPath(); ctx.ellipse(pos.x, pos.y, s, s * 0.24, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(150,120,255,0.5)";
        ctx.beginPath(); ctx.ellipse(pos.x - s * 0.3, pos.y - s * 0.04, s * 0.4, s * 0.08, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.font = `${Math.floor(s)}px serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "bottom";
        ctx.fillText("🍌", pos.x, pos.y + s * 0.15);
      }
    }
    for (const shot of race.shots) {
      const pos = this.screenPos(projected, shot.progress, shot.x);
      if (!pos) continue;
      const s = clamp(pos.roadW * 0.42, 8, 96);
      ctx.font = `${Math.floor(s)}px serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(shot.kind === "roket" ? "🏮" : "🧨", pos.x, pos.y - s * 0.8);
      ctx.fillStyle = "rgba(255,120,40,0.55)";
      ctx.beginPath(); ctx.arc(pos.x, pos.y - s * 0.55, s * 0.32, 0, Math.PI * 2); ctx.fill();
    }
    if (view.ghost) {
      const pos = this.screenPos(projected, view.ghost.progress, view.ghost.x);
      if (pos) this.drawKart(pos.x, pos.y, clamp(pos.roadW * 0.62, 14, 240), "#e2e8f0", "#64748b", "GHOST", { ghost: true });
    }
    // Rival karts, far to near so near ones overlap correctly.
    const rivals = race.racers.filter((r) => !r.isPlayer)
      .sort((a, b) => b.progress - a.progress);
    for (const r of rivals) {
      const pos = this.screenPos(projected, r.progress, r.x);
      if (!pos) continue;
      const w = clamp(pos.roadW * 0.56, 16, 205);
      this.drawKart(pos.x, pos.y, w, r.def.color, r.def.dark, r.name, {
        spin: r.spin > 0 ? this.frame * 0.55 + r.aiPhase : 0,
        shield: r.shield > 0, star: r.star > 0, umbrella: r.umbrella > 0,
        rain: r.rainSlip > 0, boost: r.boost > 0, drift: r.drifting,
        steer: r.steerVis, place: r.place,
      });
    }
    // Fog wash for Bromo ash and Jakarta rain haze.
    const fog = ctx.createLinearGradient(0, H * 0.3, 0, H * 0.62);
    fog.addColorStop(0, def.fog);
    fog.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = fog;
    ctx.fillRect(0, H * 0.3, W, H * 0.32);
  }

  drawProp(kind, x, groundY, scale, clip, seed) {
    const ctx = this.ctx;
    const size = clamp(scale * 2100 * (H / 2), 4, 235);
    if (groundY - size > clip + size) return;
    const sway = Math.sin(this.frame * 0.05 + seed) * size * 0.015;
    ctx.save();
    ctx.translate(x + sway, groundY);
    if (kind === "lantern") {
      ctx.strokeStyle = "#4a2c14";
      ctx.lineWidth = Math.max(1.5, size * 0.035);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -size * 0.92); ctx.stroke();
      const glow = ctx.createRadialGradient(0, -size * 0.82, 2, 0, -size * 0.82, size * 0.42);
      glow.addColorStop(0, "rgba(255,205,90,0.95)");
      glow.addColorStop(1, "rgba(255,140,40,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, -size * 0.82, size * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ff8c1a";
      ctx.beginPath(); ctx.ellipse(0, -size * 0.82, size * 0.16, size * 0.21, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#b45309";
      ctx.lineWidth = Math.max(1, size * 0.02);
      for (const t of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.ellipse(0, -size * 0.82, Math.abs(t) * size * 0.3 + size * 0.05, size * 0.21, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (kind === "tree" || kind === "palm") {
      ctx.fillStyle = "#5d4037";
      ctx.fillRect(-size * 0.045, -size * 0.62, size * 0.09, size * 0.62);
      if (kind === "palm") {
        ctx.strokeStyle = "#1e7d4f";
        ctx.lineWidth = Math.max(2, size * 0.045);
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI * (0.08 + i * 0.17);
          ctx.beginPath();
          ctx.moveTo(0, -size * 0.62);
          ctx.quadraticCurveTo(Math.cos(a) * size * 0.42, -size * 0.62 + Math.sin(a) * size * 0.42,
            Math.cos(a) * size * 0.62, -size * 0.5 + Math.sin(a) * size * 0.3);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = "#1e6b3a";
        for (const [ox, oy, r] of [[0, -0.82, 0.34], [-0.24, -0.66, 0.26], [0.24, -0.66, 0.26]]) {
          ctx.beginPath(); ctx.arc(ox * size, oy * size, r * size, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = "#2f9e5f";
        ctx.beginPath(); ctx.arc(-size * 0.1, -size * 0.88, size * 0.2, 0, Math.PI * 2); ctx.fill();
      }
    } else if (kind === "warung") {
      ctx.fillStyle = "#8d5a2b";
      ctx.fillRect(-size * 0.42, -size * 0.52, size * 0.84, size * 0.52);
      ctx.fillStyle = "#c0392b";
      this.poly([[-size * 0.52, -size * 0.52], [size * 0.52, -size * 0.52], [size * 0.34, -size * 0.8], [-size * 0.34, -size * 0.8]], "#c0392b");
      ctx.fillStyle = "#ffe9b0";
      ctx.fillRect(-size * 0.3, -size * 0.44, size * 0.6, size * 0.26);
      ctx.fillStyle = "#7c2d12";
      ctx.font = `900 ${Math.max(7, Math.floor(size * 0.13))}px Trebuchet MS, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      if (size > 60) ctx.fillText("WARUNG", 0, -size * 0.31);
    } else if (kind === "crowd") {
      const colors = ["#e63946", "#ffb703", "#4361ee", "#2a9d8f", "#ef476f", "#f97316"];
      for (let i = 0; i < 5; i++) {
        const px = (i - 2) * size * 0.17;
        const bounce = Math.abs(Math.sin(this.frame * 0.14 + seed + i * 1.7)) * size * 0.05;
        ctx.fillStyle = colors[(seed + i) % colors.length];
        ctx.fillRect(px - size * 0.06, -size * 0.34 - bounce, size * 0.12, size * 0.34);
        ctx.fillStyle = "#f2c49b";
        ctx.beginPath(); ctx.arc(px, -size * 0.42 - bounce, size * 0.075, 0, Math.PI * 2); ctx.fill();
      }
    } else if (kind === "rock") {
      ctx.fillStyle = "#6e6259";
      this.poly([[-size * 0.4, 0], [-size * 0.22, -size * 0.55], [size * 0.08, -size * 0.78], [size * 0.42, -size * 0.3], [size * 0.4, 0]], "#6e6259");
      ctx.fillStyle = "#8a7d70";
      this.poly([[-size * 0.22, -size * 0.55], [size * 0.08, -size * 0.78], [size * 0.14, -size * 0.2], [-size * 0.1, -size * 0.1]], "#8a7d70");
    } else if (kind === "boat") {
      ctx.fillStyle = "#7c4a21";
      this.poly([[-size * 0.5, -size * 0.12], [size * 0.5, -size * 0.12], [size * 0.34, size * 0.06], [-size * 0.34, size * 0.06]], "#7c4a21");
      ctx.strokeStyle = "#4a2c14";
      ctx.lineWidth = Math.max(1.5, size * 0.03);
      ctx.beginPath(); ctx.moveTo(0, -size * 0.12); ctx.lineTo(0, -size * 0.85); ctx.stroke();
      ctx.fillStyle = "#fff7ed";
      this.poly([[0, -size * 0.85], [0, -size * 0.2], [size * 0.4, -size * 0.2]], "#fff7ed");
    } else if (kind === "horse") {
      ctx.font = `${Math.floor(size * 0.62)}px serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.fillText("🐴", 0, size * 0.05);
    } else if (kind === "bird") {
      ctx.font = `${Math.floor(size * 0.5)}px serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.fillText("🦜", 0, -size * 0.35 + Math.sin(this.frame * 0.2 + seed) * size * 0.06);
    } else if (kind === "vine") {
      ctx.strokeStyle = "#14532d";
      ctx.lineWidth = Math.max(2, size * 0.04);
      ctx.beginPath();
      ctx.moveTo(-size * 0.4, -size * 1.05);
      ctx.quadraticCurveTo(0, -size * 0.55, size * 0.4, -size * 1.05);
      ctx.stroke();
      ctx.fillStyle = "#22c55e";
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        ctx.beginPath();
        ctx.arc(-size * 0.4 + t * size * 0.8, -size * (1.05 - Math.sin(t * Math.PI) * 0.42), size * 0.07, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      this.drawProp("lantern", 0, 0, scale, clip, seed);
    }
    ctx.restore();
  }

  drawBillboard(text, x, groundY, scale, clip) {
    const ctx = this.ctx;
    const size = clamp(scale * 2500 * (H / 2), 6, 380);
    if (groundY - size > clip + size || size < 26) return;
    ctx.save();
    ctx.translate(x, groundY);
    ctx.fillStyle = "#4a2c14";
    ctx.fillRect(-size * 0.04, -size * 0.72, size * 0.08, size * 0.72);
    const bw = size * 1.5;
    const bh = size * 0.42;
    ctx.fillStyle = "#fff7e6";
    ctx.strokeStyle = "#9a3412";
    ctx.lineWidth = Math.max(2, size * 0.035);
    this.roundRect(-bw / 2, -size * 1.14, bw, bh, size * 0.06);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#9a3412";
    ctx.font = `900 ${Math.floor(clamp(size * 0.17, 9, 44))}px Trebuchet MS, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, 0, -size * 1.14 + bh / 2);
    ctx.restore();
  }

  drawKart(x, y, w, color, dark, name, opts = {}) {
    const ctx = this.ctx;
    const h = w * 0.62;
    ctx.save();
    ctx.translate(x, y);
    if (opts.ghost) ctx.globalAlpha = 0.45;
    // Shadow.
    ctx.fillStyle = "rgba(0,0,0,0.32)";
    ctx.beginPath(); ctx.ellipse(0, 0, w * 0.52, h * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    if (opts.drift) {
      ctx.fillStyle = "rgba(240,240,240,0.65)";
      for (const sx of [-0.42, 0.42]) {
        ctx.beginPath();
        ctx.arc(sx * w + Math.sin(this.frame * 0.9) * w * 0.04, -h * 0.08, w * 0.13, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (opts.boost) {
      for (const sx of [-0.3, 0.3]) {
        const flame = w * (0.34 + 0.14 * Math.sin(this.frame * 1.7 + sx * 9));
        const grad = ctx.createLinearGradient(0, -h * 0.12, 0, flame);
        grad.addColorStop(0, "#fff3c4");
        grad.addColorStop(0.45, "#ff8c1a");
        grad.addColorStop(1, "rgba(220,50,30,0)");
        ctx.fillStyle = grad;
        this.poly([[sx * w - w * 0.09, -h * 0.14], [sx * w + w * 0.09, -h * 0.14], [sx * w, flame]], grad);
      }
    }
    ctx.rotate((opts.steer || 0) * 0.06 + (opts.spin ? Math.sin(opts.spin) * 0.5 : 0));
    // Wheels.
    ctx.fillStyle = "#14161f";
    for (const [wx, wy, ww, wh] of [[-0.5, -0.34, 0.2, 0.36], [0.3, -0.34, 0.2, 0.36], [-0.44, -0.62, 0.15, 0.26], [0.29, -0.62, 0.15, 0.26]]) {
      this.roundRect(wx * w, wy * h, ww * w, wh * h, w * 0.05);
      ctx.fill();
    }
    // Body.
    ctx.fillStyle = color;
    this.roundRect(-w * 0.44, -h * 0.58, w * 0.88, h * 0.42, w * 0.14);
    ctx.fill();
    ctx.fillStyle = dark;
    this.roundRect(-w * 0.44, -h * 0.3, w * 0.88, h * 0.14, w * 0.06);
    ctx.fill();
    // Seat + driver.
    ctx.fillStyle = "#1f2937";
    this.roundRect(-w * 0.2, -h * 0.92, w * 0.4, h * 0.44, w * 0.1);
    ctx.fill();
    ctx.fillStyle = color;
    this.roundRect(-w * 0.17, -h * 0.86, w * 0.34, h * 0.34, w * 0.09);
    ctx.fill();
    // Helmet with a lantern stripe.
    ctx.fillStyle = "#fff7ed";
    ctx.beginPath(); ctx.arc(0, -h * 0.98, w * 0.19, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(0, -h * 0.98, w * 0.19, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    ctx.fillStyle = "#ff8c1a";
    ctx.fillRect(-w * 0.035, -h * 1.17, w * 0.07, h * 0.3);
    // Rear lantern pair — the Lantern GP signature.
    for (const sx of [-0.34, 0.34]) {
      const glow = ctx.createRadialGradient(sx * w, -h * 0.42, 1, sx * w, -h * 0.42, w * 0.16);
      glow.addColorStop(0, "rgba(255,210,100,0.95)");
      glow.addColorStop(1, "rgba(255,140,40,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(sx * w, -h * 0.42, w * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffb703";
      ctx.beginPath(); ctx.ellipse(sx * w, -h * 0.42, w * 0.055, h * 0.09, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (opts.shield) {
      ctx.strokeStyle = "rgba(96,200,255,0.85)";
      ctx.lineWidth = Math.max(2, w * 0.03);
      ctx.beginPath(); ctx.ellipse(0, -h * 0.55, w * 0.62, h * 0.72, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (opts.star) {
      ctx.fillStyle = "rgba(255,215,64,0.35)";
      ctx.beginPath(); ctx.arc(0, -h * 0.55, w * 0.66, 0, Math.PI * 2); ctx.fill();
      ctx.font = `${Math.floor(w * 0.3)}px serif`;
      ctx.textAlign = "center";
      ctx.fillText("⭐", 0, -h * 1.28);
    }
    if (opts.umbrella) {
      ctx.fillStyle = "#0ea5e9";
      ctx.beginPath(); ctx.arc(0, -h * 1.18, w * 0.42, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = "#075985";
      ctx.lineWidth = Math.max(1.5, w * 0.02);
      ctx.beginPath(); ctx.moveTo(0, -h * 1.18); ctx.lineTo(0, -h * 0.8); ctx.stroke();
    }
    if (opts.rain) {
      ctx.fillStyle = "rgba(70,90,120,0.9)";
      ctx.beginPath();
      ctx.ellipse(0, -h * 1.42, w * 0.4, h * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(140,200,255,0.9)";
      ctx.lineWidth = Math.max(1.5, w * 0.018);
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * w * 0.16, -h * 1.28);
        ctx.lineTo(i * w * 0.16 - w * 0.05, -h * 1.02);
        ctx.stroke();
      }
    }
    ctx.restore();
    if (name && w > 54) {
      const label = opts.place ? `${opts.place}. ${name}` : name;
      this.label(label, x, y - h * 1.5, clamp(w * 0.17, 11, 30), opts.ghost ? "#e2e8f0" : "#ffffff");
    }
  }

  drawPlayerKart(race, view) {
    const p = race.player;
    const shake = p.offroad && p.speed > 200 ? Math.sin(this.frame * 1.9) * 5 : 0;
    const bounce = Math.sin(this.frame * 0.35) * 2 * (p.speed / MAX_SPEED);
    const x = W / 2 + p.steerVis * 46;
    const y = H * 0.94 + shake + bounce;
    const w = 252;
    this.drawKart(x, y, w, p.def.color, p.def.dark, null, {
      spin: p.spin > 0 ? this.frame * 0.55 : 0,
      shield: p.shield > 0, star: p.star > 0, umbrella: p.umbrella > 0,
      rain: p.rainSlip > 0, boost: p.boost > 0, drift: p.drifting,
      steer: p.steerVis,
    });
    if (p.drifting) {
      const tier = p.driftCharge >= 2.3 ? 3 : p.driftCharge >= 1.4 ? 2 : p.driftCharge >= 0.65 ? 1 : 0;
      this.label(tier ? `DRIFT x${tier} — LEPAS!` : "DRIFT…", x, y - w * 0.95, 30, tier >= 2 ? "#ffd166" : "#ffffff");
    }
    if (p.slipCharge > 0.3) this.label("SLIPSTREAM…", x, y - w * 1.08, 24, "#a5f3fc");
  }

  drawRain(race) {
    const ctx = this.ctx;
    ctx.strokeStyle = "rgba(190,220,255,0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    const speed = race.player.speed / MAX_SPEED;
    for (let i = 0; i < 130; i++) {
      const rx = ((i * 173 + this.frame * (6 + speed * 22)) % (W + 80)) - 40;
      const ry = ((i * 271 + this.frame * 26) % H);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 7 - speed * 16, ry + 24);
    }
    ctx.stroke();
  }

  drawCountdown(race) {
    const ctx = this.ctx;
    const n = Math.ceil(race.countdown);
    const text = n > 0 ? String(n) : "GO!";
    ctx.fillStyle = "rgba(8,10,22,0.28)";
    ctx.fillRect(0, 0, W, H);
    this.label(race.trackDef.name.toUpperCase(), W / 2, 120, 44, "#ffe9a8");
    this.label(race.trackDef.tagline, W / 2, 164, 24, "#ffffff");
    this.label(text, W / 2, H * 0.44, 190, n > 0 ? "#ffffff" : "#7CFC9A");
    this.label("Tahan GAS di detik terakhir untuk MINI-TURBO START", W / 2, H * 0.44 + 130, 27, "#ffe9a8");
    this.label("8 racer • grid Monsoon Cup • jangan selip di genangan!", W / 2, H * 0.44 + 168, 23, "#ffffff");
  }

  label(text, x, y, size, color) {
    const ctx = this.ctx;
    ctx.font = `900 ${Math.floor(size)}px Trebuchet MS, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(3, size * 0.16);
    ctx.strokeStyle = "rgba(10,12,24,0.78)";
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  roundRect(x, y, w, h, r) {
    const ctx = this.ctx;
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  panel(x, y, w, h, alpha = 0.62) {
    const ctx = this.ctx;
    ctx.fillStyle = `rgba(10,14,28,${alpha})`;
    this.roundRect(x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,190,90,0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  drawHUD(race, view) {
    const ctx = this.ctx;
    const p = race.player;
    const total = race.racers.length;
    // Position + lap, top left.
    this.panel(16, 14, 252, 128);
    this.label(total > 1 ? `${p.place}/${total}` : "TT", 82, 58, 62, "#ffd166");
    ctx.font = "800 21px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(`LAP ${Math.min(p.lap, race.laps)}/${race.laps}`, 150, 40);
    ctx.fillText(`🪙 ${p.coins}`, 150, 70);
    ctx.font = "700 17px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(race.trackDef.name, 30, 112);
    // Times, top center.
    this.panel(W / 2 - 168, 14, 336, 92);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 34px Trebuchet MS, sans-serif";
    ctx.fillText(fmtTime(race.time), W / 2, 44);
    ctx.font = "700 17px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#cbd5e1";
    const split = p.lastLap ? `lap lalu ${fmtTime(p.lastLap)}` : "lap lalu --:--.--";
    const best = p.bestLap ? `terbaik ${fmtTime(p.bestLap)}` : "terbaik --:--.--";
    ctx.fillText(`${split} • ${best}`, W / 2, 80);
    // Minimap with all eight racer dots, top right.
    this.panel(W - 252, 14, 236, 150);
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "900 16px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(view.modeLabel || "MONSOON CUP", W - 134, 34);
    const mx = W - 134;
    const my = 104;
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(mx, my, 86, 42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,140,40,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(mx, my - 50); ctx.lineTo(mx, my - 34); ctx.stroke();
    for (const r of race.racers) {
      const t = (((r.progress % race.track.length) + race.track.length) % race.track.length) / race.track.length;
      const a = -Math.PI / 2 + t * Math.PI * 2;
      const dx = mx + Math.cos(a) * 86;
      const dy = my + Math.sin(a) * 42;
      ctx.fillStyle = r.def.color;
      ctx.strokeStyle = r.isPlayer ? "#ffffff" : "rgba(0,0,0,0.55)";
      ctx.lineWidth = r.isPlayer ? 3 : 1.5;
      ctx.beginPath(); ctx.arc(dx, dy, r.isPlayer ? 8 : 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // Nearest rival callout under the minimap.
    const rivals = race.racers.filter((r) => !r.isPlayer)
      .sort((a, b) => Math.abs(a.progress - p.progress) - Math.abs(b.progress - p.progress));
    if (rivals.length) {
      const near = rivals[0];
      const gap = ((near.progress - p.progress) / MAX_SPEED).toFixed(1);
      this.panel(W - 252, 172, 236, 40, 0.5);
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 17px Trebuchet MS, sans-serif";
      ctx.fillText(`${near.place}. ${near.name} ${gap > 0 ? "+" : ""}${gap}s`, W - 134, 193);
    }
    // Item slot, bottom left.
    this.panel(16, H - 148, 196, 132);
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "900 15px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ITEM [SPACE]", 114, H - 128);
    if (p.item) {
      ctx.font = "54px serif";
      ctx.fillText(p.item.icon, 114, H - 82);
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 19px Trebuchet MS, sans-serif";
      ctx.fillText(p.item.name, 114, H - 34);
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.font = "44px serif";
      ctx.fillText("🏮", 114, H - 84);
      ctx.font = "700 16px Trebuchet MS, sans-serif";
      ctx.fillText("ambil kotak lampion", 114, H - 36);
    }
    // Drift boost meter above the item slot.
    const driftPct = clamp(p.driftCharge / 2.3, 0, 1);
    this.panel(16, H - 196, 196, 38, 0.5);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    this.roundRect(28, H - 184, 172, 14, 7); ctx.fill();
    ctx.fillStyle = driftPct >= 1 ? "#ffd166" : driftPct > 0.6 ? "#ff8c1a" : "#38bdf8";
    if (driftPct > 0) { this.roundRect(28, H - 184, 172 * driftPct, 14, 7); ctx.fill(); }
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 12px Trebuchet MS, sans-serif";
    ctx.fillText("DRIFT BOOST", 114, H - 192 + 8);
    // Speedometer, bottom right.
    const kmh = Math.min(186, Math.round((p.speed / MAX_SPEED) * 132));
    this.panel(W - 212, H - 148, 196, 132);
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.lineWidth = 13;
    ctx.beginPath(); ctx.arc(W - 114, H - 58, 62, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
    ctx.strokeStyle = p.boost > 0 ? "#ffd166" : "#ff8c1a";
    const frac = clamp(p.speed / (MAX_SPEED * 1.45), 0, 1);
    ctx.beginPath(); ctx.arc(W - 114, H - 58, 62, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * frac)); ctx.stroke();
    this.label(String(kmh), W - 114, H - 72, 44, "#ffffff");
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "800 15px Trebuchet MS, sans-serif";
    ctx.fillText("km/jam", W - 114, H - 34);
    // Active effect chips.
    const chips = [];
    if (p.shield > 0) chips.push("🛡 Perisai");
    if (p.star > 0) chips.push("⭐ Kebal");
    if (p.magnet > 0) chips.push("🧲 Magnet");
    if (p.umbrella > 0) chips.push("☂ Grip");
    if (p.rainSlip > 0) chips.push("🌧 Licin!");
    if (p.boost > 0) chips.push("🔥 Boost");
    chips.forEach((chip, i) => {
      this.panel(W / 2 - 260 + i * 132, H - 52, 124, 36, 0.55);
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 16px Trebuchet MS, sans-serif";
      ctx.fillText(chip, W / 2 - 198 + i * 132, H - 33);
    });
    // Toast + controls hint.
    if (race.toastTimer > 0 && race.state === "racing") {
      this.label(race.toast, W / 2, 148, 32, "#ffe9a8");
    }
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = "700 15px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("WASD/Panah nyetir • Shift drift • Space item • P pause • Esc menu • M mute • R respawn", W / 2, H - 12);
    if (view.cupLine) {
      ctx.fillStyle = "#ffe9a8";
      ctx.font = "800 16px Trebuchet MS, sans-serif";
      ctx.fillText(view.cupLine, W / 2, 122);
    }
  }
}
