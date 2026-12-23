import test from "node:test";
import assert from "node:assert/strict";
import { ZONES, FOES } from "../src/data.js";
import { generate, distances, route, step, watched, visible } from "../src/dungeon.js";
import { startCombat, makeFoe, act, endTurn, advise, forecast, damageOf, omen } from "../src/combat.js";
import { newPuzzle, guess, candidates, check } from "../src/puzzle.js";
import * as G from "../src/game.js";

const player = { hp: 50, max: 50, atk: 8, spc: 17, def: 5, stims: 1 };

test("as zonas têm sempre caminho para tudo", () => {
  for (const zone in ZONES) for (let s = 0; s < 150; s++) {
    const d = generate(zone, s * 977), dist = distances(d, d.x, d.y);
    d.foes.forEach(f => assert.ok(dist.has(f.x + "," + f.y)));
    d.grid.forEach((r, y) => r.forEach((t, x) => { if (t === "c" || t === ">") assert.ok(dist.has(x + "," + y), zone + s); }));
    assert.equal(d.grid.flat().filter(t => t === ">").length, 1);
    assert.equal(d.grid.flat().filter(t => t === "c").length, ZONES[zone].crates);
  }
});
test("a mesma semente dá a mesma zona", () => assert.deepEqual(generate("tuneis", 5), generate("tuneis", 5)));
test("a rota não atravessa zonas por descobrir nem adversários", () => {
  const d = generate("armazem", 3);
  assert.deepEqual(route(d, d.n - 2, 1), []);
  for (const k of Object.keys(d.seen)) {
    const [x, y] = k.split(",").map(Number), p = route(d, x, y);
    if (d.grid[y][x] === "#") assert.equal(p.length, 0);
  }
});
test("a saída fica trancada sem cartão", () => {
  const d = generate("armazem", 3);
  d.foes = []; d.grid[d.y - 1][d.x] = ">";
  assert.equal(step(d, "up").ev, "locked");
  assert.equal(step({ ...d, key: true }, "up").ev, "exit");
});

test("a previsão coincide com o que acontece", () => {
  let c = startCombat(player, makeFoe("contramestre", 3));
  for (let i = 0; i < 12 && !c.over; i++) {
    if (i % 2) c = act(c, "guard").c;
    const f = forecast(c), hp = c.p.hp;
    c = endTurn(c).c;
    assert.equal(c.p.hp, Math.max(0, hp - f.loss));
  }
});
test("o especial interrompe a carga e ignora a blindagem", () => {
  const c = startCombat(player, makeFoe("estivador", 1));
  assert.equal(c.e.intent, "charge");
  assert.equal(damageOf(c, "special"), 17);
  const after = act(c, "special").c;
  assert.equal(after.e.intent, "stunned");
  assert.equal(endTurn(after).c.e.charged, false);
});
test("ações sem energia não fazem nada", () => {
  const c = startCombat(player, makeFoe("drone", 1)); c.p.energy = 0;
  assert.equal(act(c, "shot").c, c);
});
test("agir nunca altera o estado anterior", () => {
  const c = startCombat(player, makeFoe("vigia", 2)), before = JSON.stringify(c);
  act(c, "shot"); endTurn(c); advise(c);
  assert.equal(JSON.stringify(c), before);
});

test("o Terminal nunca elimina o código certo", () => {
  for (let s = 0; s < 60; s++) {
    let p = newPuzzle(s, 6);
    while (!p.done) { assert.ok(candidates(p).includes(p.code)); p = guess(p, candidates(p)[0]); }
    assert.equal(p.done, "win", "resolúvel por dedução em 6 tentativas");
  }
  assert.deepEqual(check("1234", "1325"), { exact: 1, near: 2 });
});

