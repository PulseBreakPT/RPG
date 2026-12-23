// Combate determinista: o adversário anuncia o que vai fazer e todos os números são exatos.
import { FOES } from "./data.js";

export const ACTIONS = {
  shot: { name: "Disparar", cost: 1 },
  special: { name: "Especial", cost: 2 },
  guard: { name: "Proteger", cost: 1 },
  scan: { name: "Analisar", cost: 1 },
  stim: { name: "Estimulante", cost: 1 },
};
export const ENERGY = 3;

export function makeFoe(kind, lvl) {
  const f = FOES[kind], hp = Math.round((26 + 16 * lvl) * f.hp);
  return { kind, name: f.name, lvl, hp, max: hp, atk: Math.round((8.4 + 4.3 * lvl) * f.atk), armor: Math.round(lvl * f.armor), shield: 0, charged: false, repairs: f.repair ? 2 : 0, intent: null };
}

export function startCombat(player, foe) {
  const c = { p: { ...player, energy: ENERGY, block: 0 }, e: { ...foe }, turn: 0, exposed: 0, over: null };
  c.e.intent = chooseIntent(c);
  return c;
}

// O adversário reage ao estado do combate; só segue o ciclo quando não tem nada melhor.
export function chooseIntent(c) {
  const { p, e } = c, kit = FOES[e.kind].kit;
  if (e.charged) return "heavy";
  if (e.atk >= p.hp) return "attack";
  if (e.repairs > 0 && e.hp < e.max * .45) return "repair";
  if (c.exposed > 0 && kit.includes("shield") && !e.shield) return "shield";
  return kit[c.turn % kit.length];
}

export const armorOf = e => e.armor + e.shield;
export function damageOf(c, id) {
  const boost = c.exposed > 0 ? 1.5 : 1;
  if (id === "shot") return Math.max(1, Math.round(c.p.atk * boost) - armorOf(c.e));
  if (id === "special") return Math.round(c.p.spc * boost);
  return 0;
}
export const healOf = c => Math.min(c.p.max - c.p.hp, Math.round(c.p.max * .4));
export const interrupts = c => ["charge", "repair"].includes(c.e.intent);

export function whyNot(c, id) {
  if (c.over) return "O combate terminou";
  if (c.p.energy < ACTIONS[id].cost) return "Energia insuficiente";
  if (id === "scan" && c.exposed > 0) return "Já está exposto";
  if (id === "stim" && c.p.stims < 1) return "Sem estimulantes";
  if (id === "stim" && c.p.hp >= c.p.max) return "Vida no máximo";
  return "";
}

// O que cada intenção vale, para mostrar antes de acontecer.
const heavy = e => Math.round(e.atk * 2.2), plating = e => 2 + e.lvl, mend = e => Math.min(e.max - e.hp, Math.round(e.max * .25));
export function omen(c) {
  const { e } = c, raw = forecast(c).raw;
  return raw ? { n: "−" + raw } : e.intent === "charge" ? { n: "−" + heavy(e), later: true } : e.intent === "shield" ? { n: "+" + plating(e) } : e.intent === "repair" ? { n: "+" + mend(e) } : { n: "0" };
}

// Quanto custa terminar o turno agora.
export function forecast(c) {
  const { e, p } = c;
  const raw = { attack: e.atk, heavy: heavy(e), drain: Math.round(e.atk * .5) }[e.intent] || 0;
  return { raw, blocked: Math.min(raw, p.block), loss: Math.max(0, raw - p.block) };
}

const copy = c => ({ ...c, p: { ...c.p }, e: { ...c.e } });

export function act(state, id) {
  if (whyNot(state, id)) return { c: state, log: [] };
  const c = copy(state), log = [];
  c.p.energy -= ACTIONS[id].cost;
  if (id === "shot" || id === "special") {
    const n = damageOf(c, id);
    c.e.hp = Math.max(0, c.e.hp - n);
    log.push({ who: "p", text: id === "shot" ? `Disparas: ${n} de dano.` : `Usas a arma especial: ${n} de dano, sem contar com a blindagem.` });
    if (id === "special" && c.e.hp && interrupts(c)) { c.e.intent = "stunned"; log.push({ who: "p", text: `${c.e.name} perde a ação que preparava.` }); }
    if (!c.e.hp) { c.over = "win"; log.push({ who: "s", text: `${c.e.name} cai desligado.` }); }
  }
  if (id === "guard") { c.p.block += c.p.def; log.push({ who: "p", text: `Proteges-te: absorves ${c.p.block} neste turno.` }); }
  if (id === "scan") { c.exposed = 2; log.push({ who: "p", text: "Encontras uma falha: +50% de dano neste turno e no próximo." }); }
  if (id === "stim") { const n = healOf(c); c.p.hp += n; c.p.stims--; log.push({ who: "p", text: `Injetas um estimulante: +${n} de vida.` }); }
  return { c, log };
}

