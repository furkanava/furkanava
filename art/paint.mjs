// "A year of commits, as Amsterdam at night."
//
// Reads art/contributions.json (GitHub GraphQL contributionCalendar) and types a canal out of plain
// ASCII. Every week with commits is one house; every lit window is one commit, stacked from the ground
// up in the order they were made and coloured by how busy that day was. The busiest weeks become a
// warehouse or the Westertoren. The canal underneath mirrors whatever is lit above it.
//
// Usage: node art/paint.mjs   (ANIM=0 → static frame, OUT=file → write somewhere else)

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const INPUT = process.env.IN || join(ROOT, "art", "contributions.json");
const FONT = readFileSync(process.env.FONT || join(HERE, "font.b64"), "utf8").trim(); // JetBrains Mono, ASCII only (OFL)
const OUTPUT = process.env.OUT || join(ROOT, "assets", "year.svg");
const README = join(ROOT, "README.md");
const ANIM = process.env.ANIM !== "0";

// ---------- palette (Tokyo Night) ----------
const RAMP = ["#5B7BD0", "#7AA2F7", "#7DCFFF", "#BB9AF7", "#FF9EDB", "#E0AF68"]; // quiet day → busy day
const INK = {
  far: "#242C42", far2: "#333D5B", wall: "#5A668F", side: "#38415F", trim: "#8792BD", dark: "#333C59",
  star: "#5D6890", star2: "#AEB9E6", moon: "#D5DCF7", moon2: "#7F8AB5", cloud: "#39425F",
  tree: "#3F7A63", tree2: "#2C5548", street: "#4A5578", lamp: "#E0AF68", water: "#232C46", water2: "#303B5C",
  brick0: "#6A5C80", brick1: "#56678F", brick2: "#7D5F69", brick3: "#4C6F7C", brick4: "#756A56", crown: "#7AA2F7", mill: "#46517A", sail: "#8F9BC8", stone: "#46506F",
  text: "#C0CAF5", text2: "#7480AB", beacon: "#FF9EDB", car: "#8792BD",
};

// ---------- canvas, in characters ----------
const COLS = 176, ROWS = 52, CW = 5, CH = 9.3, W = 880, H = Math.round(ROWS * CH + 14);
const GROUND = 39; // last row of the buildings
const cells = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
const put = (x, y, ch, ink, extra) => { if (x >= 0 && x < COLS && y >= 0 && y < ROWS) cells[y][x] = { ch, ink, ...extra }; };
const type = (x, y, s, ink, extra) => [...s].forEach((c, i) => c !== " " && put(x + i, y, c, ink, extra));
const stamp = (x, y, lines, ink, extra) => lines.forEach((l, i) => type(x, y + i, l, ink, extra));