test("sair guarda o saque, perder deixa-o para trás", () => {
  for (const won of [undefined, false]) {
    const g = G.newGame(1), cr = g.cr;
    G.enter(g, "armazem"); g.run.loot.cr = 50; G.finish(g, won);
    assert.equal(g.cr, won === false ? cr : cr + 50);
    assert.ok(g.hp > 0);
  }
});
test("trocar de equipamento não cura nem duplica", () => {
  const g = G.newGame(2); g.hp = 20;
  g.bag.push(G.makeItem(g, "implante", 1, 0)); const id = g.bag[0].id;
  G.equip(g, id); assert.equal(g.hp, 20); assert.equal(g.bag.length, 0);
  const it = G.makeItem(g, "arma", 1, 1); g.bag.push(it); G.equip(g, it.id);
  assert.equal(g.bag.length, 1); assert.equal(g.gear.arma.id, it.id);
});
test("não se gasta o que não se tem", () => {
  const g = G.newGame(3); g.cr = 0; g.sucata = 0; g.chips = 0;
  G.buy(g, g.shop[0].id); G.buyStim(g); G.print(g, "arma"); G.calibrate(g, "arma"); G.spend(g, "qi"); G.enter(g, "torre");
  assert.equal(g.bag.length, 0); assert.equal(g.cr, 0); assert.equal(g.attrs.qi, 0); assert.equal(g.run, null);
});
test("o bot rende com limite", () => {
  const g = G.newGame(4); G.botStart(g, 0);
  assert.equal(G.botEarned(g, 10 * 60000).cr, 12);
  assert.equal(G.botEarned(g, 1e12).min, G.BOT_CAP);
});
test("em incursão não há serviços e em combate não se troca de equipamento", () => {
  const g = G.newGame(6); g.cr = 999; g.sucata = 9; g.chips = 9; g.points = 1;
  g.bag.push(G.makeItem(g, "arma", 1, 2)); G.enter(g, "armazem"); g.hp = 10;
  const before = JSON.stringify(g);
  G.heal(g); G.print(g, "arma"); G.calibrate(g, "arma"); G.buyStim(g); G.buy(g, g.shop[0].id); G.tryCode(g, "1234");
  g.fight = {}; G.equip(g, g.bag[0].id); G.spend(g, "vigor"); g.fight = null;
  assert.equal(JSON.stringify(g), before);
});

test("a próxima jogada nunca é impossível", () => {
  for (let seed = 1; seed < 40; seed++) {
    const g = G.newGame(seed); g.lvl = 1 + seed % 6; g.hp = 1 + seed * 3 % G.totals(g).hp; g.cr = seed * 13 % 90; g.points = seed % 5 ? 0 : 1; g.sucata = seed % 7;
    if (seed % 3) g.terminal.done = "loss";
    if (seed % 4 === 0) g.bag.push(G.makeItem(g, "arma", 4, 2));
    const n = G.nextMove(g);
    if (n.act === "enter") { G.enter(g, n.arg); assert.ok(g.run); }
    if (n.act === "claim") assert.ok(G.questState(g).ready);
    if (n.act === "equip-best") { G.equipBest(g); assert.equal(G.upgrades(g).length, 0); }
    if (n.arg === "clinica") assert.ok(G.healOffer(g));
  }
});
test("a prontidão distingue zonas fáceis de impossíveis", () => {
  const g = G.newGame(8);
  assert.equal(G.readiness(g, "torre").level, "above");
  g.lvl = 12; g.attrs = { pontaria: 20, blindagem: 10, vigor: 10, qi: 0 }; g.hp = G.totals(g).hp;
  assert.equal(G.readiness(g, "armazem").level, "fit");
});
test("o que o adversário anuncia é o que acontece", () => {
  for (const kind of Object.keys(FOES)) for (let lvl = 1; lvl < 7; lvl++) {
    let c = startCombat({ hp: 9999, max: 9999, atk: 9, spc: 20, def: 0, stims: 0 }, makeFoe(kind, lvl));
    c.e.hp = Math.ceil(c.e.max / 3);
    for (let i = 0; i < 10; i++) {
      const o = omen(c), n = +o.n.replace("−", "-"), was = c, did = c.e.intent;
      c = endTurn(c).c;
      if (o.later) assert.equal(omen(c).n, o.n);
      else if (did === "shield") assert.equal(c.e.shield, n);
      else if (did === "repair") assert.equal(c.e.hp - was.e.hp, n);
      else assert.equal(c.p.hp - was.p.hp, n);
    }
  }
});
test("só te perseguem a partir das casas assinaladas", () => {
  for (let s = 1; s < 60; s++) {
    let d = generate("tuneis", s);
    for (let i = 0; i < 12; i++) {
      const r = step(d, ["up", "right", "up", "left"][(s + i) % 4]);
      if (r.ev === "fight") break;
      const near = watched({ ...r.d, foes: r.d.foes.map(f => ({ ...f })) });
      if (r.d.foes.some(f => f.alert && visible(r.d, f.x, f.y))) assert.ok(near.has(r.d.x + "," + r.d.y), `semente ${s}`);
      d = r.d;
    }
  }
});
