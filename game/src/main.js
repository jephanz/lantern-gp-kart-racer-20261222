// LANTERN GP boot and game flow: Grand Prix across the four Monsoon Cup
// tracks, Single Race on any track, and Time Trial against your own ghost.
// The first screen is the countdown on track 1 — menus live behind Esc.

import { TRACKS, RACERS, ITEMS, CUP_POINTS } from "./data.js";
import { Race } from "./race.js";
import { Renderer } from "./render.js";
import { Input } from "./input.js";
import { LanternAudio } from "./audio.js";

const canvas = document.getElementById("game");
const overlay = document.getElementById("overlay");
const renderer = new Renderer(canvas);
const audio = new LanternAudio();
const input = new Input(() => audio.unlock());
canvas.addEventListener("pointerdown", () => audio.unlock());

const params = new URLSearchParams(location.search);
const shot = params.get("shot");
const demo = params.has("demo") || !!shot;

const game = {
  mode: "gp",
  trackIndex: 0,
  race: null,
  cup: {},
  cupRace: 0,
  paused: false,
  menuOpen: false,
  finishedHandled: false,
  ghost: null,
  ghostSamples: [],
  ghostRecord: [],
  ghostTimer: 0,
  lastLapSeen: 1,
};

function resetCup() {
  game.cup = {};
  for (const r of RACERS) game.cup[r.name] = 0;
  game.cupRace = 0;
}

function startRace(mode, trackIndex) {
  game.mode = mode;
  game.trackIndex = trackIndex;
  game.paused = false;
  game.menuOpen = false;
  game.finishedHandled = false;
  overlay.hidden = true;
  const seed = shot ? 4242 : (Date.now() % 100000) + trackIndex * 17;
  game.race = new Race(TRACKS[trackIndex], {
    mode,
    seed,
    solo: mode === "tt",
    laps: mode === "tt" ? 99 : 3,
  });
  game.ghost = null;
  game.ghostRecord = [];
  game.ghostTimer = 0;
  game.lastLapSeen = 1;
  game.ghostSamples = loadGhost(TRACKS[trackIndex].id);
  if (shot && shot !== "podium") preroll(8.7);
}

