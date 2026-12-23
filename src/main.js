// Interface: desenha o estado e traduz cliques e teclas em jogadas. As regras vivem em game.js e combat.js.
import * as G from "./game.js";
import { PLACES, ZONES, SLOTS, RARITY, STATS, ATTRS, QUESTS } from "./data.js";
import { ACTIONS, ENERGY, act, endTurn, advise, forecast, damageOf, healOf, interrupts, armorOf, whyNot } from "./combat.js";
import { foeAt, route, visible } from "./dungeon.js";
import { candidates } from "./puzzle.js";
import { icon } from "./icons.js";
import { foeArt } from "./art.js";

const KEY = "cais-zero.v1", $ = s => document.querySelector(s), app = $("#app"), dialog = $("#dialog");
let g = load(), view = "mapa", tip = null, code = "", slot = "arma", walk = 0;

function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.v === 1) return s; } catch { /* sem registo guardado */ } return G.newGame(); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch { /* joga-se na mesma, só não fica guardado */ } }

const nf = n => n.toLocaleString("pt-PT");
const plural = (n, one, many) => `${nf(n)} ${n === 1 ? one : many}`;
const bar = (now, max, tone, label) => `<span class="bar ${tone}" role="img" aria-label="${label}: ${now} de ${max}"><i style="width:${Math.max(0, Math.min(100, now / max * 100))}%"></i></span>`;
const btn = (a, label, o = {}) => `<button class="btn ${o.kind || "secondary"}" data-act="${a}" ${o.arg !== undefined ? `data-arg="${o.arg}"` : ""} data-testid="${a}${o.arg !== undefined ? "-" + o.arg : ""}" ${o.off ? "disabled" : ""}>${o.icon ? icon(o.icon) : ""}<span>${label}</span></button>`;
const chip = (tone, text) => `<span class="chip ${tone}">${text}</span>`;
const section = (title, body, side = "") => `<section class="card"><header><h2>${title}</h2>${side}</header>${body}</section>`;
const heading = (title, text, scene, extra = "", back = false) => `<div class="page-heading"><div class="page-title">${back ? `<button class="back" data-act="go" data-arg="mapa" data-testid="back">${icon("ArrowLeft")}Cais Central</button>` : ""}
  <h1 data-testid="page-title">${title}</h1><p>${text}</p>${extra}</div><img class="scene" src="assets/cenas/${scene}.svg" alt=""></div>`;

const NAV = [["mapa", "Mapa", "MapPin"], ["inventario", "Inventário", "Package"], ["missoes", "Missões", "ListChecks"], ["perfil", "Perfil", "UserRound"], ["registo", "Registo", "History"]];
function navBadge(id) {
  if (id === "missoes" && G.questState(g)?.ready) return "1";
  if (id === "perfil" && g.points) return g.points;
  if (id === "inventario") return Object.keys(SLOTS).filter(s => G.power(G.bestFor(g, s)) > G.power(g.gear[s])).length || "";
  return "";
}
const navBase = () => NAV.some(n => n[0] === view) ? view : "mapa";
const nav = () => NAV.map(([id, name, ic]) => { const b = navBadge(id); return `<button class="nav-link ${navBase() === id ? "active" : ""} nav-${id}" ${navBase() === id ? 'aria-current="page"' : ""} data-act="go" data-arg="${id}" data-testid="nav-${id}">${icon(ic)}<span>${name}</span>${b ? `<b>${b}</b>` : ""}</button>`; }).join("");
const logLines = n => g.log.slice(-n).reverse().map((l, i) => `<li class="${l.who}${i ? "" : " new"}">${l.text}</li>`).join("");

