// Estado do jogo e economia. Cada função recebe o estado, altera-o e devolve o texto para o registo.
import { rng } from "./rng.js";
import { SLOTS, RARITY, ZONES, QUESTS, FOES } from "./data.js";
import { generate, step } from "./dungeon.js";
import { makeFoe, startCombat, simulate } from "./combat.js";
import { newPuzzle, guess } from "./puzzle.js";

export const STIM_PRICE = 25;
export const BOT_CAP = 240; // minutos

export function newGame(seed = Date.now() % 1e9) {
  const g = { v: 1, seed, nextId: 1, lvl: 1, xp: 0, hp: 0, cr: 40, stims: 2, sucata: 2, chips: 0, points: 0,
    attrs: { pontaria: 0, blindagem: 0, vigor: 0, qi: 0 }, gear: { arma: null, especial: null, casaco: null, implante: null }, bag: [], stats: {}, quest: 0,
    shop: [], run: null, fight: null, terminal: null, bot: null, log: [] };
  g.gear.arma = makeItem(g, "arma", 1, 0);
  g.gear.especial = makeItem(g, "especial", 1, 0);
  g.hp = totals(g).hp;
  g.terminal = newPuzzle(roll(g), tries(g));
  restock(g);
  say(g, "s", "Bem-vindo ao Porto Zero. O Contramestre tomou o cais e alguém tem de o devolver.");
  return g;
}
export const say = (g, who, text) => { g.log.push({ who, text }); if (g.log.length > 120) g.log.splice(0, g.log.length - 120); };
const roll = g => (g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0);
export const count = (g, k, n = 1) => { g.stats[k] = (g.stats[k] || 0) + n; };
const tries = g => 6 + g.attrs.qi;

export const xpNeeded = lvl => 42 + 35 * lvl;
export function gainXp(g, n) {
  n = Math.round(n * (1 + g.attrs.qi * .1));
  g.xp += n;
  while (g.xp >= xpNeeded(g.lvl)) {
    g.xp -= xpNeeded(g.lvl); g.lvl++; g.points++;
    g.hp = totals(g).hp;
    say(g, "s", `Subiste ao nível ${g.lvl}. Vida reposta e 1 ponto para atribuir no Perfil.`);
  }
  return n;
}

export function totals(g, gear = g.gear) {
  const t = { atk: 1 + g.attrs.pontaria, spc: 2 + 2 * g.attrs.pontaria, def: 4 + 2 * g.attrs.blindagem, hp: 44 + 7 * g.lvl + 8 * g.attrs.vigor };
  for (const it of Object.values(gear)) if (it) for (const k in it.stats) t[k] += it.stats[k];
  return t;
}

const BASE = { atk: l => 5 + 1.7 * l, spc: l => 11 + 4 * l, def: l => 2 + 1.1 * l, hp: l => 7 + 4.5 * l };
const EXTRA = { atk: "da Mira", spc: "do Relâmpago", def: "do Lastro", hp: "da Maré" };
export function makeItem(g, slot, lvl, rar) {
  const r = rng(roll(g)), main = SLOTS[slot].stat, stats = { [main]: Math.round(BASE[main](lvl) * RARITY[rar].mult) };
  let name = r.pick(SLOTS[slot].bases);
  if (rar) {
    const k = r.pick(Object.keys(BASE).filter(s => s !== main));
    stats[k] = Math.max(1, Math.round(BASE[k](lvl) * (rar === 2 ? .35 : .2)));
    name += " " + EXTRA[k];
  }
  return { id: g.nextId++, slot, name, lvl, rar, plus: 0, stats };
}
export const power = it => it ? Math.round(Object.entries(it.stats).reduce((n, [k, v]) => n + v * { atk: 3, spc: 1.3, def: 2.4, hp: .6 }[k], 0)) : 0;
export const price = it => Math.round(power(it) * (1.4 + it.rar * .5));
export const sellPrice = it => Math.max(1, Math.round(price(it) * .35));
export const bestFor = (g, slot) => g.bag.filter(i => i.slot === slot).sort((a, b) => power(b) - power(a))[0];

function dropRarity(r, bonus = 0) { const n = r.next() + bonus; return n > .93 ? 2 : n > .62 ? 1 : 0; }
export function restock(g) {
  g.shop = Object.keys(SLOTS).map(slot => makeItem(g, slot, g.lvl, dropRarity(rng(roll(g)))));
}