let seed = 20;
const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const reseed = (s) => { seed = [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0; };

// ---------- data ----------
const cal = JSON.parse(readFileSync(INPUT, "utf8")).data.user.contributionsCollection.contributionCalendar;
const weeks = cal.weeks.map((w) => w.contributionDays);
const all = weeks.flat();
const total = all.reduce((a, d) => a + d.contributionCount, 0);
const peak = Math.max(1, ...all.map((d) => d.contributionCount));
const colour = (n) => RAMP[Math.min(5, Math.floor((Math.log1p(n) / Math.log1p(peak)) * 5.999))];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ---------- architecture ----------
// A house is a stack of storeys, top to bottom. {w: inner width, n: window rows, gap: a row of brick between floors}
const GABLES = ["step", "neck", "spout", "bell", "cornice"];
let lastGable = -1, lastLit = "";
function plan(n, i) {
  reseed("canal" + weeks[i][0].date);
  const glyphs = ["#", "H", "8", "0", "@"].filter((g) => g !== lastLit), lit = (lastLit = pick(glyphs)), off = pick([".", ":", "."]);
  const fits = (blocks) => blocks.reduce((a, b) => a + b.n * Math.ceil(b.w / 2), 0);
  lastGable = (lastGable + 1 + Math.floor(rnd() * 3)) % 5;
  let b = { roof: GABLES[lastGable], brick: "brick" + Math.floor(rnd() * 5) };
  if (n >= 90) b = { blocks: [{ w: 5, n: 1 }, { w: 9, n: 3 }, { w: 15, n: 1 }], roof: "westertoren", brick: "brick1" };
  else if (n >= 45) b = { ...b, blocks: [{ w: 13, n: 1 }], roof: "spout" };
  else if (n >= 25) b.blocks = [{ w: 9, n: 1 }];
  else if (n >= 14) b.blocks = [{ w: 7, n: 4, gap: 1 }];
  else if (n >= 6) b.blocks = [{ w: 5, n: 4, gap: 1 }];
  else b.blocks = [{ w: 3, n: 3 + Math.floor(rnd() * 3), gap: 1 }];
  const base = b.blocks[b.blocks.length - 1];
  while (fits(b.blocks) < n * (n >= 90 ? 1.07 : 1.18) + 1) base.n++;
  return { ...b, lit, off, n, week: i, side: 0, w: Math.max(...b.blocks.map((k) => k.w)) + 2 };
}

const mirror = (l) => l + [...l].reverse().slice(1).map((c) => ({ "/": "\\", "(": ")", ")": "(", "_": "_" }[c] || c)).join("");
const ROOFS = { // left half up to and including the middle column, mirrored
  step: (w) => { const h = (w - 1) / 2, by = w > 9 ? 2 : 1, r = [" ".repeat(h) + "_"]; for (let d = 1; d < h; d += by) r.push(" ".repeat(Math.max(0, h - d - by)) + "_".repeat(Math.min(by, h - d)) + "|" + " ".repeat(d - 1) + (d === 1 + by ? "o" : " ")); return r.map(mirror); },
  neck: (w) => { const h = (w - 1) / 2, p = " ".repeat(h - 1); return [p + " _", p + "/_", p + "| ", ...(h > 2 ? [p + "|o"] : []), ({ 2: "_", 3: "_/", 4: "_.'", 5: "_.-'" }[h] || "_".repeat(h - 5) + "_.-'") + "| "].map(mirror); },
  bell: (w) => { const h = (w - 1) / 2; return (h === 2 ? [" .-", "_) "] : h === 3 ? ["  .-", " (  ", "_) o"] : [" ".repeat(h - 1) + ".-", " ".repeat(h - 2) + "/  ", " ".repeat(h - 2) + "( o", "_".repeat(h - 3) + ".'  "]).map(mirror); },
  spout: (w) => { const h = (w - 1) / 2, by = w > 11 ? 2 : 1, r = [" ".repeat(h) + "n"]; for (let d = 1; d < h; d += by) r.push(" ".repeat(Math.max(0, h - d - by + 1)) + (by === 2 ? ".'" : "/") + " ".repeat(Math.max(0, d - by + (by === 2 ? 0 : 0))) + (d === 1 + by ? "o" : " ")); return r.map((l) => mirror(l.slice(0, h + 1).padEnd(h + 1))); },
  cornice: (w) => [" ".repeat(w > 5 ? 2 : 1) + "n", "." + "=".repeat(w - 2) + ".", "|" + "v".repeat(w - 2) + "|"],
  westertoren: (w) => { const c = (w - 1) / 2, p = (k) => " ".repeat(c - k); return [p(0) + "+", p(0) + "|", p(1) + ".o.", p(2) + "(%%%)", p(1) + "\\%/", p(2) + "_|_|_", p(2) + "|:|:|", p(3) + "/=====\\", p(3) + "| .-. |", p(3) + "|( L )|", p(3) + "| '-' |"]; },
};

function build(b) {
  const x0 = b.x, slots = [];
  let y = GROUND;
  const blocks = [...b.blocks].reverse(); // from the ground up
  // street level: door and shop windows
  const w0 = b.w;
  const row = (x, yy, s, ink) => [...s].forEach((c, k) => put(x + k, yy, c, ink));
  const mid = (w0 - 5) / 2, door = w0 === 5 ? "|[]n|" : w0 === 7 ? "|_[]_n|" : "|[]" + "_".repeat(mid - 2) + "n" + "_".repeat(mid - 2) + "[]|";
  row(x0, y, door, b.brick);
  const sideCol = (x, yy, k) => { for (let s = 0; s < b.side; s++) put(x + s, yy, s === b.side - 1 ? "|" : (yy + k) % 2 ? ":" : ".", "side"); };
  sideCol(x0 + w0, y, 0); y--;
  if (w0 >= 9) { row(x0, y, "|" + "=".repeat(w0 - 2) + "|", b.brick); y--; }
  blocks.forEach((k, bi) => {
    const w = k.w + 2, x = x0 + (w0 - w) / 2;
    for (let r = 0; r < k.n; r++) {
      const band = w0 >= 15 && bi === 0 && r > 0 && r % 7 === 0;
      if (band) { row(x, y, "|" + "-".repeat(k.w) + "|", "side"); put(x, y, "|", b.brick); put(x + w - 1, y, "|", b.brick); sideCol(x + w, y, 0); y--; }
      for (let c = 0; c < w; c++) {
        if (c === 0 || c === w - 1) put(x + c, y, "|", b.brick);
        else if (c % 2 === 1) { put(x + c, y, b.off, "dark", { slot: b.week }); slots.push([x + c, y]); }
        else put(x + c, y, k.w > 9 && c % 4 === 0 ? "|" : " ", "side");
      }
      sideCol(x + w, y, r); y--;
      if (k.gap && r < k.n - 1) { row(x, y, "|" + (b.week % 3 ? " :".repeat(k.w).slice(0, k.w) : "_".repeat(k.w)) + "|", "side"); put(x, y, "|", b.brick); put(x + w - 1, y, "|", b.brick); y--; }
    }
    const next = blocks[bi + 1];
    if (next || b.roof === "westertoren") {
      row(x, y, "." + (b.side === 2 ? "=" : "-").repeat(w - 2) + ".", "trim");
      for (let s = 0; s < b.side; s++) put(x + w + s, y, s === b.side - 1 ? "." : "-", "side");
      y--;
    }
  });
  if (GABLES.includes(b.roof) && b.roof !== "cornice") { // the attic, with its hoisting beam
    row(x0, y, "|" + " ".repeat((w0 - 3) / 2) + "+" + " ".repeat((w0 - 3) / 2) + "|", "trim"); put(x0, y, "|", b.brick); put(x0 + w0 - 1, y, "|", b.brick); y--;
  }
  const top = blocks[blocks.length - 1], rw = top.w + 2, rx = x0 + (w0 - rw) / 2;
  const art = ROOFS[b.roof](rw);
  art.forEach((line, k) => {
    const yy = y - art.length + 1 + k, a = line.search(/\S/), z = line.trimEnd().length;
    for (let c = a; c < z; c++) put(rx + c, yy, line[c], line[c] === "*" ? "beacon" : line[c] === "L" ? "star2" : line[c] === "%" ? "crown" : "trim");
  });
  b.top = y - art.length + 1; b.slots = slots;
}

// ---------- layout: every week near its own spot, nudged apart so nothing collides ----------
const span = (b) => b.w + b.side;
const want = (i) => 3 + (i / (weeks.length - 1)) * (COLS - 6);
const visible = (b) => b.slots.filter(([x, y]) => cells[y]?.[x]?.slot === b.week);
const clear = () => cells.forEach((row) => row.fill(null));
let town = [], per = 1, overlap = 0; // per: commits behind one window, 1 unless the year was too busy to fit
function layout() {
  lastGable = -1; lastLit = ""; town = weeks.map((w, i) => [Math.ceil(w.reduce((a, d) => a + d.contributionCount, 0) / per), i]).filter(([n]) => n).map(([n, i]) => plan(n, i));
  overlap = Math.max(0, (town.reduce((a, b) => a + span(b), 0) - (COLS - 4)) / Math.max(1, town.length - 1));
  town.forEach((b) => (b.c = want(b.week)));
  for (let k = 0; k < 4000; k++) {
    town.forEach((b) => (b.c += (want(b.week) - b.c) * 0.004));
    for (let j = 1; j < town.length; j++) { const a = town[j - 1], b = town[j], need = (span(a) + span(b)) / 2 - overlap, d = need - (b.c - a.c); if (d > 0) { a.c -= d / 2; b.c += d / 2; } }
    town.forEach((b) => (b.c = Math.min(COLS - 2 - span(b) / 2, Math.max(2 + span(b) / 2, b.c))));
  }
  town.forEach((b) => (b.x = Math.round(b.c - span(b) / 2)));
}
// Tallest first, so the small ones stand in front. A building half hidden by its neighbour grows until every window fits.
function raise() {
  const backdrop = cells.map((row) => [...row]);
  for (let tries = 0; tries < 12; tries++) {
    backdrop.forEach((row, y) => (cells[y] = [...row]));
    [...town].sort((a, b) => b.n - a.n).forEach(build);
    const dim = town.filter((b) => visible(b).length < b.n);
    if (!dim.length) return town.every((b) => b.top >= 1);
    dim.forEach((b) => b.blocks.at(-1).n++);
  }
  return false;
}
for (per of [1, 2, 3, 5, 10, 20, 50, 100, 250, 1000]) { layout(); const ok = raise(); clear(); if (ok) break; }
const mill = []; // [x, y, char, frame] of the sails
const place = (i) => { // warp the time axis the same way as the buildings
  let p = { week: -1, c: 2 }, q = { week: weeks.length, c: COLS - 2 };
  for (const b of town) { if (b.week <= i) p = b; if (b.week >= i) { q = b; break; } }
  return p.week === q.week ? p.c : p.c + ((i - p.week) / (q.week - p.week)) * (q.c - p.c);
};

// ---------- sky ----------
reseed("sky");
for (let i = 0; i < 190; i++) { const y = Math.floor(rnd() ** 1.4 * 31), big = rnd() < 0.2; put(Math.floor(rnd() * COLS), y, big ? pick(["+", "*", "x"]) : pick([".", ".", "'", "`", ","]), big ? "star2" : "star", { tw: big ? 1 + Math.floor(rnd() * 3) : 0 }); }
stamp(89, 13, ["        _.--~~--._", "__..--~~          ~~--.._____"], "cloud");
stamp(58, 7, ["     __.--~--.__", "_.--'           '~--..__"], "cloud");
stamp(24, 15, ["   _.-~~-._", "--'        '--..__"], "cloud");
{ // the moon, shaded cell by cell
  const mx = 112, my = 9, R = 7.2, ramp = " .:-=+*#%@";
  const craters = [[-0.3, -0.35, 0.24], [0.25, 0.1, 0.3], [-0.15, 0.45, 0.2], [0.45, -0.4, 0.16], [-0.6, 0.1, 0.15]];
  for (let y = 0; y < 18; y++) for (let x = 92; x < 132; x++) {
    const u = ((x - mx) * CW) / (R * CH), v = (y - my) / R, r2 = u * u + v * v;
    if (r2 > 1) { if (r2 < 1.5) cells[y][x] = null; continue; }
    const z = Math.sqrt(1 - r2); let l = Math.max(0, -u * 0.62 - v * 0.3 + z * 0.72);
    for (const [a, b, c] of craters) { const d = Math.hypot(u - a, v - b) / c; if (d < 1) l *= 0.62; else if (d < 1.25) l *= 1.12; }
    const ch = ramp[Math.min(9, Math.round(Math.min(1, l * 1.08) * 9))];
    cells[y][x] = null; if (ch !== " ") put(x, y, ch, l > 0.42 ? "moon" : "moon2");
  }
}
// ---------- the city behind the city ----------
reseed("far");
for (let x = -2; x < COLS;) {
  const w = 5 + 2 * Math.floor(rnd() * 3), h = 9 + Math.floor(rnd() * 6), t = GROUND - h, c0 = (w - 1) / 2, tex = pick([":", ".", "'"]);
  for (let y = t; y <= GROUND; y++) for (let c = 0; c < w; c++) { const edge = c === 0 || c === w - 1; put(x + c, y, edge ? "|" : (c + y) % 2 ? tex : " ", edge ? "far2" : "far"); }
  for (let d = 0; d < c0; d++) { put(x + c0 - d - (d ? 0 : 0), t - c0 + d, d ? "/" : "^", "far2"); if (d) put(x + c0 + d, t - c0 + d, "\\", "far2"); for (let c = 1 - d; c < d; c++) put(x + c0 + c, t - c0 + d, " ", "far"); }
  x += w - 1;
}
{ // a windmill where the houses are lowest; it turns by swapping two drawings
  const low = Array.from({ length: COLS }, () => GROUND);
  town.forEach((b) => { const rows = b.blocks.reduce((a, k) => a + k.n * (k.gap ? 2 : 1), 0) + 6; for (let c = b.x; c < b.x + b.w; c++) low[c] = Math.min(low[c], GROUND - rows); });
  let best = [-1e9, 88]; for (let x = 60; x < COLS - 24; x++) { const near = low.slice(x - 9, x + 10), v = Math.min(...near) * 2 - Math.abs(x - 78) * 0.12; if (v > best[0]) best = [v, x]; }
  const mx = best[1], hub = 20;
  const body = ["  .-^-.", " /:::::\\", " |::O::|", "/:::::::\\", "|:: : ::|", "|:::::::|", "|:: : ::|"];
  body.forEach((l, k) => { for (let c = l.search(/\S/); c < l.length; c++) put(mx - 4 + c, hub - 2 + k, l[c], "mill"); });
  for (let c = -7; c <= 7; c++) put(mx + c, hub + 5, "=", "sail"); // the gallery
  for (let y = hub + 6; y < GROUND - 6; y++) { const h = 5 + ((y - hub - 6) >> 2); for (let c = -h; c <= h; c++) put(mx + c, y, c === -h ? "/" : c === h ? "\\" : (c + y) % 2 ? ":" : " ", "mill"); }
  const blade = (x, y, ch, f) => mill.push([x, y, ch, f]);
  for (let k = 1; k <= 5; k++) { const d = Math.round(k * 1.9);
    for (const [sx, sy, m] of [[1, -1, "/"], [-1, 1, "/"], [-1, -1, "\\"], [1, 1, "\\"]]) { blade(mx + sx * d, hub + sy * k, m, 1); if (k > 1) { const t = sy < 0 ? -1 : 1, e = sx * t; blade(mx + sx * d + (e < 0 ? t : t), hub + sy * k, "#", 1); blade(mx + sx * d + 2 * t, hub + sy * k, "#", 1); } }
    blade(mx, hub - k, "|", 2); blade(mx, hub + k, "|", 2); if (k > 1) for (const e of [1, 2]) { blade(mx + e, hub - k, "#", 2); blade(mx - e, hub + k, "#", 2); } }
  for (let d = 1; d <= 10; d++) { blade(mx + d, hub, "=", 2); blade(mx - d, hub, "=", 2); if (d > 3) { blade(mx + d, hub + 1, "#", 2); blade(mx - d, hub - 1, "#", 2); } }
  put(mx, hub, "O", "trim");
}

// ---------- trees fill the quiet weeks ----------
reseed("park");
const used = new Set(town.flatMap((b) => Array.from({ length: span(b) }, (_, k) => b.x + k)));
for (let x = 1; x < COLS - 5; x++) {
  if ([0, 1, 2, 3, 4].some((k) => used.has(x + k))) continue;
  const t = pick([[" ,@, ", "(%@&)", " '|' "], ["  ^  ", " /|\\ ", " /|\\ ", "  |  "], [" .oO.", "(O8o)", "  Y  "]]);
  stamp(x, GROUND - t.length + 1, t, rnd() < 0.5 ? "tree" : "tree2"); x += 4 + Math.floor(rnd() * 2);
}

// ---------- buildings ----------
raise();
let lights = 0; const short = [];
for (const b of town) {
  reseed("light" + weeks[b.week][0].date);
  const open = visible(b);
  const commits = weeks[b.week].flatMap((d) => Array(d.contributionCount).fill(colour(d.contributionCount))).filter((_, k) => k % per === 0);
  if (open.length < commits.length) short.push([b.week, commits.length, open.length]);
  const on = open.map((p) => [rnd(), p]).sort((p, q) => p[0] - q[0]).slice(0, commits.length).map((p) => p[1]).sort((p, q) => q[1] - p[1] || p[0] - q[0]);
  on.forEach(([x, y], k) => { put(x, y, b.lit, null, { col: commits[k], week: b.week, fl: rnd() < 0.05 }); lights++; });
}

// ---------- street, quay, river ----------
const Q = GROUND + 1;
for (let x = 0; x < COLS; x++) put(x, Q, "=", "street");
reseed("street");
for (let x = 0; x < COLS; x++) put(x, Q + 1, x % 8 === 4 ? "+" : "-", "street");
const taken = [], labels = [];
weeks.forEach((w, i) => { const m = +w[0].date.slice(5, 7) - 1, p = i ? +weeks[i - 1][0].date.slice(5, 7) - 1 : m; if (m !== p && i < weeks.length - 1) { let x = Math.round(place(i)) - 2; if (taken.length && x < taken.at(-1) + 7) x = taken.at(-1) + 7; if (x > COLS - 5) return; taken.push(x); for (let k = -1; k < 6; k++) cells[Q + 1][x + k] = null; labels.push([x + 2.5, Q + 1, MON[m]]); } });
const WATER = Q + 2, DEPTH = ROWS - WATER;
reseed("river");
for (let y = 0; y < DEPTH; y++) for (let x = 0; x < COLS; x++) if (rnd() < 0.42 - y * 0.02) put(x, WATER + y, pick(["~", "-", "~", "_", "."]), rnd() < 0.3 ? "water2" : "water", { wave: (y % 3) + 1 });
const reach = GROUND - 6;
for (let y = 2; y < GROUND; y++) for (let x = 0; x < COLS; x++) {
  const c = cells[y][x]; if (!c?.col) continue;
  const d = ((GROUND - y) / reach) * DEPTH, wy = WATER + Math.floor(d + rnd() * 0.9), wx = x + Math.round((rnd() - 0.5) * (1 + d * 0.5));
  if (wy < ROWS && rnd() < 0.95 - d * 0.04) put(wx, wy, pick(["~", "=", "-", "~"]), null, { ref: c.col, late: c.week, op: Math.max(0.28, 0.8 - (wy - WATER) * 0.07), wave: ((wy - WATER) % 3) + 1 });
}
const calm = (w, from, to, rows) => { let best = [1e9, from]; for (let x = from; x + w < to; x++) { let n = 0; for (let y = WATER; y < WATER + rows; y++) for (let k = 0; k < w; k++) if (cells[y][x + k]?.ref) n++; n += Math.abs(x + w / 2 - COLS / 2) * 0.02; if (n < best[0]) best = [n, x]; } return best[1]; };
const BW = 35, bridge = calm(BW, 50, 135, 6);
{ // the quay is a bridge here: brick, one arch, a string of lights along it
  const c = (BW - 1) / 2;
  for (let y = 0; y < 6; y++) for (let k = 0; k < BW; k++) {
    const u = (k - c) / 13, v = (5.4 - y) / 5.2, rr = u * u + v * v;
    if (rr > 1) { const rim = rr < 1.32; put(bridge + k, WATER + y, k === 0 || k === BW - 1 ? "|" : rim ? ((k + y) % 2 ? "o" : ".") : (k + y * 2) % 4 ? "_" : "|", rim ? "lamp" : "stone"); }
    else if (cells[WATER + y][bridge + k]?.ref) cells[WATER + y][bridge + k] = { ch: "~", ink: "water" };
  }
  reseed("arch"); for (let k = 5; k < BW - 5; k++) for (let y = 6; y < 9; y++) if (rnd() < 0.36 - (y - 6) * 0.09) put(bridge + k, WATER + y, pick(["~", "-", "."]), null, { ref: INK.lamp, op: 0.5 - (y - 6) * 0.1, wave: (y % 3) + 1 });
}
{ // a canal boat
  const boat = ["    ___________________", " __/_|_|_|_|_|_|_|_|_|_\\___", " \\________________________/"], w = 28;
  const left = bridge - w - 4 > 14, x = left ? Math.max(4, bridge - w - 9) : Math.min(COLS - w - 4, bridge + BW + 9);
  boat.forEach((l, k) => { for (let q = l.search(/\S/); q < l.length; q++) put(x + q, WATER + 5 + k, l[q], k === 1 ? "star2" : "trim"); });
}
reseed("bikes");
for (let x = 5; x < COLS - 6; x += 7 + Math.floor(rnd() * 12)) if (rnd() < 0.75) { [" ", "o", "^", "o", " "].forEach((ch, k) => (cells[Q][x + k] = ch === " " ? null : { ch, ink: "star2" })); }

// ---------- sign ----------
const DIGITS = { 0: ["  __  ", " /  \\ ", "| () |", " \\__/ "], 1: [" _ ", "/ |", "| |", "|_|"], 2: [" ___ ", "|_  )", " / / ", "/___|"], 3: [" ____", "|__ /", " |_ \\", "|___/"], 4: [" _ _  ", "| | | ", "|_  _|", "  |_| "], 5: [" ___ ", "| __|", "|__ \\", "|___/"], 6: ["  __ ", " / / ", "/ _ \\", "\\___/"], 7: [" ____ ", "|__  |", "  / / ", " /_/  "], 8: [" ___ ", "( _ )", "/ _ \\", "\\___/"], 9: [" ___ ", "/ _ \\", "\\_, /", " /_/ "] };
{ for (let y = 1; y < 10; y++) for (let x = 2; x < 44; x++) cells[y][x] = null;
  let x = 4; for (const d of String(total)) { stamp(x, 1, DIGITS[d], "text"); x += DIGITS[d][0].length + 1; }
   }

// ---------- svg ----------
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const groups = new Map(); // style key → runs of text
for (let y = 0; y < ROWS; y++) {
  let run = null; const flush = () => { if (run) { if (!groups.has(run.key)) groups.set(run.key, []); groups.get(run.key).push(`<text x="${+(run.x * CW).toFixed(1)}" y="${+((y + 1) * CH + 3).toFixed(1)}">${esc(run.s)}</text>`); } run = null; };
  // walk the row once per style so that text of one colour stays in one run
  const styles = new Map();
  cells[y].forEach((c, x) => { if (!c || c.ch === " ") return; const key = [c.ink || c.col || c.ref, c.op ? +c.op.toFixed(2) : "", c.week != null ? "w" + c.week : "", c.fl ? "f" : "", c.tw ? "t" + c.tw : "", c.wave ? "r" + c.wave : "", c.ink === "beacon" ? "b" : "", c.late ?? ""].join("|"); if (!styles.has(key)) styles.set(key, []); styles.get(key).push([x, c.ch]); });
  for (const [key, list] of styles) { for (const [x, ch] of list) { if (run && x - run.x - run.s.length <= 3) run.s = run.s.padEnd(x - run.x) + ch; else { flush(); run = { key, x, s: ch }; } } flush(); }
}
let body = "";
for (const [key, runs] of groups) {
  const [ink, op, week, fl, tw, wave, b, late] = key.split("|");
  const cls = [week && "w", fl && "f", tw, wave, b].filter(Boolean).join(" ");
  const delay = week ? ` style="animation-delay:${(0.3 + +week.slice(1) * 0.07).toFixed(2)}s${fl ? `,${(6 + (+week.slice(1) * 1.7) % 9).toFixed(1)}s` : ""}"` : "";
  const lit = late ? ` class="w" style="animation-delay:${(0.45 + late * 0.07).toFixed(2)}s"` : ""; // the river lights up just after its building
  body += `<g fill="${INK[ink] || ink}"${lit}><g${op ? ` opacity="${op}"` : ""}><g${cls ? ` class="${cls}"` : ""}${delay}>${runs.join("")}</g></g></g>\n`;
}
const big = (x, y, s, size, ink, mid) => `<text x="${x}" y="${y}" style="font-size:${size}px" fill="${INK[ink]}"${mid ? ' text-anchor="middle"' : ""}>${s}</text>`;
labels.forEach(([x, y, m]) => (body += big((x * CW).toFixed(1), ((y + 1) * CH + 3.4).toFixed(1), m, 10.5, "text2", true)));
body += big(20, 72, "commits in the last year,", 11.5, "text2") + big(20, 87, per === 1 ? "one lit window for each" : `one lit window for every ${per}`, 11.5, "text2");
const css = `@font-face{font-family:M;src:url(data:font/woff2;base64,${FONT}) format("woff2")}text{font:600 ${(CW / 0.6).toFixed(3)}px M,ui-monospace,Menlo,Consolas,monospace;white-space:pre;font-variant-ligatures:none}` + (ANIM ? `
@media (prefers-reduced-motion:no-preference){
.w{animation:on .5s steps(3) both}.w.f{animation:on .5s steps(3) both,fl 9s steps(1) infinite}
.t1{animation:tw 4s ease-in-out infinite}.t2{animation:tw 5.5s 1s ease-in-out infinite}.t3{animation:tw 7s 2s ease-in-out infinite}
.m1{animation:m1 2.8s steps(1) infinite}.m2{animation:m2 2.8s steps(1) infinite}
.b{animation:bl 2.4s steps(1) infinite}
.r1{animation:rv 5s steps(2) infinite}.r2{animation:rv 6.5s -2s steps(2) infinite}.r3{animation:rv 8s -4s steps(2) infinite}
}
@keyframes m1{0%{opacity:1}50%{opacity:0}}@keyframes m2{0%{opacity:0}50%{opacity:1}}@keyframes on{from{opacity:0}}@keyframes fl{0%,100%{opacity:1}46%{opacity:.15}52%{opacity:1}55%{opacity:.15}58%{opacity:1}}
@keyframes tw{50%{opacity:.25}}@keyframes bl{50%{opacity:.15}}@keyframes rv{50%{transform:translateX(${CW}px)}}` : "");
for (const f of [1, 2]) { // the sails
  const rows = new Map(); mill.filter((m) => m[3] === f).forEach(([x, y, ch]) => { if (cells[y][x] && !["far", "far2", "mill", "sail", "star", "star2", "cloud", "moon", "moon2"].includes(cells[y][x].ink)) return; if (!rows.has(y)) rows.set(y, []); rows.get(y).push([x, ch]); });
  let t = ""; for (const [y, list] of rows) for (const [x, ch] of list) t += `<text x="${x * CW}" y="${+((y + 1) * CH + 3).toFixed(1)}">${ch}</text>`;
  body += `<g fill="${INK.sail}" class="m${f}"${f === 2 ? ' opacity="0"' : ""}>${t}</g>\n`;
}
const label = `ASCII drawing of an Amsterdam canal at night: ${total} GitHub contributions of the last year, ${per === 1 ? "one" : per} per lit window.`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">\n<style>${css}</style>\n<rect width="${W}" height="${H}" rx="14" fill="#0D1117"/>\n<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="14" fill="none" stroke="#30363D"/>\n${body}</svg>\n`;

let before = ""; try { before = readFileSync(OUTPUT, "utf8"); } catch {}
console.log(`${total} commits, ${lights} lit windows (1:${per}), ${town.length} buildings, ${(svg.length / 1024).toFixed(0)} KB, overlap ${overlap.toFixed(2)}`, short.length ? "SHORT " + JSON.stringify(short) : "", "top", Math.min(...town.map((b) => b.top)));
if (svg !== before) {
  writeFileSync(OUTPUT, svg);
  if (!process.env.OUT) try { // bust GitHub's image cache, only when the drawing changed
    const md = readFileSync(README, "utf8"), next = md.replace(/year\.svg\?v=\d+/g, `year.svg?v=${Date.now()}`);
    if (next !== md) writeFileSync(README, next);
  } catch {}
}
