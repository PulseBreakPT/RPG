// Zonas geradas por semente. Tudo o que interessa fica sempre acessível a partir da entrada.
import { rng } from "./rng.js";
import { ZONES } from "./data.js";

export const DIRS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
const at = (d, x, y) => d.grid[y]?.[x] ?? "#";
export const foeAt = (d, x, y) => d.foes.find(f => f.x === x && f.y === y);

// Distâncias a pé desde um ponto. `stop` marca casas onde se entra mas não se atravessa.
export function distances(d, x, y, stop = () => false) {
  const dist = new Map([[x + "," + y, 0]]), queue = [[x, y]];
  while (queue.length) {
    const [cx, cy] = queue.shift(), n = dist.get(cx + "," + cy);
    if (n && stop(cx, cy)) continue;
    for (const [dx, dy] of Object.values(DIRS)) {
      const k = cx + dx + "," + (cy + dy);
      if (at(d, cx + dx, cy + dy) === "#" || dist.has(k)) continue;
      dist.set(k, n + 1); queue.push([cx + dx, cy + dy]);
    }
  }
  return dist;
}

export function generate(zone, seed) {
  const z = ZONES[zone];
  for (let tryN = 0; ; tryN++) {
    const r = rng(seed + tryN * 7919), n = z.size;
    const grid = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) =>
      x === 0 || y === 0 || x === n - 1 || y === n - 1 ? "#" : "."));
    // Filas de contentores com aberturas, como num parque de carga.
    for (let y = 2; y < n - 2; y += 2) for (let x = 2; x < n - 2; x += 2) {
      grid[y][x] = "#";
      const [dx, dy] = r.pick(Object.values(DIRS));
      if (r.next() < .72) grid[y + dy][x + dx] = "#";
    }
    const d = { zone, seed, n, grid, x: 1, y: n - 2, foes: [], key: false, steps: 0, seen: {}, loot: { items: [], sucata: 0, chips: 0, cr: 0 } };
    grid[d.y][d.x] = ".";
    const dist = distances(d, d.x, d.y);
    const free = r.shuffle([...dist].filter(([, v]) => v > 3).map(([k, v]) => [...k.split(",").map(Number), v]));
    if (free.length < n * n * .38) continue;
    const far = [...free].sort((a, b) => b[2] - a[2]);
    const [ex, ey] = far[0], [gx, gy] = far.find(([x, y]) => Math.abs(x - ex) + Math.abs(y - ey) > n / 2) || far[1];
    grid[d.y][d.x] = "<"; grid[ey][ex] = ">";
    d.foes.push({ id: 0, kind: z.guard, lvl: z.lvl + 1, x: gx, y: gy, guard: true });
    const rest = free.filter(([x, y]) => !(x === ex && y === ey) && !(x === gx && y === gy));
    for (let i = 0; i < z.crates; i++) { const [x, y] = rest.pop(); grid[y][x] = "c"; }
    for (let i = 1; i < z.foes; i++) { const [x, y] = rest.pop(); d.foes.push({ id: i, kind: r.pick(z.kinds), lvl: z.lvl + (i > z.foes / 2 ? 1 : 0), x, y }); }
    look(d);
    return d;
  }
}

const VIEW = 4;
export const visible = (d, x, y) => Math.max(Math.abs(x - d.x), Math.abs(y - d.y)) <= VIEW;
function look(d) {
  for (let y = d.y - VIEW; y <= d.y + VIEW; y++) for (let x = d.x - VIEW; x <= d.x + VIEW; x++) if (d.grid[y]?.[x]) d.seen[x + "," + y] = 1;
}

// Um passo. Devolve o que aconteceu: "wall", "fight", "crate", "exit", "locked", "leave" ou "move".
export function step(state, dir) {
  const [dx, dy] = DIRS[dir], x = state.x + dx, y = state.y + dy;
  if (at(state, x, y) === "#") return { d: state, ev: "wall" };
  const enemy = foeAt(state, x, y);
  if (enemy) return { d: state, ev: "fight", foe: enemy };
  const d = { ...state, x, y, steps: state.steps + 1, seen: { ...state.seen }, grid: state.grid.map(r => [...r]), foes: state.foes.map(f => ({ ...f })) };
  look(d);
  const t = at(d, x, y);
  let ev = "move";
  if (t === "c") { d.grid[y][x] = "."; ev = "crate"; }
  if (t === ">") ev = d.key ? "exit" : "locked";
  if (t === "<") ev = "leave";
  if (ev === "exit") return { d, ev };
  // Quem te vê persegue-te passo sim, passo não. O guardião não sai do posto.
  const dist = distances(d, d.x, d.y);
  for (const f of d.foes) {
    const now = dist.get(f.x + "," + f.y) ?? 99;
    f.alert = !f.guard && now <= NOTICE;
    if (!f.alert || d.steps % 2) continue;
    const go = Object.values(DIRS).map(([ax, ay]) => [f.x + ax, f.y + ay]).find(([ax, ay]) => dist.get(ax + "," + ay) < now && !foeAt(d, ax, ay));
    if (!go) continue;
    if (go[0] === d.x && go[1] === d.y) return { d, ev: "fight", foe: f, ambush: true, first: ev };
    [f.x, f.y] = go;
  }
  return { d, ev };
}

// Casas onde quem já vês te deteta: a mesma distância que a perseguição usa.
const NOTICE = 5;
export function watched(d) {
  const out = new Set();
  for (const f of d.foes) if (!f.guard && visible(d, f.x, f.y)) for (const [k, n] of distances(d, f.x, f.y)) if (n <= NOTICE) out.add(k);
  return out;
}

// Caminho mais curto só por casas já vistas e sem adversários pelo meio.
export function route(d, tx, ty) {
  if (!d.seen[tx + "," + ty] || at(d, tx, ty) === "#") return [];
  const dist = distances(d, tx, ty, (x, y) => !!foeAt(d, x, y) || !d.seen[x + "," + y]);
  const path = [];
  let x = d.x, y = d.y, n = dist.get(x + "," + y);
  if (n === undefined) return [];
  while (n > 0) {
    const [dir, [dx, dy]] = Object.entries(DIRS).find(([, [ax, ay]]) => dist.get(x + ax + "," + (y + ay)) === n - 1);
    path.push(dir); x += dx; y += dy; n--;
  }
  return path;
}