export function equip(g, id) {
  if (g.fight) return;
  const i = g.bag.findIndex(x => x.id === id);
  if (i < 0) return;
  const it = g.bag[i], old = g.gear[it.slot], before = totals(g).hp;
  g.bag.splice(i, 1);
  if (old) g.bag.push(old);
  g.gear[it.slot] = it;
  // Trocar de peças nunca cura: só acompanha a mudança do máximo.
  const after = totals(g).hp;
  g.hp = Math.max(1, Math.min(after, g.hp + Math.min(0, after - before)));
  count(g, "equips");
  say(g, "p", `Equipas ${it.name}.`);
}
export function sell(g, ids) {
  const sold = g.bag.filter(i => ids.includes(i.id)), n = sold.reduce((s, i) => s + sellPrice(i), 0);
  if (!sold.length) return;
  g.bag = g.bag.filter(i => !ids.includes(i.id));
  g.cr += n;
  say(g, "p", sold.length === 1 ? `Vendes ${sold[0].name} por ${n} créditos.` : `Vendes ${sold.length} peças por ${n} créditos.`);
}
export const upgrades = g => Object.keys(SLOTS).map(s => bestFor(g, s)).filter(i => i && power(i) > power(g.gear[i.slot]));
export const equipBest = g => upgrades(g).forEach(i => equip(g, i.id));
// Peças que não melhoram nada em relação ao que está equipado.
export const surplus = g => g.bag.filter(i => power(i) <= power(g.gear[i.slot]));
export function buy(g, id) {
  if (g.run) return;
  const it = g.shop.find(i => i.id === id);
  if (!it || g.cr < price(it)) return;
  g.cr -= price(it); g.shop = g.shop.filter(i => i !== it); g.bag.push(it);
  say(g, "p", `Compras ${it.name}.`);
}

export function healOffer(g) {
  const max = totals(g).hp, missing = max - g.hp, cost = Math.ceil(missing / 4);
  if (missing <= 0) return null;
  if (g.cr >= cost) return { to: max, cost };
  return g.hp < max / 2 ? { to: Math.ceil(max / 2), cost: 0 } : null;
}
export function heal(g) {
  if (g.run) return;
  const o = healOffer(g);
  if (!o) return;
  say(g, "p", `O Dr. Maré trata de ti: +${o.to - g.hp} de vida${o.cost ? "" : ", por conta da casa"}.`);
  g.hp = o.to; g.cr -= o.cost;
}
export function buyStim(g) { if (g.run || g.cr < STIM_PRICE) return; g.cr -= STIM_PRICE; g.stims++; say(g, "p", "Compras um estimulante."); }

export const printCost = g => ({ sucata: 3, cr: 15 + 5 * g.lvl });
export function print(g, slot) {
  if (g.run) return;
  const c = printCost(g);
  if (g.sucata < c.sucata || g.cr < c.cr) return;
  g.sucata -= c.sucata; g.cr -= c.cr;
  // A Impressora garante, no mínimo, uma peça rara.
  const it = makeItem(g, slot, g.lvl, rng(roll(g)).next() > .8 ? 2 : 1);
  g.bag.push(it); count(g, "crafts");
  say(g, "p", `A Impressora entrega: ${it.name} (${RARITY[it.rar].name}).`);
}
export const MAX_PLUS = 5;
export const calibrateCost = it => ({ chips: 1 + Math.floor(it.plus / 2), cr: 12 + 10 * it.plus });
export const calibrated = it => Object.fromEntries(Object.entries(it.stats).map(([k, v]) => [k, v + Math.max(1, Math.round(v * .08))]));
export function calibrate(g, slot) {
  if (g.run) return;
  const it = g.gear[slot];
  if (!it || it.plus >= MAX_PLUS) return;
  const c = calibrateCost(it);
  if (g.chips < c.chips || g.cr < c.cr) return;
  g.chips -= c.chips; g.cr -= c.cr;
  g.gear[slot] = { ...it, plus: it.plus + 1, stats: calibrated(it) };
  count(g, "crafts");
  say(g, "p", `${it.name} passa a +${it.plus + 1}.`);
}

export const terminalReward = g => ({ cr: 40 + 15 * g.lvl, xp: 20 + 5 * g.lvl, chips: 1 });
export function tryCode(g, value) {
  if (g.run) return;
  if (g.terminal.done) return;
  g.terminal = guess(g.terminal, value);
  if (g.terminal.done === "win") {
    const r = terminalReward(g);
    g.cr += r.cr; g.chips += r.chips; count(g, "hacks");
    say(g, "p", `Decifras o código ${g.terminal.code}: +${r.cr} créditos e +1 chip.`);
    gainXp(g, r.xp);
  } else if (g.terminal.done) say(g, "s", `O Terminal bloqueou. O código era ${g.terminal.code}.`);
}