// ——— Vistas ———
function nextStep() {
  const q = G.questState(g);
  if (!q) return `<div class="next"><div><small>História concluída</small><strong>O porto voltou a ser de quem lá trabalha.</strong><span>Podes continuar a explorar as zonas.</span></div></div>`;
  return `<div class="next"><div><small>Próximo passo · ${q.name}</small><strong>${q.text}</strong>${q.goal > 1 ? `<span>${q.now} de ${q.goal}</span>` : ""}</div>${q.ready
    ? btn("claim", `Receber ${q.cr} créditos`, { kind: "signal", icon: "Check" }) : q.go !== "mapa" && !(g.run && PLACES[q.go]) ? btn("go", "Ir para lá", { arg: q.go, kind: "ghost", icon: "ArrowRight" }) : ""}</div>`;
}
function hub() {
  const t = G.totals(g), low = g.hp < t.hp * .5, earned = G.botEarned(g).cr;
  const note = { clinica: g.hp < t.hp ? `${g.hp} de ${t.hp} de vida` : "", terminal: g.terminal.done ? "Novo código após a próxima incursão" : "Código por decifrar", bot: g.bot ? `${nf(earned)} créditos à espera` : "Parado", impressora: `${g.sucata} sucata · ${plural(g.chips, "chip", "chips")}`, armeiro: plural(g.shop.length, "peça à venda", "peças à venda") };
  const best = Object.keys(ZONES).filter(z => g.lvl >= ZONES[z].lvl).pop();
  return heading("Cais Central", "O último ponto do porto que o Contramestre não controla. Prepara-te aqui, avança dali.", "painel", nextStep())
    + section("Locais", `<div class="places">${Object.entries(PLACES).map(([id, p]) => `<button class="place" data-act="go" data-arg="${id}" data-testid="place-${id}">${icon(p.icon)}<span><strong>${p.name}</strong><small>${note[id] || p.hint}</small></span></button>`).join("")}</div>`)
    + section("Zonas do porto", `<ul class="rows">${Object.entries(ZONES).map(([id, z]) => {
      const locked = g.lvl < z.lvl;
      return `<li class="${locked ? "locked" : ""}"><span class="lvl"><small>Nível</small>${z.lvl}</span><div class="grow"><strong>${z.name}</strong><p>${z.text}</p>${g.stats["clear_" + id] ? chip("green", `Concluída ${plural(g.stats["clear_" + id], "vez", "vezes")}`) : ""}</div>
        ${locked ? `<span class="muted">${icon("Lock")}Requer nível ${z.lvl}</span>` : btn("enter", "Entrar", { arg: id, kind: id === best && !low ? "primary" : "secondary", icon: "ArrowRight" })}</li>`; }).join("")}</ul>`,
    low ? chip("red", "Vida baixa: passa primeiro pela Clínica") : "");
}

const statLine = it => Object.entries(it.stats).map(([k, v]) => `${STATS[k]} <b>${v}</b>`).join(" · ");
function diffLine(it) {
  const cur = g.gear[it.slot], keys = [...new Set([...Object.keys(it.stats), ...Object.keys(cur?.stats || {})])];
  return keys.map(k => [k, (it.stats[k] || 0) - (cur?.stats[k] || 0)]).filter(([, d]) => d).map(([k, d]) => `<span class="${d > 0 ? "up" : "down"}">${d > 0 ? "+" : "−"}${Math.abs(d)} ${STATS[k].toLowerCase()}</span>`).join("") || `<span>Igual ao que usas</span>`;
}
const itemRow = (it, tail, diff = true) => `<li class="item ${RARITY[it.rar].tone}">${icon(SLOTS[it.slot].icon)}<div class="grow"><strong>${it.name}${it.plus ? ` +${it.plus}` : ""}</strong><p>${statLine(it)}</p>${diff ? `<p class="diff">${diffLine(it)}</p>` : ""}</div>${chip(RARITY[it.rar].tone, RARITY[it.rar].name)}<div class="tail">${tail}</div></li>`;

function inventory() {
  const extra = G.surplus(g), gain = extra.reduce((n, i) => n + G.sellPrice(i), 0);
  const bag = [...g.bag].sort((a, b) => (G.power(b) - G.power(g.gear[b.slot])) - (G.power(a) - G.power(g.gear[a.slot])));
  return heading("Inventário", `${plural(g.stims, "estimulante", "estimulantes")}, ${g.sucata} de sucata e ${plural(g.chips, "chip", "chips")}.`, "stock")
    + section("Equipado", `<ul class="slots">${Object.entries(SLOTS).map(([s, d]) => { const it = g.gear[s]; return `<li class="slot ${it ? RARITY[it.rar].tone : "empty"}"><small>${d.name}</small>${icon(d.icon)}<strong>${it ? it.name + (it.plus ? ` +${it.plus}` : "") : "Vazio"}</strong><p>${it ? statLine(it) : "Encontra, compra ou fabrica uma peça."}</p></li>`; }).join("")}</ul>`)
    + section("Mochila", bag.length ? `${g.fight ? `<p class="warn">Não podes trocar de equipamento a meio de um combate.</p>` : ""}<ul class="rows">${bag.map(it => itemRow(it, btn("equip", "Equipar", { arg: it.id, off: !!g.fight, kind: G.power(it) > G.power(g.gear[it.slot]) ? "primary" : "secondary" }) + btn("sell", `Vender por ${G.sellPrice(it)}`, { arg: it.id, kind: "text-btn" }))).join("")}</ul>`
      : `<p class="empty">A mochila está vazia. As caixas e os guardiões das zonas deixam peças.</p>`, extra.length > 1 ? btn("sell-extra", `Vender ${extra.length} que não melhoram nada · ${nf(gain)}`) : "");
}

