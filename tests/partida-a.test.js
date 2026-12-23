import test from "node:test";
import assert from "node:assert/strict";
import { ZONES, SLOTS } from "../src/data.js";
import { route } from "../src/dungeon.js";
import { act, endTurn, advise } from "../src/combat.js";
import { candidates } from "../src/puzzle.js";
import * as G from "../src/game.js";

// Um jogador que segue o conselheiro tem de conseguir acabar o jogo.
function playthrough(seed) {
  const g = G.newGame(seed); let aim, runs = 0, losses = 0, fights = 0;
  while (!g.stats.clear_torre && runs < 60) {
    while (G.questState(g)?.ready) G.claim(g);
    while (g.points) G.spend(g, ["pontaria", "blindagem", "vigor"][(g.lvl - g.points) % 3]);
    for (const s in SLOTS) { const b = G.bestFor(g, s); if (b && G.power(b) > G.power(g.gear[s])) G.equip(g, b.id); }
    G.sell(g, G.surplus(g).map(i => i.id));
    if (!g.terminal.done) while (!g.terminal.done) G.tryCode(g, candidates(g.terminal)[0]);
    const worst = Object.keys(SLOTS).sort((a, b) => G.power(g.gear[a]) - G.power(g.gear[b]))[0];
    G.print(g, worst); G.calibrate(g, "arma"); G.heal(g); while (g.stims < 2 && g.cr >= 40) G.buyStim(g);
    for (const s in SLOTS) { const b = G.bestFor(g, s); if (b && G.power(b) > G.power(g.gear[s])) G.equip(g, b.id); }
    const zone = Object.keys(ZONES).filter(z => g.lvl >= ZONES[z].lvl + (z === "armazem" ? 0 : 1)).pop(); runs++;
    aim = undefined;
    G.enter(g, zone);
    for (let guard = 0; g.run && guard < 1500; guard++) {
      if (g.fight) {
        fights++;
        while (!g.fight.c.over) { for (const a of advise(g.fight.c).path) g.fight.c = act(g.fight.c, a).c; g.fight.c = endTurn(g.fight.c).c; }
        if (!G.settle(g).win) losses++;
        continue;
      }
      // Explora com o mapa todo à vista: primeiro caixas, depois guardião e saída.
      const d = g.run; for (let y = 0; y < d.n; y++) for (let x = 0; x < d.n; x++) d.seen[x + "," + y] = 1;
      const hunter = d.foes.find(f => f.id === aim) || d.foes.find(f => f.alert);
      aim = hunter?.id; // não larga quem o persegue
      const goals = hunter ? [[hunter.x, hunter.y]] : []; d.grid.forEach((r, y) => r.forEach((t, x) => t === "c" && goals.push([x, y])));
      const gd = d.foes.find(f => f.guard);
      if (gd) goals.push([gd.x, gd.y]); d.foes.forEach(f => goals.push([f.x, f.y]));
      d.grid.forEach((r, y) => r.forEach((t, x) => t === ">" && d.key && goals.push([x, y])));
      assert.ok(goals.length);
      let path = [];
      for (const [x, y] of goals) if ((path = route(d, x, y)).length) break;
      G.move(g, path[0]);
    }
    assert.equal(g.run, null, "nenhuma incursão fica sem saída");
  }
  return { runs, losses, fights, lvl: g.lvl, done: !!g.stats.clear_torre };
}
for (const seed of [11, 222, 3333]) test(`o jogo acaba-se a jogar bem (semente ${seed})`, t => {
  const r = playthrough(seed); t.diagnostic(JSON.stringify(r)); assert.ok(r.done);
});