export function botEarned(g, now = Date.now()) {
  if (!g.bot) return { min: 0, cr: 0 };
  const min = Math.max(0, Math.min(BOT_CAP, Math.floor((now - g.bot.from) / 60000)));
  return { min, cr: Math.floor(min * botRate(g)) };
}
export const botRate = g => 1 + g.lvl * .25;
export function botStart(g, now = Date.now()) { if (g.bot) return; g.bot = { from: now }; say(g, "s", "O BOT-12 começa a carregar contentores."); }
export function botCollect(g, now = Date.now()) {
  const { cr } = botEarned(g, now);
  if (!cr) return;
  g.cr += cr; g.bot = { from: now };
  say(g, "p", `Recolhes ${cr} créditos do BOT-12.`);
}

export function enter(g, zone) {
  if (g.run || g.lvl < ZONES[zone].lvl) return;
  g.run = generate(zone, roll(g));
  say(g, "s", `Entras em ${ZONES[zone].name}. O guardião tem o cartão da saída.`);
}
export function move(g, dir) {
  if (!g.run || g.fight) return "none";
  const r = step(g.run, dir);
  g.run = r.d;
  if (g.hp < totals(g).hp * .35 && ["move", "crate", "locked"].includes(r.ev)) bleed(g, 1);
  if (r.ev === "crate" || r.first === "crate") openCrate(g);
  if (r.ev === "locked") say(g, "s", "A saída está trancada. Falta o cartão do guardião.");
  if (r.ev === "exit") finish(g, true);
  if (r.ev === "leave") say(g, "s", "Estás na entrada. Podes sair e guardar o que encontraste.");
  if (r.ev === "fight") {
    const f = makeFoe(r.foe.kind, r.foe.lvl), t = totals(g);
    g.fight = { foe: r.foe.id, c: startCombat({ hp: g.hp, max: t.hp, atk: t.atk, spc: t.spc, def: t.def, stims: g.stims }, f) };
    say(g, "e", r.ambush ? `${f.name} apanha-te.` : `Enfrentas ${f.name}, nível ${f.lvl}.`);
  }
  return r.ev;
}
// O teu sangue fica no chão: onde te feriram e, com pouca vida, por onde passas.
function bleed(g, n) {
  const k = g.run.x + "," + g.run.y, b = g.run.blood || {};
  g.run = { ...g.run, blood: { ...b, [k]: Math.min(4, (b[k] || 0) + n) } };
}
function openCrate(g) {
  const r = rng(roll(g)), z = ZONES[g.run.zone], l = g.run.loot, got = [];
  const cr = r.int(6, 12) + 4 * z.lvl; l.cr += cr; got.push(`${cr} créditos`);
  const n = r.int(1, 2); l.sucata += n; got.push(`${n} de sucata`);
  if (r.next() < .3) { l.chips++; got.push("1 chip"); }
  if (r.next() < .45) { const it = makeItem(g, r.pick(Object.keys(SLOTS)), z.lvl + r.int(0, 1), dropRarity(r)); l.items.push(it); got.push(it.name); }
  count(g, "crates");
  say(g, "p", `Abres uma caixa: ${got.join(", ")}.`);
}

// Fecha o combate: recompensa em caso de vitória, perda do saque em caso de derrota.
export function settle(g) {
  const { c, foe } = g.fight;
  if (!c.over) return null;
  g.stims = c.p.stims; g.fight = null;
  if (c.over === "loss") { finish(g, false); return { win: false }; }
  g.hp = c.p.hp;
  if (c.p.lost) bleed(g, Math.min(4, 1 + Math.floor(c.p.lost / totals(g).hp * 8)));
  const f = g.run.foes.find(x => x.id === foe), r = rng(roll(g)), l = g.run.loot, out = { win: true, items: [] };
  g.run = { ...g.run, foes: g.run.foes.filter(x => x.id !== foe) };
  out.cr = 5 + 4 * f.lvl; l.cr += out.cr;
  if (f.guard) { g.run.key = true; l.chips++; say(g, "s", "Ficas com o cartão da saída e 1 chip."); }
  if (f.guard || r.next() < .3) { const it = makeItem(g, r.pick(Object.keys(SLOTS)), f.lvl, f.guard ? Math.max(1, dropRarity(r, .15)) : dropRarity(r)); l.items.push(it); out.items.push(it); say(g, "p", `Encontras ${it.name} (${RARITY[it.rar].name}).`); }
  count(g, "kills");
  out.xp = gainXp(g, Math.round((9 + 5 * f.lvl) * FOES[f.kind].hp));
  return out;
}
export function finish(g, won) {
  const { zone, loot } = g.run;
  g.run = null;
  if (won === false) {
    g.hp = Math.ceil(totals(g).hp / 2);
    say(g, "s", "Acordas na Clínica. O saque desta incursão ficou para trás.");
  } else {
    g.cr += loot.cr; g.sucata += loot.sucata; g.chips += loot.chips; g.bag.push(...loot.items);
    say(g, "s", `Guardas ${loot.cr} créditos, ${loot.sucata} de sucata e ${loot.items.length} ${loot.items.length === 1 ? "peça" : "peças"}.`);
    if (won) { count(g, "clear_" + zone); say(g, "s", `${ZONES[zone].name}: zona concluída.`); gainXp(g, 15 * ZONES[zone].lvl); }
  }
  g.last = { zone, won, loot: won === false ? null : loot };
  restock(g);
  if (g.terminal.done || !g.terminal.guesses.length) g.terminal = newPuzzle(roll(g), tries(g));
}
export const canLeave = g => g.run && g.run.grid[g.run.y][g.run.x] === "<";