function place(id) {
  const p = PLACES[id], head = heading(p.name, `<q>${p.line}</q>`, p.scene, `<span class="npc">${p.npc}</span>`, true);
  if (id === "armeiro") return head + section("À venda", g.shop.length ? `<ul class="rows">${g.shop.map(it => itemRow(it, btn("buy", `Comprar por ${nf(G.price(it))}`, { arg: it.id, off: g.cr < G.price(it), kind: G.power(it) > G.power(g.gear[it.slot]) ? "primary" : "secondary" }))).join("")}</ul>` : `<p class="empty">Esgotado. O Armeiro repõe depois de cada incursão.</p>`, `<span class="muted">Muda a cada incursão</span>`);
  if (id === "clinica") {
    const o = G.healOffer(g), t = G.totals(g);
    return head + section("Tratamento", `<div class="big-number"><strong>${g.hp}<small> / ${t.hp}</small></strong><span>de vida</span></div>${bar(g.hp, t.hp, "red", "Vida")}<div class="actions">${o ? btn("heal", o.cost ? `Curar tudo por ${o.cost} créditos` : "Curar até metade, sem custo", { kind: "primary", icon: "Heart" }) : `<span class="muted">Estás em forma. Não há nada para tratar.</span>`}</div>`)
      + section("Estimulantes", `<p>Repõem 40% da vida a meio de um combate e gastam 1 de energia. Tens <b>${g.stims}</b>.</p><div class="actions">${btn("stim-buy", `Comprar por ${G.STIM_PRICE} créditos`, { off: g.cr < G.STIM_PRICE, icon: "Syringe" })}</div>`);
  }
  if (id === "impressora") {
    const c = G.printCost(g), can = g.sucata >= c.sucata && g.cr >= c.cr;
    return head + section("Fabricar", `<p>Escolhe o tipo de peça. Sai sempre rara ou épica, do teu nível.</p><div class="pick" role="group" aria-label="Tipo de peça">${Object.entries(SLOTS).map(([s, d]) => `<button data-act="slot" data-arg="${s}" aria-pressed="${slot === s}" data-testid="slot-${s}">${icon(d.icon)}${d.name}</button>`).join("")}</div>
      <div class="actions"><span class="${can ? "muted" : "warn"}">Custa ${c.sucata} de sucata e ${c.cr} créditos. Tens ${g.sucata} e ${nf(g.cr)}.</span>${btn("print", "Fabricar", { kind: "primary", off: !can, icon: "Printer" })}</div>`)
      + section("Calibrar", `<ul class="rows">${Object.entries(SLOTS).filter(([s]) => g.gear[s]).map(([s]) => { const it = g.gear[s], k = G.calibrateCost(it), max = it.plus >= G.MAX_PLUS, up = G.calibrated(it);
        return `<li class="item ${RARITY[it.rar].tone}">${icon(SLOTS[s].icon)}<div class="grow"><strong>${it.name} +${it.plus}</strong><p>${max ? "Calibração máxima" : Object.entries(it.stats).map(([a, v]) => `${STATS[a]} ${v} → <b>${up[a]}</b>`).join(" · ")}</p></div><div class="tail">${max ? "" : btn("calibrate", `${plural(k.chips, "chip", "chips")} e ${k.cr} créditos`, { arg: s, off: g.chips < k.chips || g.cr < k.cr })}</div></li>`; }).join("")}</ul>`, `<span class="muted">Nunca falha</span>`);
  }
  if (id === "terminal") return head + terminal();
  const e = G.botEarned(g);
  return head + section("Turno do BOT-12", g.bot ? `<div class="big-number"><strong>${nf(e.cr)}</strong><span>créditos prontos</span></div>${bar(e.min, G.BOT_CAP, "yellow", "Minutos de trabalho")}<p class="muted">${e.min >= G.BOT_CAP ? "Porão cheio. Recolhe para o bot voltar ao trabalho." : `${plural(e.min, "minuto", "minutos")} de ${G.BOT_CAP}. Rende ${nf(G.botRate(g))} créditos por minuto, mesmo com o jogo fechado.`}</p><div class="actions">${btn("bot-collect", "Recolher", { kind: "primary", off: !e.cr, icon: "Banknote" })}</div>`
    : `<p>Rende ${nf(G.botRate(g))} créditos por minuto, até 4 horas seguidas, mesmo com o jogo fechado.</p><div class="actions">${btn("bot-start", "Pôr a trabalhar", { kind: "primary", icon: "Package" })}</div>`);
}
function terminal() {
  const p = g.terminal, r = G.terminalReward(g), left = candidates(p).length;
  const row = (v, a, b, cls = "") => `<li class="${cls}"><span class="digits">${[0, 1, 2, 3].map(i => `<i>${v[i] || ""}</i>`).join("")}</span><span>${a === null ? "" : `<b>${a}</b> no sítio · <b>${b}</b> fora do sítio`}</span></li>`;
  return section("Código de acesso", `<p>Quatro dígitos diferentes, de 1 a 6. Cada tentativa diz quantos acertaste no sítio certo e quantos existem mas noutro sítio.</p>
    <ol class="guesses">${p.guesses.map(x => row(x.guess, x.exact, x.near, x.exact === 4 ? "hit" : "")).join("")}${p.done ? "" : row(code, null, null, "typing")}</ol>
    ${p.done ? `<p class="${p.done === "win" ? "good" : "warn"}">${p.done === "win" ? `Código ${p.code} decifrado.` : `Bloqueado. O código era ${p.code}.`} O Terminal gera outro depois da próxima incursão.</p>`
      : `<div class="keys">${[1, 2, 3, 4, 5, 6].map(n => btn("digit", n, { arg: n, off: code.includes(n) || code.length > 3 })).join("")}${btn("erase", "Apagar", { off: !code })}${btn("guess", "Testar", { kind: "primary", off: code.length < 4 || p.guesses.some(x => x.guess === code) })}</div>${p.guesses.some(x => x.guess === code) ? `<p class="warn">Já testaste ${code}.</p>` : ""}`}`,
    p.done ? "" : `<span class="muted">${plural(p.tries - p.guesses.length, "tentativa", "tentativas")} · ${plural(left, "código possível", "códigos possíveis")}</span>`)
    + (p.done ? "" : section("Recompensa", `<p>${r.cr} créditos, ${plural(r.chips, "chip", "chips")} e ${r.xp} de experiência.</p>`));
}

