// LANTERN GP content tables: the four Monsoon Cup tracks, the eight racers
// on the grid, and the twelve items that come out of the lantern boxes.
// The title numbers are these tables: 4 tracks, 8 racers, 12 items, 1 cup.

export const CUP_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
export const LAPS_PER_RACE = 3;

// Each track is a list of road pieces: [segments, curve, hill].
// curve bends the road sideways (sign = direction), hill raises it.
// `hazard` names the signature trouble of the track, `shortcut` the lane
// that rewards a brave line, `decor` the roadside props that get drawn,
// and `signs` the named billboards a driver reads at speed.
export const TRACKS = [
  {
    id: "kanal",
    name: "Kanal Monsoon Jakarta",
    tagline: "Hujan deras, genangan licin, jembatan sempit di atas kanal.",
    hazard: "puddle",
    hazardLabel: "GENANGAN LICIN",
    shortcut: null,
    narrow: [0.42, 0.52],
    sky: ["#33415e", "#5b7ba5", "#9db8cc"],
    far: "#22304a",
    near: "#2e4258",
    ground: ["#3d5a4c", "#35503f"],
    road: ["#4a4f5e", "#434856"],
    rumble: ["#e8e3d5", "#c0392b"],
    lane: "#f5d76e",
    fog: "rgba(140,170,200,0.35)",
    rain: true,
    decor: ["lantern", "warung", "sign", "crowd", "tree", "lantern", "boat"],
    signs: ["MONSOON CUP", "WARUNG MIRA", "SATE BIMO", "KANAL 3", "HUJAN = GRIP?", "LAMPION GP"],
    pieces: [
      [26, 0, 0], [22, 1.6, 2], [18, 0, -2], [26, -2.4, 0], [16, 0, 3],
      [24, 3.2, -3], [18, -1.2, 0], [22, 0, 2], [26, -3.4, -2], [18, 1.4, 0],
      [20, 0, -3], [24, 2.6, 3], [16, -2.0, 0], [22, 0, 0],
    ],
  },
  {
    id: "bromo",
    name: "Lereng Bromo",
    tagline: "Kabut abu, hairpin tajam, dan shortcut berani di bibir kawah.",
    hazard: "ash",
    hazardLabel: "ABU VULKANIK",
    shortcut: { from: 0.55, to: 0.68, side: 1, label: "SHORTCUT KAWAH" },
    narrow: null,
    sky: ["#6b5a6e", "#b08a7a", "#e3c39a"],
    far: "#4c3a44",
    near: "#5d463e",
    ground: ["#8a7460", "#7d6854"],
    road: ["#5d554e", "#554e47"],
    rumble: ["#efe6d8", "#8d6e63"],
    lane: "#ffe9b0",
    fog: "rgba(214,192,170,0.45)",
    rain: false,
    decor: ["rock", "sign", "tree", "crowd", "lantern", "rock", "horse"],
    signs: ["BROMO 2329M", "HAIRPIN!", "KAWAH ->", "ABU LICIN", "SINTA ARSIP", "MONSOON CUP"],
    pieces: [
      [22, 0, 4], [20, -3.8, 3], [14, 0, -2], [22, 4.4, 2], [16, -1.6, 5],
      [24, 0, -4], [20, -4.6, 0], [14, 2.2, 3], [22, 0, -3], [20, 3.8, -2],
      [16, -3.0, 4], [22, 0, 0], [18, 1.8, -4], [20, 0, 2],
    ],
  },
  {
    id: "kanopi",
    name: "Kanopi Kalimantan",
    tagline: "Jembatan kayu di atas sungai, liana shortcut di antara pohon raksasa.",
    hazard: "plank",
    hazardLabel: "PAPAN RAPUH",
    shortcut: { from: 0.3, to: 0.44, side: -1, label: "LIANA SHORTCUT" },
    narrow: [0.68, 0.8],
    sky: ["#7fc8a9", "#b5e3c8", "#e8f7d9"],
    far: "#1e5631",
    near: "#2d6a4f",
    ground: ["#2f7d4f", "#2a7046"],
    road: ["#9a6b43", "#8f623c"],
    rumble: ["#f4e3c2", "#2d6a4f"],
    lane: "#fff3c4",
    fog: "rgba(190,235,205,0.30)",
    rain: false,
    decor: ["tree", "lantern", "sign", "bird", "crowd", "tree", "vine"],
    signs: ["SUNGAI DI BAWAH", "LIANA ->", "HUTAN HUJAN", "JANGAN LIHAT BAWAH", "PUTRI KOMODO", "MONSOON CUP"],
    pieces: [
      [24, 0, 2], [20, 2.8, -2], [16, 0, 4], [24, -3.2, 0], [18, 1.2, -4],
      [22, 0, 3], [20, 3.6, -3], [16, -2.4, 0], [24, 0, -2], [18, -3.4, 4],
      [20, 1.6, 0], [22, 0, -3], [16, 2.4, 2], [20, 0, 0],
    ],
  },
  {
    id: "ampat",
    name: "Karang Raja Ampat",
    tagline: "Sunset di dermaga, ombak menyapu lintasan karang tiap beberapa detik.",
    hazard: "wave",
    hazardLabel: "OMBAK MENYAPU",
    shortcut: null,
    narrow: null,
    sky: ["#3b2d5e", "#c65d7b", "#f7b267"],
    far: "#43305e",
    near: "#5e3a5e",
    ground: ["#2a9d8f", "#248a7e"],
    road: ["#e9d8a6", "#e0cb92"],
    rumble: ["#ffffff", "#ee6c4d"],
    lane: "#ffffff",
    fog: "rgba(247,178,103,0.28)",
    rain: false,
    decor: ["palm", "lantern", "sign", "boat", "crowd", "palm", "rock"],
    signs: ["RAJA AMPAT", "DERMAGA 7", "OMBAK DATANG", "KAPTEN WREN", "SUNSET GP", "MONSOON CUP"],
    pieces: [
      [26, 0, 0], [22, -2.2, 2], [18, 0, -2], [24, 3.0, 0], [16, 0, 3],
      [22, -3.6, -3], [18, 1.4, 0], [24, 0, 2], [20, 2.8, -2], [16, -1.8, 0],
      [22, 0, -3], [24, -2.6, 3], [18, 3.2, 0], [20, 0, 0],
    ],
  },
];

