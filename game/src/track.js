// Track building: turns a track definition from data.js into the segment
// list the pseudo-3D renderer walks and the simulation collides against.
// One segment is SEG_LEN world units long; x is measured in road half-widths,
// so x = -1 is the left edge of the asphalt and x = 1 the right edge.

export const SEG_LEN = 200;
export const ROAD_HALF = 2100;

export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function easeInOut(a, b, t) {
  const mu = (1 - Math.cos(t * Math.PI)) / 2;
  return a + (b - a) * mu;
}

export function buildTrack(def, seed) {
  const rand = seededRandom(seed * 7919 + def.id.length * 131);
  const segments = [];
  let y = 0;
  for (const [count, curve, hill] of def.pieces) {
    const startY = y;
    const endY = y + hill * SEG_LEN * 1.6;
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 1 : i / (count - 1);
      const segY = easeInOut(startY, endY, t);
      const prevY = segments.length ? segments[segments.length - 1].y2 : 0;
      segments.push({
        index: segments.length,
        curve: curve * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5),
        y1: prevY,
        y2: segY,
        hazard: false,
        shortcut: false,
        width: 1,
        decorL: null,
        decorR: null,
        sign: null,
      });
    }
    y = endY;
  }
  // Close the loop smoothly back to the start height.
  const total = segments.length;
  const drift = segments[total - 1].y2;
  for (let i = 0; i < total; i++) {
    const fix = (drift * i) / total;
    segments[i].y1 -= fix;
    segments[i].y2 -= (drift * (i + 1)) / total;
  }

  // Roadside dressing: a prop on most segments, named billboards spaced out.
  let signAt = 6;
  let signIdx = 0;
  for (let i = 0; i < total; i++) {
    const seg = segments[i];
    if (i % 2 === 0) seg.decorL = def.decor[Math.floor(rand() * def.decor.length)];
    if (i % 2 === 1) seg.decorR = def.decor[Math.floor(rand() * def.decor.length)];
    if (i % 7 === 3) seg.decorL = "lantern";
    if (i % 7 === 6) seg.decorR = "lantern";
    if (i === signAt) {
      seg.sign = def.signs[signIdx % def.signs.length];
      signIdx += 1;
      signAt += 34 + Math.floor(rand() * 18);
    }
  }

  // Signature hazard patches, shortcut lane and the narrow bridge stretch.
  const hazardSpots = [0.16, 0.34, 0.58, 0.79];
  for (const at of hazardSpots) {
    const start = Math.floor(total * at);
    for (let i = start; i < start + 5 && i < total; i++) segments[i].hazard = true;
  }
  if (def.shortcut) {
    const from = Math.floor(total * def.shortcut.from);
    const to = Math.floor(total * def.shortcut.to);
    for (let i = from; i < to; i++) segments[i].shortcut = true;
  }
  if (def.narrow) {
    const from = Math.floor(total * def.narrow[0]);
    const to = Math.floor(total * def.narrow[1]);
    for (let i = from; i < to; i++) segments[i].width = 0.58;
  }

  // Lantern item boxes and coin arcs, placed so a racing line meets them.
  const boxes = [];
  const boxRows = [0.07, 0.22, 0.38, 0.52, 0.66, 0.84, 0.95];
  for (const at of boxRows) {
    const seg = Math.floor(total * at);
    for (const x of [-0.55, 0, 0.55]) boxes.push({ seg, x, takenLap: -1, respawn: 0 });
  }
  const coins = [];
  for (let arc = 0; arc < 12; arc++) {
    const start = Math.floor(rand() * (total - 12)) + 4;
    const lane = [-0.6, -0.25, 0.25, 0.6][Math.floor(rand() * 4)];
    for (let i = 0; i < 6; i++) coins.push({ seg: start + i, x: lane, takenLap: -1 });
  }

  return {
    def,
    segments,
    boxes,
    coins,
    length: total * SEG_LEN,
    segCount: total,
  };
}

export function segmentAt(track, progress) {
  const wrapped = ((progress % track.length) + track.length) % track.length;
  const idx = Math.floor(wrapped / SEG_LEN) % track.segCount;
  return track.segments[idx];
}

export function lapOf(track, progress) {
  return Math.floor(progress / track.length) + 1;
}