function quests() {
  return heading("Missões", `${g.quest} de ${QUESTS.length} concluídas.`, "orcamentos", nextStep())
    + section("Devolver o porto", `<ol class="rows quests">${QUESTS.map((q, i) => { const s = G.questState(g, i), done = i < g.quest, now = i === g.quest;
      return `<li class="${done ? "done" : now ? "now" : "locked"}"><span class="mark">${done ? icon("Check") : i + 1}</span><div class="grow"><strong>${q.name}</strong><p>${q.text}</p>${now ? bar(s.now, q.goal, "yellow", "Progresso") : ""}</div><span class="muted">${q.cr} créditos · ${q.xp} exp.</span></li>`; }).join("")}</ol>`);
}
function profile() {
  const t = G.totals(g);
  return heading("Perfil", `Nível ${g.lvl}. Faltam ${G.xpNeeded(g.lvl) - g.xp} de experiência para o próximo.`, "equipa")
    + section("Atributos", `<ul class="rows">${Object.entries(ATTRS).map(([k, a]) => `<li><span class="lvl">${g.attrs[k]}</span><div class="grow"><strong>${a.name}</strong><p>${a.text}</p></div>${btn("spend", "Subir", { arg: k, off: !g.points || !!g.fight, kind: g.points ? "primary" : "secondary" })}</li>`).join("")}</ul>`, g.points ? chip("amber", plural(g.points, "ponto por atribuir", "pontos por atribuir")) : `<span class="muted">1 ponto por nível</span>`)
    + section("Totais em combate", `<dl class="figures">${Object.entries(STATS).map(([k, n]) => `<div><dt>${n}</dt><dd>${t[k]}</dd></div>`).join("")}<div><dt>Combates vencidos</dt><dd>${g.stats.kills || 0}</dd></div><div><dt>Códigos decifrados</dt><dd>${g.stats.hacks || 0}</dd></div></dl>`)
    + section("Recomeçar", `<p>Apaga este jogo e começa outro do nível 1.</p><div class="actions">${btn("wipe", "Começar de novo", { icon: "RotateCcw" })}</div>`);
}
const journal = () => heading("Registo", "Tudo o que aconteceu, do mais recente para o mais antigo.", "clientes") + `<section class="card"><ol class="log">${logLines(120)}</ol></section>`;