// speed / accel / handling are multipliers around 1. style steers the AI:
// aggressive bumps for position, drifter lives on drift boost, spammer
// fires items the moment a box gives one, steady rarely makes a mistake.
export const RACERS = [
  { name: "Raka", role: "kurir malam Jakarta", color: "#f97316", dark: "#9a3412", speed: 1.0, accel: 1.0, handling: 1.0, style: "player" },
  { name: "Mira", role: "mekanik warung kopi", color: "#e63946", dark: "#8d1d28", speed: 1.015, accel: 0.96, handling: 1.08, style: "drifter" },
  { name: "Bimo", role: "tukang sate keliling", color: "#ffb703", dark: "#9a6a00", speed: 0.99, accel: 1.1, handling: 0.94, style: "spammer" },
  { name: "Sinta", role: "arsiparis kota tua", color: "#4361ee", dark: "#24337e", speed: 1.005, accel: 0.99, handling: 1.05, style: "steady" },
  { name: "Kapten Wren", role: "nahkoda dermaga tujuh", color: "#2a9d8f", dark: "#175e55", speed: 1.02, accel: 0.94, handling: 0.97, style: "aggressive" },
  { name: "Dara", role: "dukun cuaca", color: "#9d4edd", dark: "#5a189a", speed: 0.995, accel: 1.04, handling: 1.02, style: "spammer" },
  { name: "Joko", role: "ojek legendaris", color: "#06d6a0", dark: "#047857", speed: 1.01, accel: 1.06, handling: 0.92, style: "aggressive" },
  { name: "Putri Komodo", role: "penjaga karang timur", color: "#ef476f", dark: "#9d2447", speed: 1.025, accel: 0.92, handling: 1.1, style: "drifter" },
];

// The twelve lantern-box items. `kind` groups how the race sim applies it:
// self (instant on the holder), trap (dropped behind), shot (fired ahead),
// field (hits several rivals at once).
export const ITEMS = [
  { id: "cabai", name: "Turbo Cabai", icon: "🌶", kind: "self", blurb: "Boost pedas 2,5 detik." },
  { id: "batik", name: "Perisai Batik", icon: "🛡", kind: "self", blurb: "Menangkis satu serangan." },
  { id: "pisang", name: "Pisang Licin", icon: "🍌", kind: "trap", blurb: "Jatuhkan di belakangmu." },
  { id: "petasan", name: "Petasan", icon: "🧨", kind: "shot", blurb: "Ledakan lurus ke depan." },
  { id: "magnet", name: "Magnet Koin", icon: "🧲", kind: "self", blurb: "Koin melompat ke kartmu." },
  { id: "payung", name: "Payung Anti-Hujan", icon: "☂", kind: "self", blurb: "Grip penuh di genangan." },
  { id: "roket", name: "Roket Lampion", icon: "🏮", kind: "shot", blurb: "Mengejar kart di depan." },
  { id: "oli", name: "Oli Bekas", icon: "🛢", kind: "trap", blurb: "Genangan oli lebar di belakang." },
  { id: "bintang", name: "Bintang Kebal", icon: "⭐", kind: "self", blurb: "Kebal + cepat, tabrak rival!" },
  { id: "tukar", name: "Tukar Posisi", icon: "🔀", kind: "field", blurb: "Bertukar tempat dengan kart di depan." },
  { id: "hujan", name: "Hujan Lokal", icon: "🌧", kind: "field", blurb: "Rival terdekat jadi licin dan lambat." },
  { id: "klakson", name: "Klakson Shockwave", icon: "📯", kind: "field", blurb: "Gelombang suara melempar rival di dekatmu." },
];

export function itemById(id) {
  return ITEMS.find((it) => it.id === id) || ITEMS[0];
}