export const questState = (g, i = g.quest) => { const q = QUESTS[i]; return q && { ...q, now: Math.min(q.goal, g.stats[q.stat] || 0), ready: (g.stats[q.stat] || 0) >= q.goal }; };
export function claim(g) {
  const q = questState(g);
  if (!q?.ready) return;
  g.quest++; g.cr += q.cr;
  say(g, "s", `Missão «${q.name}» concluída: +${q.cr} créditos.`);
  gainXp(g, q.xp);
}
export function spend(g, k) {
  if (g.fight || !g.points || !(k in g.attrs)) return;
  g.points--; g.attrs[k]++;
  if (k === "vigor") g.hp += 8;
  if (k === "qi" && !g.terminal.done) g.terminal.tries++;
}

// ——— Leitura da situação ———
const memo = new Map();
export function readiness(g, zone) {
  const t = totals(g), z = ZONES[zone], player = { hp: g.hp, max: t.hp, atk: t.atk, spc: t.spc, def: t.def, stims: g.stims }, k = zone + JSON.stringify(player);
  if (!memo.has(k)) {
    if (memo.size > 60) memo.clear();
    const r = simulate(player, makeFoe(z.guard, z.lvl + 1));
    memo.set(k, { ...r, level: !r.win ? "above" : r.hp >= t.hp * .5 ? "fit" : "risky" });
  }
  return memo.get(k);
}
export const wounded = g => 1 - (g.fight ? g.fight.c.p.hp : g.hp) / totals(g).hp;

// A jogada mais útil neste momento, com o motivo. A ordem é a prioridade.
export function nextMove(g, now = Date.now()) {
  const t = totals(g), q = questState(g), ups = upgrades(g), heal = healOffer(g), bot = botEarned(g, now);
  const open = Object.keys(ZONES).filter(z => g.lvl >= ZONES[z].lvl), best = [...open].reverse().find(z => readiness(g, z).level === "fit") || open[0];
  if (q?.ready) return { act: "claim", label: `Receber ${q.cr} créditos`, title: `Missão cumprida: ${q.name}`, why: "A recompensa está à tua espera." };
  if (ups.length) return { act: "equip-best", label: "Equipar o melhor", title: ups.length === 1 ? `Tens melhor na mochila: ${ups[0].name}` : `Tens ${ups.length} peças melhores na mochila`, why: "Sem custo, e conta já no próximo combate." };
  if (g.points) return { act: "go", arg: "perfil", label: "Atribuir pontos", title: g.points === 1 ? "Tens 1 ponto por atribuir" : `Tens ${g.points} pontos por atribuir`, why: "Só contam depois de escolheres o atributo." };
  if (heal && g.hp < t.hp * .6) return { act: "go", arg: "clinica", label: "Ir à Clínica", title: `Estás com ${g.hp} de ${t.hp} de vida`, why: heal.cost ? `Curar tudo custa ${heal.cost} créditos.` : "Curam-te até metade, sem custo." };
  if (bot.min >= BOT_CAP) return { act: "go", arg: "bot", label: "Ir ao bot", title: "O BOT-12 está cheio", why: `Tens ${bot.cr} créditos para recolher e ele está parado.` };
  if (!g.terminal.done) return { act: "go", arg: "terminal", label: "Abrir o Terminal", title: "Há um código por decifrar", why: `Vale ${terminalReward(g).cr} créditos e 1 chip, sem risco.` };
  const c = printCost(g);
  if (g.sucata >= c.sucata && g.cr >= c.cr) return { act: "go", arg: "impressora", label: "Ir à Impressora", title: "Já podes fabricar uma peça", why: `Tens a sucata e os ${c.cr} créditos necessários.` };
  return { act: "enter", arg: best, label: `Entrar: ${ZONES[best].name}`, title: "Estás em condições de avançar", why: `${ZONES[best].name} é a zona certa para o teu equipamento.` };
}