function dungeon() {
  const d = g.run, z = ZONES[d.zone], t = G.totals(g), here = G.canLeave(g);
  let cells = "";
  for (let y = 0; y < d.n; y++) for (let x = 0; x < d.n; x++) {
    const seen = d.seen[x + "," + y], near = visible(d, x, y), f = near && foeAt(d, x, y), c = d.grid[y][x];
    let ch = "", cls = "";
    if (seen) [ch, cls] = c === "#" ? ["#", "wall"] : c === "c" ? ["■", "crate"] : c === ">" ? [">", d.key ? "exit open" : "exit"] : c === "<" ? ["<", "entry"] : ["·", "floor"];
    if (f) [ch, cls] = [f.guard ? "G" : "E", f.guard ? "foe guard" : f.alert ? "foe alert" : "foe"];
    if (x === d.x && y === d.y) [ch, cls] = ["@", "me"];
    cells += `<i class="${cls}${seen && !near ? " dim" : ""}"${seen && c !== "#" ? ` data-cell="${x},${y}"` : ""}>${ch}</i>`;
  }
  const crates = d.grid.flat().filter(c => c === "c").length, l = d.loot;
  return `<div class="page-heading run"><div class="page-title"><h1 data-testid="page-title">${z.name}</h1><p>${d.key ? "Tens o cartão. Chega à saída <b>&gt;</b> para concluir a zona." : "Vence o guardião <b>G</b> para ficares com o cartão da saída."}</p></div></div>
    <div class="run-grid"><section class="board"><div class="map" style="--n:${d.n}" role="application" tabindex="0" aria-label="Mapa de ${z.name}. Usa as setas para andar." data-testid="map">${cells}</div>
      <p class="legend"><span><i class="me">@</i> Tu</span><span><i class="foe">E</i> Inimigo</span><span><i class="foe guard">G</i> Guardião</span><span><i class="crate">■</i> Caixa</span><span><i class="exit open">&gt;</i> Saída</span></p></section>
    <div class="run-side">${section("Vida", `<div class="big-number"><strong>${g.hp}<small> / ${t.hp}</small></strong><span>${plural(g.stims, "estimulante", "estimulantes")}</span></div>${bar(g.hp, t.hp, "red", "Vida")}`)}
      <div class="dpad" role="group" aria-label="Andar">${[["up", "ChevronUp", "Cima"], ["left", "ChevronLeft", "Esquerda"], ["down", "ChevronDown", "Baixo"], ["right", "ChevronRight", "Direita"]].map(([a, ic, n]) => `<button class="${a}" data-act="move" data-arg="${a}" aria-label="${n}" data-testid="move-${a}">${icon(ic)}</button>`).join("")}</div>
      ${section("Saque por guardar", `<p>${l.cr} créditos · ${l.sucata} sucata · ${plural(l.chips, "chip", "chips")}</p>${l.items.length ? `<ul class="mini">${l.items.map(i => `<li>${icon(SLOTS[i.slot].icon)}${i.name}${chip(RARITY[i.rar].tone, RARITY[i.rar].name)}</li>`).join("")}</ul>` : ""}<p class="muted">${crates ? `${plural(crates, "caixa", "caixas")} por abrir. ` : ""}Se caíres em combate, isto perde-se.</p>
      <div class="actions">${btn("leave", here ? "Sair e guardar" : "Volta à entrada < para sair", { off: !here, icon: "LogOut" })}</div>`)}</div></div>`;
}