function loadGhost(trackId) {
  try {
    const raw = localStorage.getItem(`lantern-gp-ghost-${trackId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.samples) ? parsed.samples : [];
  } catch {
    return [];
  }
}

function saveGhost(trackId, lapTime, samples) {
  try {
    const key = `lantern-gp-best-${trackId}`;
    const prev = Number(localStorage.getItem(key) || Infinity);
    if (lapTime < prev) {
      localStorage.setItem(key, String(lapTime));
      localStorage.setItem(`lantern-gp-ghost-${trackId}`, JSON.stringify({ lapTime, samples }));
      return true;
    }
  } catch { /* private mode: ghost simply does not persist */ }
  return false;
}

function autopilot(race) {
  const p = race.player;
  const lane = Math.sin(race.time * 0.55) * 0.45;
  const steer = Math.max(-1, Math.min(1, (lane - p.x) * 2.2));
  return {
    left: steer < -0.18,
    right: steer > 0.18,
    gas: true,
    brake: false,
    drift: Math.abs(steer) > 0.75 && p.speed > 700,
    itemPressed: !shot && !!p.item && race.time % 3 < 0.05,
  };
}

function preroll(seconds) {
  const race = game.race;
  const step = 1 / 30;
  for (let t = 0; t < seconds; t += step) {
    race.update(step, autopilot(race));
    race.events.length = 0;
  }
  race.say(`${TRACKS[game.trackIndex].name} — rebut Monsoon Cup!`);
}

function playerInput() {
  if (demo) return autopilot(game.race);
  return {
    left: input.held.left,
    right: input.held.right,
    gas: input.held.gas,
    brake: input.held.brake,
    drift: input.held.drift,
    itemPressed: input.consume("item"),
  };
}

function handleEvents() {
  for (const ev of game.race.events) {
    if (ev.type === "beep") audio.countBeep(ev.final);
    else if (ev.type === "pickup" && ev.racer.isPlayer) audio.pickup();
    else if (ev.type === "coin" && ev.racer.isPlayer) audio.coin();
    else if (ev.type === "boost" && ev.racer.isPlayer) audio.boost();
    else if (ev.type === "hit" && ev.racer.isPlayer) audio.hit();
    else if (ev.type === "explosion") audio.explosion();
    else if (ev.type === "horn") audio.horn();
    else if (ev.type === "swap" && ev.racer.isPlayer) audio.swap();
    else if (ev.type === "use" && ev.racer.isPlayer) audio.pickup();
    else if (ev.type === "lap" && ev.racer.isPlayer) audio.pickup();
  }
  game.race.events.length = 0;
}

function updateGhost(dt) {
  const race = game.race;
  if (game.mode !== "tt" || race.state !== "racing") { game.ghost = null; return; }
  const p = race.player;
  const lapTime = race.time - p.lapStart;
  const lapProgress = ((p.progress % race.track.length) + race.track.length) % race.track.length;
  game.ghostTimer += dt;
  if (game.ghostTimer >= 0.1) {
    game.ghostTimer = 0;
    game.ghostRecord.push([Number(lapTime.toFixed(2)), Math.round(lapProgress), Number(p.x.toFixed(2))]);
  }
  if (p.lap !== game.lastLapSeen) {
    if (p.lastLap && game.ghostRecord.length > 20) {
      const saved = saveGhost(race.trackDef.id, p.lastLap, game.ghostRecord);
      if (saved) {
        game.ghostSamples = game.ghostRecord;
        race.say(`Ghost lap terbaik baru: ${p.lastLap.toFixed(2)}s!`);
      }
    }
    game.ghostRecord = [];
    game.lastLapSeen = p.lap;
  }
  const samples = game.ghostSamples;
  if (!samples.length) { game.ghost = null; return; }
  let lo = samples[0];
  let hi = samples[samples.length - 1];
  for (let i = 0; i < samples.length - 1; i++) {
    if (samples[i][0] <= lapTime && samples[i + 1][0] >= lapTime) {
      lo = samples[i];
      hi = samples[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, hi[0] - lo[0]);
  const t = Math.max(0, Math.min(1, (lapTime - lo[0]) / span));
  const lapBase = Math.floor(Math.max(0, p.progress) / race.track.length) * race.track.length;
  game.ghost = {
    progress: lapBase + lo[1] + (hi[1] - lo[1]) * t,
    x: lo[2] + (hi[2] - lo[2]) * t,
  };
}

function fastForwardRivals() {
  const race = game.race;
  race.state = "racing";
  const step = 1 / 30;
  for (let i = 0; i < 3600 && race.racers.some((r) => !r.finished); i++) {
    race.update(step, autopilot(race));
    race.events.length = 0;
    if (race.state === "finished") race.state = "racing";
  }
  race.state = "finished";
}

function standingsRows(rows, extra) {
  return rows.map((r, i) => `
    <tr class="${r.name === "Raka" ? "me" : ""}">
      <td>${i + 1}</td><td>${r.name}</td><td>${extra(r, i)}</td>
    </tr>`).join("");
}

function showResults() {
  const race = game.race;
  fastForwardRivals();
  const rows = race.rankings();
  if (game.mode === "gp") {
    rows.forEach((r, i) => { game.cup[r.name] += CUP_POINTS[i] || 0; });
    game.cupRace += 1;
    if (game.cupRace >= TRACKS.length) return showPodium(rows);
    const cupRows = [...RACERS].map((d) => ({ name: d.name, pts: game.cup[d.name] }))
      .sort((a, b) => b.pts - a.pts);
    overlay.innerHTML = `<div class="panel">
      <h1>🏁 ${race.trackDef.name}</h1>
      <p>Raka finish P${race.player.place}! Poin cup: 15-12-10-8-6-4-2-1.</p>
      <table>${standingsRows(rows, (r, i) => `+${CUP_POINTS[i]} poin • total ${game.cup[r.name]}`)}</table>
      <h2>Klasemen Monsoon Cup (balapan ${game.cupRace}/4)</h2>
      <table>${cupRows.map((r, i) => `<tr class="${r.name === "Raka" ? "me" : ""}"><td>${i + 1}</td><td>${r.name}</td><td>${r.pts} poin</td></tr>`).join("")}</table>
      <div class="btnrow"><button id="btn-next" type="button">Balapan berikutnya: ${TRACKS[game.cupRace].name} ▶</button></div>
    </div>`;
    overlay.hidden = false;
    document.getElementById("btn-next").onclick = () => startRace("gp", game.cupRace);
    audio.fanfare();
    return;
  }
  overlay.innerHTML = `<div class="panel">
    <h1>🏁 Finish P${race.player.place} — ${race.trackDef.name}</h1>
    <p>Waktu ${race.player.finishTime ? race.player.finishTime.toFixed(2) : "-"}s •
       lap terbaik ${race.player.bestLap ? race.player.bestLap.toFixed(2) + "s" : "-"} •
       🪙 ${race.player.coins} koin.</p>
    <table>${standingsRows(rows, (r) => r.finishTime ? r.finishTime.toFixed(2) + "s" : "DNF")}</table>
    <div class="btnrow">
      <button id="btn-again" type="button">Balapan lagi</button>
      <button id="btn-menu" type="button" class="alt">Menu mode</button>
    </div></div>`;
  overlay.hidden = false;
  document.getElementById("btn-again").onclick = () => startRace(game.mode, game.trackIndex);
  document.getElementById("btn-menu").onclick = showMenu;
  audio.fanfare();
}

function showPodium(lastRows) {
  const cupRows = [...RACERS].map((d) => ({ name: d.name, role: d.role, pts: game.cup[d.name] }))
    .sort((a, b) => b.pts - a.pts);
  const [first, second, third] = cupRows;
  overlay.innerHTML = `<div class="panel">
    <h1>🏆 Monsoon Cup — Podium Akhir</h1>
    <p>Empat track, delapan racer, dua belas item, satu piala. Juara: <b>${first.name}</b> (${first.role})!</p>
    <div class="podium">
      <div class="step p2">🥈<br>${second.name}<br>${second.pts} poin</div>
      <div class="step p1">🥇<br>${first.name}<br>${first.pts} poin</div>
      <div class="step p3">🥉<br>${third.name}<br>${third.pts} poin</div>
    </div>
    <table>${cupRows.map((r, i) => `<tr class="${r.name === "Raka" ? "me" : ""}"><td>${i + 1}</td><td>${r.name}</td><td>${r.pts} poin</td></tr>`).join("")}</table>
    <div class="btnrow">
      <button id="btn-cup-again" type="button">Grand Prix lagi</button>
      <button id="btn-menu" type="button" class="alt">Menu mode</button>
    </div></div>`;
  overlay.hidden = false;
  document.getElementById("btn-cup-again").onclick = () => { resetCup(); startRace("gp", 0); };
  document.getElementById("btn-menu").onclick = showMenu;
  audio.fanfare();
}

function showMenu() {
  game.menuOpen = true;
  game.paused = true;
  const bestLines = TRACKS.map((t) => {
    const best = Number(localStorage.getItem(`lantern-gp-best-${t.id}`) || 0);
    return best ? `${t.name}: ${best.toFixed(2)}s` : `${t.name}: belum ada ghost`;
  }).join(" • ");
  overlay.innerHTML = `<div class="panel">
    <h1>🏮 LANTERN GP</h1>
    <p><b>4 Tracks, 8 Racers, 12 Items, 1 Monsoon Cup.</b> Raka si kurir malam
    melawan Mira, Bimo, Sinta, Kapten Wren, Dara, Joko, dan Putri Komodo.</p>
    <p><b>Kontrol:</b> WASD/Panah nyetir • Shift drift (tahan di tikungan, lepas untuk boost) •
    Space pakai item • P pause • M mute • R respawn. Tombol sentuh muncul di layar kecil.</p>
    <div class="btnrow">
      <button id="btn-gp" type="button">🏆 Grand Prix (4 track)</button>
      <button id="btn-resume" type="button" class="alt">Lanjut balapan</button>
    </div>
    <h2>Single Race — pilih track</h2>
    <div class="trackgrid">
      ${TRACKS.map((t, i) => `<button class="trackbtn" data-single="${i}" type="button">${i + 1}. ${t.name}<small>${t.tagline}</small></button>`).join("")}
    </div>
    <h2>Time Trial + ghost lap terbaik</h2>
    <div class="trackgrid">
      ${TRACKS.map((t, i) => `<button class="trackbtn" data-tt="${i}" type="button">⏱ ${t.name}<small>ghost tersimpan di browser ini</small></button>`).join("")}
    </div>
    <p><small>${bestLines}</small></p>
    <h2>12 item kotak lampion</h2>
    <p>${ITEMS.map((it) => `${it.icon} <b>${it.name}</b>`).join(" • ")}</p>
  </div>`;
  overlay.hidden = false;
  document.getElementById("btn-gp").onclick = () => { resetCup(); startRace("gp", 0); };
  document.getElementById("btn-resume").onclick = () => {
    game.menuOpen = false;
    game.paused = false;
    overlay.hidden = true;
  };
  overlay.querySelectorAll("[data-single]").forEach((btn) => {
    btn.onclick = () => startRace("single", Number(btn.dataset.single));
  });
  overlay.querySelectorAll("[data-tt]").forEach((btn) => {
    btn.onclick = () => startRace("tt", Number(btn.dataset.tt));
  });
}

function showPause() {
  game.paused = true;
  overlay.innerHTML = `<div class="panel">
    <h1>⏸ Pause</h1>
    <p>${game.race.trackDef.name} — lap ${Math.min(game.race.player.lap, game.race.laps)}/${game.race.laps},
    posisi P${game.race.player.place}.</p>
    <div class="btnrow">
      <button id="btn-resume" type="button">Lanjut</button>
      <button id="btn-restart" type="button" class="alt">Restart balapan</button>
      <button id="btn-menu" type="button" class="alt">Menu mode</button>
    </div></div>`;
  overlay.hidden = false;
  document.getElementById("btn-resume").onclick = () => { game.paused = false; overlay.hidden = true; };
  document.getElementById("btn-restart").onclick = () => startRace(game.mode, game.trackIndex);
  document.getElementById("btn-menu").onclick = showMenu;
}

function modeLabel() {
  if (game.mode === "gp") return `GRAND PRIX ${game.cupRace + 1}/4`;
  if (game.mode === "tt") return "TIME TRIAL + GHOST";
  return "SINGLE RACE";
}

function cupLine() {
  if (game.mode !== "gp") return "";
  const sorted = [...RACERS].map((d) => ({ name: d.name, pts: game.cup[d.name] || 0 }))
    .sort((a, b) => b.pts - a.pts);
  return `🏆 Cup: ${sorted.slice(0, 3).map((r) => `${r.name} ${r.pts}`).join(" • ")} • Raka ${game.cup.Raka || 0}`;
}

resetCup();
if (shot === "podium") {
  startRace("gp", 3);
  game.cup = { Raka: 48, Mira: 41, "Putri Komodo": 39, Joko: 30, Sinta: 26, "Kapten Wren": 22, Bimo: 18, Dara: 14 };
  game.cupRace = 4;
  preroll(8);
  showPodium(game.race.rankings());
} else if (shot) {
  const idx = Math.max(0, Math.min(3, Number(shot) - 1 || 0));
  startRace("gp", idx);
} else {
  startRace("gp", 0);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.paused && !game.menuOpen) {
    if (input.consume("Escape")) showMenu();
    else if (input.consume("KeyP")) showPause();
    if (input.consume("KeyM")) {
      const muted = audio.toggleMute();
      game.race.say(muted ? "Suara mati 🔇" : "Suara nyala 🔊");
    }
    if (input.consume("KeyR") && game.race.state === "racing") game.race.respawnPlayer();
    if (!game.paused && !game.menuOpen) {
      game.race.update(dt, playerInput());
      handleEvents();
      updateGhost(dt);
      if (game.race.state === "finished" && !game.finishedHandled && game.mode !== "tt") {
        game.finishedHandled = true;
        showResults();
      }
    }
  } else if (input.consume("Escape") || input.consume("KeyP")) {
    game.paused = false;
    game.menuOpen = false;
    overlay.hidden = true;
  }
  const p = game.race.player;
  audio.engine(p.speed / 1460, p.drifting, game.race.state === "racing" && !game.paused);
  renderer.draw(game.race, { modeLabel: modeLabel(), cupLine: cupLine(), ghost: game.ghost });
  input.endFrame();
}
requestAnimationFrame(frame);