export function endTurn(state) {
  if (state.over) return { c: state, log: [] };
  const c = copy(state), { e, p } = c, log = [], f = forecast(c), did = e.intent;
  e.shield = 0;
  if (f.raw) {
    p.hp = Math.max(0, p.hp - f.loss);
    const verb = { attack: "ataca", heavy: "descarrega o golpe", drain: "drena-te a energia" }[did];
    log.push({ who: "e", text: `${e.name} ${verb}: perdes ${f.loss} de vida${f.blocked ? ` (${f.blocked} absorvidos)` : ""}.` });
  }
  if (did === "heavy") e.charged = false;
  if (did === "charge") { e.charged = true; log.push({ who: "e", text: `${e.name} acumulou carga. O próximo golpe é pesado.` }); }
  if (did === "shield") { e.shield = plating(e); log.push({ who: "e", text: `${e.name} reforça a blindagem: +${e.shield} no próximo turno.` }); }
  if (did === "repair") { const n = mend(e); e.hp += n; e.repairs--; log.push({ who: "e", text: `${e.name} repara-se: +${n} de vida.` }); }
  if (did === "stunned") log.push({ who: "e", text: `${e.name} está a reiniciar e não faz nada.` });
  if (!p.hp) { c.over = "loss"; log.push({ who: "s", text: "Perdes os sentidos." }); return { c, log }; }
  c.turn++;
  p.block = 0;
  p.energy = ENERGY - (did === "drain" ? 1 : 0);
  if (c.exposed) c.exposed--;
  e.intent = chooseIntent(c);
  return { c, log };
}

const score = c => c.over === "win" ? 10000 + c.p.hp * 10 + c.p.stims * c.p.max * 3 - c.turn : c.over === "loss" ? -10000 - c.e.hp
  : (c.p.hp / c.p.max) * 100 + c.p.stims * 30 - (c.e.hp / c.e.max) * 110 - (c.e.charged ? 12 : 0) + (c.exposed ? 6 : 0);
const key = c => [c.p.hp, c.p.block, c.p.energy, c.p.stims, c.e.hp, c.e.intent, c.exposed].join();

// Todas as jogadas distintas possíveis neste turno.
function lines(c) {
  const seen = new Set(), out = [];
  (function go(s, path) {
    if (seen.has(key(s))) return;
    seen.add(key(s));
    out.push({ c: s, path });
    for (const id in ACTIONS) if (!whyNot(s, id)) go(act(s, id).c, [...path, id]);
  })(c, []);
  return out;
}

// Conselheiro: simula os próximos turnos, reações incluídas, e devolve a melhor jogada deste turno.
export function advise(c, depth = 8, width = 24) {
  let beam = [{ c, first: null }], done = [];
  for (let d = 0; d < depth && beam.length; d++) {
    const next = [];
    for (const b of beam) for (const l of lines(b.c)) {
      const after = l.c.over ? l.c : endTurn(l.c).c;
      (after.over ? done : next).push({ c: after, first: b.first || { path: l.path, after } });
    }
    beam = next.sort((a, b) => score(b.c) - score(a.c)).slice(0, width);
  }
  const best = [...done, ...beam].sort((a, b) => score(b.c) - score(a.c))[0];
  return { ...best.first, wins: best.c.over === "win", turns: best.c.turn - c.turn + 1, hp: best.c.p.hp };
}

// Joga um combate inteiro da melhor forma que sabe. Serve para avaliar se uma zona está ao alcance.
export function simulate(player, foe) {
  let c = startCombat(player, foe);
  while (!c.over && c.turn < 40) {
    for (const id of advise(c, 5, 5).path) c = act(c, id).c;
    c = endTurn(c).c;
  }
  return { win: c.over === "win", hp: c.p.hp, turns: c.turn };
}