const INTENT = {
  attack: ["Atacar", "red"], heavy: ["Golpe pesado", "red"], drain: ["Drenar energia", "red"],
  charge: ["A carregar", "amber"], shield: ["Reforçar blindagem", "neutral"], repair: ["Reparar-se", "amber"], stunned: ["A reiniciar", "green"],
};
const intentText = (c, f) => ({ attack: `Vai tirar-te ${f.raw} de vida.`, heavy: `Vai tirar-te ${f.raw} de vida.`, drain: `Vai tirar-te ${f.raw} de vida e 1 de energia no próximo turno.`, charge: "Não ataca agora, mas o golpe seguinte é pesado. O Especial interrompe.", shield: "Não ataca. Fica com mais blindagem no próximo turno.", repair: "Vai recuperar vida. O Especial interrompe.", stunned: "Não faz nada neste turno." })[c.e.intent];
function effect(c, id) {
  const n = damageOf(c, id);
  return { shot: `${n} de dano`, special: `${n} de dano, ignora a blindagem${interrupts(c) ? " e interrompe" : ""}`, guard: `Absorve ${c.p.def}`, scan: c.exposed ? "Falha já exposta" : "+50% de dano, 2 turnos", stim: `+${healOf(c)} de vida · tens ${c.p.stims}` }[id];
}
const ACT_ICON = { shot: "Crosshair", special: "Zap", guard: "Shield", scan: "Eye", stim: "Syringe" };
function fight() {
  const { c } = g.fight, f = forecast(c), [label, tone] = INTENT[c.e.intent], kills = f.raw && f.loss >= c.p.hp;
  return `<div class="page-heading arena"><div class="page-title"><p class="foe-lvl">Nível ${c.e.lvl} · Turno ${c.turn + 1}</p><h1 data-testid="page-title">${c.e.name}</h1>
      <div class="vital"><b data-testid="foe-hp">${c.e.hp}<small> / ${c.e.max}</small></b>${bar(c.e.hp, c.e.max, "red", "Vida do adversário")}</div>
      <p>${armorOf(c.e) ? `Blindagem ${armorOf(c.e)}: desconta em cada disparo.` : "Sem blindagem."}${c.exposed ? " <b>Falha exposta.</b>" : ""}</p>
      <div class="intent ${tone}"><small>A seguir</small><strong data-testid="intent">${label}</strong><span>${intentText(c, f)}</span></div></div>${foeArt(c.e.kind)}</div>
    <section class="card fight"><div class="me-line"><div class="vital"><small>A tua vida</small><b data-testid="my-hp">${c.p.hp}<small> / ${c.p.max}</small></b>${bar(c.p.hp, c.p.max, "red", "A tua vida")}</div>
      <div class="energy" role="img" aria-label="Energia: ${c.p.energy} de ${ENERGY}"><small>Energia</small><span>${Array.from({ length: ENERGY }, (_, i) => `<i class="${i < c.p.energy ? "on" : ""}"></i>`).join("")}</span></div>
      <div class="block"><small>Proteção</small><b>${c.p.block}</b></div></div>
      <div class="acts">${Object.entries(ACTIONS).map(([id, a], i) => { const no = whyNot(c, id); return `<button class="act ${tip?.path[0] === id ? "tip" : ""}" data-act="do" data-arg="${id}" ${no ? "disabled" : ""} data-testid="do-${id}">${icon(ACT_ICON[id])}<span><strong>${a.name}</strong><small>${no && no !== "Já está exposto" ? no : effect(c, id)}</small></span><span class="cost" aria-label="Custa ${a.cost} de energia">${"<i></i>".repeat(a.cost)}</span><kbd>${i + 1}</kbd></button>`; }).join("")}</div>
      <div class="end"><p class="${kills ? "danger" : f.loss ? "warn" : "good"}" data-testid="forecast">${kills ? "Se terminares agora, cais." : f.loss ? `Se terminares agora, perdes <b>${f.loss}</b> de vida.` : "Se terminares agora, não perdes vida."}</p>
      ${btn("tip", "Sugerir jogada", { icon: "Lightbulb" })}${btn("end", "Terminar turno", { kind: "primary", icon: "ArrowRight" })}</div>
      ${tip ? `<div class="advice" data-testid="advice">${icon("Lightbulb")}<p><strong>${[...tip.path.map(i => ACTIONS[i].name), ...(tip.after.over === "win" ? [] : ["Terminar turno"])].join(" → ")}</strong><span>${tip.wins ? `Vences em ${plural(tip.turns, "turno", "turnos")} e ficas com ${tip.hp} de vida.` : "É a jogada que te deixa em melhor posição."}</span></p></div>` : ""}</section>`;
}

// ——— Desenho ———
function render() {
  const keep = document.activeElement?.dataset?.testid, busy = g.run || g.fight, t = G.totals(g), need = G.xpNeeded(g.lvl);
  const hp = g.fight ? g.fight.c.p.hp : g.hp;
  const body = view === "registo" ? journal() : g.fight && navBase() === "mapa" ? fight() : g.run && navBase() === "mapa" ? dungeon()
    : view === "mapa" ? hub() : view === "inventario" ? inventory() : view === "missoes" ? quests() : view === "perfil" ? profile() : place(view);
  app.innerHTML = `<aside class="sidebar"><div class="brand"><span class="logo">0</span><strong>Cais Zero</strong></div><nav aria-label="Principal">${nav()}</nav></aside>
    <div class="workspace"><header class="topbar"><span class="level" aria-label="Nível ${g.lvl}">${g.lvl}</span>
      <div class="meters"><span><small>Vida</small>${bar(hp, t.hp, "red", "Vida")}<b>${hp}/${t.hp}</b></span><span><small>Exp.</small>${bar(g.xp, need, "yellow", "Experiência")}<b>${g.xp}/${need}</b></span></div>
      <span class="credits">${icon("Banknote")}<b data-testid="credits">${nf(g.cr)}</b><small>créditos</small></span>
      <button class="help" data-act="help" aria-label="Como se joga" data-testid="help">${icon("CircleHelp")}</button></header>
      <div class="columns"><main id="main">${body}</main>${view === "registo" ? "" : `<aside class="feed" aria-label="Registo"><h2>Registo</h2><ol class="log" aria-live="polite">${logLines(busy ? 40 : 25)}</ol></aside>`}</div></div>
    <nav class="mobile" aria-label="Principal">${nav()}</nav>`;
  if (keep) document.querySelector(`[data-testid="${CSS.escape(keep)}"]:not(:disabled)`)?.focus({ preventScroll: true });
}
function toast(text) { const el = $("#toast"); el.textContent = text; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 3200); }
function open(title, body, actions = btn("close", "Continuar", { kind: "primary" })) { dialog.innerHTML = `<h2 id="dialog-title">${title}</h2>${body}<div class="actions">${actions}</div>`; if (!dialog.open) dialog.showModal(); }
const help = () => open("Como se joga", `<ul class="how"><li>${icon("MapPin")}<p><b>Explora.</b> Entra numa zona e anda com as setas, WASD ou tocando no mapa. Quem te vê persegue-te.</p></li>
  <li>${icon("Eye")}<p><b>Lê o adversário.</b> Ele anuncia sempre a ação seguinte e os números são exatos. Não há sorte em combate.</p></li>
  <li>${icon("Zap")}<p><b>Gasta bem a energia.</b> Tens 3 por turno. Protege-te dos golpes, interrompe as cargas com o Especial, analisa antes de disparar.</p></li>
  <li>${icon("Package")}<p><b>Volta com o saque.</b> Só fica teu quando sais. Se caíres, perde-se.</p></li></ul>`);
function report() {
  const l = g.last; if (!l) return;
  g.last = null; view = "mapa";
  const z = ZONES[l.zone].name;
  if (l.won === false) return open("Caíste em combate", `<p>O Dr. Maré trouxe-te de volta com metade da vida. O saque de ${z} perdeu-se.</p><p class="muted">Sugestão: melhora a peça mais fraca ou usa «Sugerir jogada» nos combates difíceis.</p>`);
  const end = l.won && l.zone === "torre" && g.stats.clear_torre === 1;
  open(end ? "O porto é vosso outra vez" : l.won ? `${z}: concluída` : "Saque guardado", `${end ? "<p>O Contramestre está desligado e os guindastes voltam a mexer-se com gente dentro.</p>" : ""}<p>Trouxeste ${l.loot.cr} créditos, ${l.loot.sucata} de sucata, ${plural(l.loot.chips, "chip", "chips")} e ${plural(l.loot.items.length, "peça", "peças")}.</p>`);
}
function update() { save(); render(); report(); }

// ——— Jogadas ———
function afterFight() {
  if (!g.fight?.c.over) return;
  const r = G.settle(g); tip = null;
  if (r.win) toast(`Venceste: +${r.xp} de experiência e ${r.cr} créditos${r.items.length ? `, ${r.items[0].name}` : ""}.`);
}
function play(fn) { const r = fn(g.fight.c); g.fight.c = r.c; r.log.forEach(l => G.say(g, l.who, l.text)); }
function move(dir) { tip = null; const ev = G.move(g, dir); if (g.fight) scrollTo(0, 0); if (ev === "locked") toast("A saída está trancada. Falta o cartão do guardião."); update(); return ev; }
function walkTo(x, y) {
  const path = route(g.run, x, y), id = ++walk, alerts = () => g.run?.foes.filter(f => f.alert).length;
  let before = alerts();
  (function next() {
    if (id !== walk || !g.run || g.fight || !path.length) return;
    const ev = move(path.shift());
    if (ev !== "move" && !(ev === "leave" && path.length) && !(ev === "locked" && path.length)) return;
    if (alerts() > before) return toast("Um inimigo viu-te.");
    before = alerts();
    setTimeout(next, 85);
  })();
}
const DO = {
  go: a => { view = a; code = ""; walk++; scrollTo(0, 0); },
  enter: a => { G.enter(g, a); scrollTo(0, 0); }, leave: () => { if (G.canLeave(g)) G.finish(g); }, move,
  do: a => { play(c => act(c, a)); tip = null; afterFight(); }, end: () => { play(endTurn); tip = null; afterFight(); }, tip: () => { tip = advise(g.fight.c); },
  equip: a => G.equip(g, +a), sell: a => G.sell(g, [+a]), "sell-extra": () => G.sell(g, G.surplus(g).map(i => i.id)), buy: a => G.buy(g, +a),
  heal: () => G.heal(g), "stim-buy": () => G.buyStim(g), slot: a => { slot = a; }, print: () => { G.print(g, slot); toast(g.log.at(-1).text); }, calibrate: a => G.calibrate(g, a),
  digit: a => { if (code.length < 4 && !code.includes(a)) code += a; }, erase: () => { code = code.slice(0, -1); }, guess: () => { if (code.length === 4) { const n = g.terminal.guesses.length; G.tryCode(g, code); if (g.terminal.guesses.length > n) code = ""; } },
  "bot-start": () => G.botStart(g), "bot-collect": () => G.botCollect(g), claim: () => { G.claim(g); toast("Missão concluída. Recompensa recebida."); }, spend: a => G.spend(g, a),
  help, close: () => dialog.close(),
  wipe: () => open("Começar de novo?", "<p>O nível, o equipamento e as missões deste jogo perdem-se.</p>", btn("close", "Manter este jogo") + btn("wipe-yes", "Apagar e recomeçar", { kind: "primary" })),
  "wipe-yes": () => { dialog.close(); g = G.newGame(); view = "mapa"; tip = null; },
};
document.addEventListener("click", e => {
  const cell = e.target.closest("[data-cell]");
  if (cell && g.run && !g.fight) return walkTo(...cell.dataset.cell.split(",").map(Number));
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  walk++;
  if (b.dataset.act === "move") return void move(b.dataset.arg);
  DO[b.dataset.act](b.dataset.arg);
  if (!["help", "close", "wipe"].includes(b.dataset.act)) update();
});
const ARROWS = { ArrowUp: "up", ArrowRight: "right", ArrowDown: "down", ArrowLeft: "left", w: "up", d: "right", s: "down", a: "left" };
document.addEventListener("keydown", e => {
  if (dialog.open || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (navBase() === "mapa" && g.fight) {
    const id = Object.keys(ACTIONS)[+k - 1];
    if (id && !whyNot(g.fight.c, id)) { DO.do(id); update(); } else if (k === "f") { DO.end(); update(); } else if (k === "q") { DO.tip(); render(); }
  } else if (navBase() === "mapa" && g.run && ARROWS[k]) { e.preventDefault(); walk++; move(ARROWS[k]); }
  else if (view === "terminal" && !g.run && !g.terminal.done) {
    if (/^[1-6]$/.test(k)) DO.digit(k); else if (k === "Backspace") DO.erase(); else if (k === "Enter" && code.length === 4 && document.activeElement.tagName !== "BUTTON") DO.guess(); else return;
    update();
  }
});
setInterval(() => { if (g.bot && !g.run && ["mapa", "bot"].includes(view) && !dialog.open) render(); }, 60000);
render();
report();
if (g.log.length === 1) help();
