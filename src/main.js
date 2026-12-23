// Interface: desenha o estado e traduz cliques e teclas em jogadas. As regras vivem em game.js e combat.js.
import * as G from "./game.js";
import { PLACES, ZONES, SLOTS, RARITY, STATS, ATTRS, QUESTS } from "./data.js";
import { ACTIONS, ENERGY, act, endTurn, advise, forecast, omen, damageOf, healOf, interrupts, armorOf, whyNot } from "./combat.js";
import { DIRS, foeAt, route, visible, watched } from "./dungeon.js";
import { candidates } from "./puzzle.js";
import { icon } from "./icons.js";
import { start, light, flare } from "./cena.js";

const KEY = "cais-zero.v1", $ = s => document.querySelector(s), app = $("#app"), dialog = $("#dialog"), calm = matchMedia("(prefers-reduced-motion:reduce)");
let g = load(), view = "mapa", tip = null, code = "", slot = "arma", walk = 0, fresh = true, was = null, from = null, said = null;

function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.v === 1) return s; } catch { /* sem registo guardado */ } return G.newGame(); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch { /* joga-se na mesma, só não fica guardado */ } }

const nf = n => n.toLocaleString("pt-PT");
const plural = (n, one, many) => `${nf(n)} ${n === 1 ? one : many}`;
const part = (n, max) => Math.max(0, Math.min(1, n / max)), pct = (n, max) => part(n, max) * 100;
// Barra com duas zonas: o que fica e o que se vai perder.
const bar = (now, max, tone, label, risk = 0) => `<span class="bar ${tone}" role="img" aria-label="${label}: ${now} de ${max}"><i style="width:${pct(now - risk, max)}%"></i>${risk ? `<u style="width:${pct(Math.min(now, risk), max)}%"></u>` : ""}</span>`;
const btn = (a, label, o = {}) => `<button class="btn ${o.kind || "secondary"}" data-act="${a}" ${o.arg !== undefined ? `data-arg="${o.arg}"` : ""} data-testid="${a}${o.arg !== undefined ? "-" + o.arg : ""}" ${o.off ? "disabled" : ""}><span>${label}</span>${o.icon ? icon(o.icon) : ""}</button>`;
const figures = list => `<dl class="figures">${list.map(([n, v]) => `<div><dt>${n}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
const section = (title, body, side = "") => `<section class="part"><header><h2>${title}</h2>${side}</header>${body}</section>`;

// O campo é a peça de toda a interface: uma luz que também mede. A altura a que chega (ou a largura,
// com `side`) é a quantidade, e a marca ao lado da linha diz o que ela vale.
function field(tone, inner, o = {}) {
  const fill = o.fill ?? 1, start = o.from ?? (fresh && o.fill !== undefined ? 0 : fill), tag = o.tag || "section";
  return `<${tag} class="field ${tone} ${o.side ? "side" : ""} ${o.cls || ""}" ${o.attrs || ""}><i class="fill" style="--to:${fill.toFixed(4)};--from:${start.toFixed(4)}"></i>${o.mark ? `<p class="gauge ${fill < .34 ? "low" : ""}" style="--at:${fill.toFixed(4)}">${o.mark}</p>` : ""}${inner}</${tag}>`;
}
const mark = (n, text) => `<b>${n}</b><span>${text}</span>`;
// Ecrã em duas partes: à esquerda onde estás e o número que conta, à direita o que podes fazer.
const split = (tone, title, text, body, o = {}) => `<div class="split">${field(tone, `<div class="title">${o.back ? `<button class="back" data-act="go" data-arg="mapa" data-testid="back">${icon("ArrowLeft")}Cais Central</button>` : ""}<h1 data-testid="page-title">${title}</h1>${text}</div>`, { ...o, cls: "cover" })}<div class="sheet">${body}</div></div>`;

const NAV = [["mapa", "Mapa", "MapPin"], ["inventario", "Inventário", "Package"], ["missoes", "Missões", "ListChecks"], ["perfil", "Perfil", "UserRound"], ["registo", "Registo", "History"]];
function navBadge(id) {
  if (id === "missoes" && G.questState(g)?.ready) return "1";
  if (id === "perfil" && g.points) return g.points;
  if (id === "inventario") return G.upgrades(g).length || "";
  return "";
}
const navBase = () => NAV.some(n => n[0] === view) ? view : "mapa";
const inFight = () => g.fight && navBase() === "mapa", inRun = () => g.run && !g.fight && navBase() === "mapa";
const nav = where => NAV.map(([id, name, ic]) => { const b = navBadge(id), on = navBase() === id; return `<button class="nav-link ${on ? "active" : ""}" ${on ? 'aria-current="page"' : ""} data-act="go" data-arg="${id}" data-testid="nav-${id}${where}">${icon(ic)}<span>${name}</span>${b ? `<b>${b}</b>` : ""}</button>`; }).join("");
const logLines = n => g.log.slice(-n).reverse().map((l, i) => `<li class="${l.who}${i ? "" : " new"}">${l.text}</li>`).join("");

// ——— Cais Central ———
const VERDICT = { fit: "À tua medida", risky: "Arriscado", above: "Acima de ti" };
function hub() {
  const t = G.totals(g), n = G.nextMove(g), q = G.questState(g), earned = G.botEarned(g), pc = G.printCost(g), can = g.sucata >= pc.sucata && g.cr >= pc.cr;
  const ups = g.shop.filter(i => g.cr >= G.price(i) && G.power(i) > G.power(g.gear[i.slot])).length;
  const best = n.act === "enter" ? n.arg : [...Object.keys(ZONES)].reverse().find(z => g.lvl >= ZONES[z].lvl && G.readiness(g, z).level === "fit") || "armazem";
  const state = {
    armeiro: ups ? [ups, ups === 1 ? "peça melhor do que a tua" : "peças melhores do que as tuas", 1] : [g.shop.length, g.shop.length === 1 ? "peça à venda" : "peças à venda"],
    clinica: [`${g.hp}<i>/${t.hp}</i>`, g.hp < t.hp ? "de vida, por curar" : "de vida, estás em forma", g.hp < t.hp * .6],
    impressora: [`${g.sucata}<i>/${pc.sucata}</i>`, can ? "de sucata, já podes fabricar" : g.sucata >= pc.sucata ? `de sucata, faltam ${pc.cr - g.cr} créditos` : "de sucata para fabricar", can],
    terminal: g.terminal.done ? ["0", "códigos até à próxima incursão"] : [G.terminalReward(g).cr, "créditos por um código", 1],
    bot: g.bot ? [nf(earned.cr), earned.min >= G.BOT_CAP ? "créditos, porão cheio" : "créditos a render", earned.min >= G.BOT_CAP] : [nf(G.botRate(g)), "créditos por minuto, parado", 1],
  };
  return `<div class="hub"><section class="strip"><h1 data-testid="page-title">Cais Central</h1><div class="say"><strong>${n.title}</strong><p>${n.why}</p></div>${n.act === "enter" ? "" : btn(n.act, n.label, { arg: n.arg, kind: "signal", icon: "ArrowRight" })}
      ${q ? field("deck", `<p><strong>${q.name}</strong><span>${q.text}</span></p><b>${q.now}/${q.goal}</b>`, { side: true, fill: part(q.now, q.goal), cls: "mission", tag: "div" }) : ""}</section>
    <ul class="doors">${Object.entries(ZONES).map(([id, z]) => {
      const locked = g.lvl < z.lvl, r = G.readiness(g, id), done = g.stats["clear_" + id] || 0, here = id === best;
      return field(locked ? "hollow" : !r.win ? "crimson" : here ? "yellow" : "white", `<div class="title"><h2>${z.name}</h2><p>${z.text}</p></div>
        <div class="foot">${figures([["Inimigos", z.foes], ["Caixas", z.crates], ["Concluída", done + "×"]])}
        ${locked ? "" : `<p class="verdict"><strong>${VERDICT[r.level]}.</strong> ${r.win ? "A marca é a vida com que acabas, a jogar bem, contra o guardião." : "Mesmo a jogar bem, o guardião vence-te."}</p>${btn("enter", "Entrar", { arg: id, kind: here && n.act === "enter" ? "signal" : "secondary", icon: "ArrowRight" })}`}</div>`,
        { tag: "li", cls: `door ${here ? "best" : ""}`, fill: locked || !r.win ? 0 : part(r.hp, t.hp), mark: locked ? mark(z.lvl, "nível para abrir") : mark(r.win ? r.hp : 0, "de vida no fim") }); }).join("")}</ul>
    <nav class="spots" aria-label="Locais">${Object.entries(PLACES).map(([id, p]) => `<button class="spot ${state[id][2] ? "hot" : ""}" data-act="go" data-arg="${id}" data-testid="place-${id}"><strong>${p.name}</strong><b>${state[id][0]}</b><small>${state[id][1]}</small></button>`).join("")}</nav></div>`;
}

// ——— Equipamento ———
const TONE = ["white", "yellow", "crimson"];
const mainStat = it => SLOTS[it.slot].stat;
const extras = it => Object.entries(it.stats).filter(([k]) => k !== mainStat(it)).map(([k, v]) => `+${v} ${STATS[k].toLowerCase()}`).join(", ");
const fullName = it => it.name + (it.plus ? ` +${it.plus}` : "");
const about = it => [RARITY[it.rar].name, extras(it)].filter(Boolean).join(", ");
function delta(it) {
  const cur = g.gear[it.slot]?.stats || {};
  return [...new Set([...Object.keys(it.stats), ...Object.keys(cur)])].map(k => [k, (it.stats[k] || 0) - (cur[k] || 0)]).filter(([, d]) => d)
    .map(([k, d]) => `<span class="${d > 0 ? "up" : "down"}"><b>${d > 0 ? "+" : "−"}${Math.abs(d)}</b> ${STATS[k].toLowerCase()}</span>`).join("") || "<span>Igual ao que usas</span>";
}
const itemRow = (it, tail) => `<li class="item"><span class="stat ${TONE[it.rar]}"><b>${it.stats[mainStat(it)]}</b><small>${STATS[mainStat(it)]}</small></span><div class="grow"><strong>${fullName(it)}</strong><p>${about(it)}</p></div><p class="diff">${delta(it)}</p><div class="tail">${tail}</div></li>`;

function inventory() {
  const t = G.totals(g), extra = G.surplus(g), gain = extra.reduce((n, i) => n + G.sellPrice(i), 0), ups = G.upgrades(g), gainOf = i => G.power(i) - G.power(g.gear[i.slot]);
  const bag = [...g.bag].sort((a, b) => gainOf(b) - gainOf(a));
  return `<div class="inventory"><section class="strip"><h1 data-testid="page-title">Inventário</h1><div class="say"><strong>${g.fight ? "Em combate não trocas de equipamento" : ups.length ? (ups.length === 1 ? "Tens uma peça melhor na mochila" : `Tens ${ups.length} peças melhores na mochila`) : "Estás a usar o melhor que tens"}</strong><p>${plural(g.stims, "estimulante", "estimulantes")}, ${g.sucata} de sucata e ${plural(g.chips, "chip", "chips")}.</p></div>
      ${ups.length && !g.fight ? btn("equip-best", ups.length === 1 ? "Equipar a melhor" : `Equipar as ${ups.length}`, { kind: "signal", icon: "Check" }) : ""}<div class="totals">${figures(Object.entries(STATS).map(([k, n]) => [n, t[k]]))}</div></section>
    <ul class="gear">${Object.entries(SLOTS).map(([s, d]) => { const it = g.gear[s], up = ups.find(i => i.slot === s); return field(it ? TONE[it.rar] : "hollow", `<p class="slot">${d.name}</p><p class="stat"><b>${it ? it.stats[d.stat] : "0"}</b><span>de ${STATS[d.stat].toLowerCase()}</span></p><div><strong>${it ? fullName(it) : "Vazio"}</strong><p>${it ? about(it) : "Encontra, compra ou fabrica."}</p></div>${up ? `<p class="better">Tens melhor na mochila</p>` : ""}`, { tag: "li", cls: "tag" }); }).join("")}</ul>
    <div class="sheet">${section("Mochila", bag.length ? `<ul class="rows">${bag.map(it => itemRow(it, btn("equip", "Equipar", { arg: it.id, off: !!g.fight }) + btn("sell", `Vender por ${G.sellPrice(it)}`, { arg: it.id, kind: "text-btn" }))).join("")}</ul>`
      : `<p class="empty">Vazia. As caixas e os guardiões das zonas deixam peças.</p>`, extra.length > 1 ? btn("sell-extra", `Vender ${extra.length} que não melhoram nada por ${nf(gain)}`) : "")}</div></div>`;
}

// ——— Locais ———
function place(id) {
  const p = PLACES[id], quote = `<blockquote><q>${p.line}</q><cite>${p.npc}</cite></blockquote>`, t = G.totals(g), c = G.printCost(g), e = G.botEarned(g), left = candidates(g.terminal).length, finer = g.shop.filter(i => G.power(i) > G.power(g.gear[i.slot])).length;
  const [tone, o] = {
    armeiro: ["deck", g.shop.length ? { fill: part(finer, g.shop.length), mark: mark(finer, `de ${g.shop.length} melhoram o que usas`) } : {}],
    clinica: ["crimson", { fill: part(g.hp, t.hp), mark: mark(g.hp, `de ${t.hp} de vida`) }],
    impressora: ["yellow", { fill: part(g.sucata, c.sucata), mark: mark(g.sucata, `de sucata, cada peça gasta ${c.sucata}`) }],
    terminal: ["deck", g.terminal.done ? {} : { fill: part(left, 360), mark: `<b data-testid="possible">${left}</b><span>${left === 1 ? "código possível" : "códigos possíveis"}</span>` }],
    bot: ["yellow", { fill: g.bot ? part(e.min, G.BOT_CAP) : 0, mark: g.bot ? mark(nf(e.cr), "créditos prontos") : mark(nf(G.botRate(g)), "créditos por minuto") }],
  }[id];
  return split(tone, p.name, quote, { armeiro: shop, clinica: clinic, impressora: printer, terminal, bot }[id](), { ...o, back: true });
}
function shop() {
  const gain = i => G.power(i) - G.power(g.gear[i.slot]), best = g.shop.filter(i => g.cr >= G.price(i) && gain(i) > 0).sort((a, b) => gain(b) - gain(a))[0];
  return section("À venda", g.shop.length ? `<ul class="rows">${g.shop.map(it => itemRow(it, btn("buy", `Comprar por ${nf(G.price(it))}`, { arg: it.id, off: g.cr < G.price(it), kind: it === best ? "primary" : "secondary" }))).join("")}</ul>` : `<p class="empty">Esgotado. O Armeiro repõe depois de cada incursão.</p>`, `<p class="muted">Muda a cada incursão</p>`);
}
function clinic() {
  const o = G.healOffer(g), t = G.totals(g);
  return section("Tratamento", `<p>${!o ? g.hp >= t.hp ? "Estás em forma. Não há nada para tratar." : "Já estás acima de metade, e daqui para cima só a pagar." : o.cost ? "Ficas com a vida no máximo, já." : "Não chegas aos créditos, por isso curam-te até metade sem cobrar."}</p>${o ? `<div class="actions">${btn("heal", o.cost ? `Curar tudo por ${o.cost} créditos` : "Curar até metade, sem custo", { kind: "primary", icon: "Heart" })}</div>` : ""}`)
    + section("Estimulantes", `<div class="big"><b>${g.stims}</b><span>contigo</span></div><p>Cada um repõe 40% da vida a meio de um combate e gasta 1 de energia.</p><div class="actions">${btn("stim-buy", `Comprar por ${G.STIM_PRICE} créditos`, { off: g.cr < G.STIM_PRICE, icon: "Syringe" })}</div>`);
}
function printer() {
  const c = G.printCost(g), can = g.sucata >= c.sucata && g.cr >= c.cr, made = Object.keys(SLOTS).filter(s => g.gear[s]);
  return section("Fabricar", `<p>Sai sempre rara ou épica, do teu nível. Escolhes o tipo.</p><div class="pick" role="group" aria-label="Tipo de peça">${Object.entries(SLOTS).map(([s, d]) => `<button data-act="slot" data-arg="${s}" aria-pressed="${slot === s}" data-testid="slot-${s}"><strong>${d.name}</strong><small>${g.gear[s] ? `Usas ${STATS[d.stat].toLowerCase()} ${g.gear[s].stats[d.stat]}` : "Espaço vazio"}</small></button>`).join("")}</div>
      <div class="actions">${btn("print", `Fabricar por ${c.cr} créditos`, { kind: "primary", off: !can, icon: "Printer" })}${can ? "" : `<p class="warn">${g.sucata < c.sucata ? `Faltam ${c.sucata - g.sucata} de sucata.` : `Faltam ${c.cr - g.cr} créditos.`}</p>`}</div>`)
    + section("Calibrar", `<ul class="rows">${made.map(s => { const it = g.gear[s], k = G.calibrateCost(it), max = it.plus >= G.MAX_PLUS, up = G.calibrated(it), m = mainStat(it);
      return `<li class="item"><span class="stat ${TONE[it.rar]}"><b>${it.stats[m]}</b><small>${STATS[m]}</small></span><div class="grow"><strong>${fullName(it)}</strong><p>${max ? "Calibração máxima" : Object.entries(it.stats).map(([a, v]) => `${STATS[a]} ${v} → ${up[a]}`).join(", ")}</p></div><div class="tail">${max ? "" : btn("calibrate", `${plural(k.chips, "chip", "chips")} e ${k.cr} créditos`, { arg: s, off: g.chips < k.chips || g.cr < k.cr })}</div></li>`; }).join("")}</ul>`, `<p class="muted">Nunca falha. Tens ${plural(g.chips, "chip", "chips")}</p>`);
}
function terminal() {
  const p = g.terminal, r = G.terminalReward(g), left = candidates(p), sharp = g.attrs.qi > 0, again = p.guesses.some(x => x.guess === code);
  const row = (v, a, b, cls = "") => `<li class="${cls}"><span class="digits">${[0, 1, 2, 3].map(i => `<i>${v[i] || ""}</i>`).join("")}</span>${a === null ? "" : `<span class="hits"><b>${a}</b> no sítio</span><span class="hits"><b>${b}</b> fora do sítio</span>`}</li>`;
  return section(p.done === "win" ? "Código decifrado" : p.done ? `Bloqueado. Era ${p.code}` : "Que código é?", `${p.done ? `<p>O Terminal gera outro depois da próxima incursão.</p>` : `<p>Quatro dígitos diferentes, de 1 a 6. Vale ${r.cr} créditos, ${plural(r.chips, "chip", "chips")} e ${r.xp} de experiência.</p>`}
    <ol class="guesses">${p.guesses.map(x => row(x.guess, x.exact, x.near, x.exact === 4 ? "hit" : "")).join("")}${p.done ? "" : row(code, null, null, "typing")}</ol>
    ${p.done ? "" : `<div class="keys">${[1, 2, 3, 4, 5, 6].map(n => { const no = sharp && !left.some(c => c.includes(n)); return `<button class="${no ? "ruled" : ""}" data-act="digit" data-arg="${n}" data-testid="digit-${n}" ${code.includes(n) || code.length > 3 ? "disabled" : ""} ${no ? `aria-label="${n}, impossível"` : ""}>${n}</button>`; }).join("")}</div>
      <div class="actions">${btn("guess", "Testar código", { kind: "primary", off: code.length < 4 || again, icon: "ArrowRight" })}${btn("erase", "Apagar", { off: !code, kind: "text-btn" })}${again ? `<p class="warn">Já testaste ${code}.</p>` : ""}</div>`}`,
    p.done ? "" : `<p class="muted">${plural(p.tries - p.guesses.length, "tentativa", "tentativas")} por usar</p>`);
}
function bot() {
  const e = G.botEarned(g), full = e.min >= G.BOT_CAP;
  return section(!g.bot ? "O BOT-12 está parado" : full ? "O porão está cheio" : "O BOT-12 está a trabalhar", g.bot
    ? `<div class="big"><b>${e.min}</b><span>de ${G.BOT_CAP} minutos</span></div><p>${full ? "Recolhe para ele voltar ao trabalho." : `Rende ${nf(G.botRate(g))} créditos por minuto, mesmo com o jogo fechado.`}</p><div class="actions">${btn("bot-collect", `Recolher ${nf(e.cr)} créditos`, { kind: "primary", off: !e.cr, icon: "Banknote" })}</div>`
    : `<p>Trabalha até 4 horas seguidas, mesmo com o jogo fechado. Volta para recolher e ele recomeça.</p><div class="actions">${btn("bot-start", "Pôr a trabalhar", { kind: "primary", icon: "ArrowRight" })}</div>`);
}

// ——— Missões, perfil, registo ———
function quests() {
  const q = G.questState(g), n = QUESTS.length;
  return split("yellow", "Missões", `<p>${q ? "Sete passos para devolver o porto a quem lá trabalha." : "O porto voltou a ser de quem lá trabalha."}</p>`,
    `<ol class="rows quests">${QUESTS.map((m, i) => { const s = G.questState(g, i), done = i < g.quest, now = i === g.quest;
      return `<li class="${done ? "done" : now ? "now" : "later"}"><span class="step">${done ? icon("Check") : i + 1}</span><div class="grow"><strong>${m.name}</strong><p>${m.text}</p>${now ? `<span class="track">${bar(s.now, m.goal, "gold", "Progresso")}<b>${s.now}/${m.goal}</b></span>` : ""}</div>${now && s.ready ? btn("claim", `Receber ${m.cr} créditos`, { kind: "primary", icon: "Check" }) : now && m.go !== "mapa" && !(g.run && PLACES[m.go]) ? btn("go", "Ir para lá", { arg: m.go, icon: "ArrowRight" }) : `<p class="prize"><span><b>${m.cr}</b> créditos</span><span>${m.xp} de experiência</span></p>`}</li>`; }).join("")}</ol>`, { fill: part(g.quest, n), mark: mark(g.quest, `de ${n} concluídas`) });
}
function profile() {
  const t = G.totals(g), need = G.xpNeeded(g.lvl);
  return split("yellow", `Nível ${g.lvl}`, `<p>${plural(g.stats.kills || 0, "combate vencido", "combates vencidos")} e ${plural(g.stats.hacks || 0, "código decifrado", "códigos decifrados")}.</p>`,
    section(g.points ? (g.points === 1 ? "Tens 1 ponto por atribuir" : `Tens ${g.points} pontos por atribuir`) : "Atributos", `<ul class="rows attrs">${Object.entries(ATTRS).map(([k, a]) => `<li><b>${g.attrs[k]}</b><div class="grow"><strong>${a.name}</strong><p>${a.text}</p></div>${btn("spend", `Subir para ${g.attrs[k] + 1}`, { arg: k, off: !g.points || !!g.fight })}</li>`).join("")}</ul>`, g.points ? "" : `<p class="muted">Ganhas 1 ponto por nível</p>`)
    + section("Em combate", figures(Object.entries(STATS).map(([k, n]) => [n, t[k]])))
    + `<div class="option"><p><strong>Começar de novo</strong><span>Apaga este jogo e volta ao nível 1.</span></p>${btn("wipe", "Recomeçar", { icon: "RotateCcw" })}</div>`,
    { fill: part(g.xp, need), mark: mark(g.xp, `de ${need} de experiência`) });
}
const journal = () => split("deck", "Registo", "<p>O que te aconteceu, do mais recente para o mais antigo.</p>", `<ol class="log">${logLines(120)}</ol>`);

// ——— Zona ———
function dungeon() {
  const d = g.run, z = ZONES[d.zone], t = G.totals(g), l = d.loot, eyes = watched(d), crates = d.grid.flat().filter(c => c === "c").length;
  let cells = "";
  for (let y = 0; y < d.n; y++) for (let x = 0; x < d.n; x++) {
    const k = x + "," + y, seen = d.seen[k], near = visible(d, x, y), foe = near && foeAt(d, x, y), c = d.grid[y][x];
    let ch = "", cls = "", style = "";
    if (seen) [ch, cls] = c === "#" ? ["", "wall"] : c === "c" ? ["", "crate"] : c === ">" ? [">", d.key ? "exit open" : "exit"] : c === "<" ? ["<", "entry"] : ["", "floor"];
    if (seen && c !== "#" && eyes.has(k)) cls += " eyed";
    if (seen && near) cls += " lit";
    if (foe) [ch, cls] = [foe.guard ? "G" : "E", foe.guard ? "foe guard" : foe.alert ? "foe alert" : "foe"];
    if (x === d.x && y === d.y) { [ch, cls] = ["@", "me"]; if (was && Math.abs(was[0] - x) + Math.abs(was[1] - y) === 1) style = `--x:${was[0] - x};--y:${was[1] - y}`; }
    cells += `<i class="${cls}" style="${style}"${seen && c !== "#" ? ` data-cell="${k}"` : ""}>${ch}</i>`;
  }
  was = [d.x, d.y];
  return `<div class="run"><section class="board stage"><div class="map" style="--n:${d.n};--px:${((d.x + .5) / d.n * 100).toFixed(2)}%;--py:${((d.y + .5) / d.n * 100).toFixed(2)}%" role="application" tabindex="0" aria-label="Mapa de ${z.name}. Usa as setas para andar." data-testid="map">${cells}</div>
      <p class="legend"><span><i class="foe">E</i>Inimigo</span><span><i class="foe guard">G</i>Guardião</span><span><i class="crate"></i>Caixa</span><span><i class="exit open">&gt;</i>Saída</span><span><i class="eyed"></i>Casa vigiada</span></p></section>
    <div class="aside">${field("yellow", `<h1 data-testid="page-title">${z.name}</h1><p>${d.key ? "Tens o cartão. Falta chegar à saída." : "O guardião tem o cartão da saída."}</p>`, { tag: "header" })}
      ${field("crimson", `<p class="life"><b>${g.hp}</b><span>de ${t.hp} de vida</span></p><p>${plural(g.stims, "estimulante", "estimulantes")}</p>`, { side: true, fill: part(g.hp, t.hp), cls: "vital" })}
      <div class="dpad" role="group" aria-label="Andar">${[["up", "ChevronUp", "Cima"], ["left", "ChevronLeft", "Esquerda"], ["down", "ChevronDown", "Baixo"], ["right", "ChevronRight", "Direita"]].map(([a, ic, n]) => `<button class="${a}" data-act="move" data-arg="${a}" aria-label="${n}" data-testid="move-${a}">${icon(ic)}</button>`).join("")}</div>
      <section class="loot"><h2>Saque por guardar</h2>${figures([["Créditos", l.cr], ["Sucata", l.sucata], ["Chips", l.chips], ["Peças", l.items.length]])}${l.items.length ? `<p>${l.items.map(i => `${i.name} (${RARITY[i.rar].name.toLowerCase()})`).join(", ")}.</p>` : ""}
        ${G.canLeave(g) ? btn("leave", "Sair e guardar", { icon: "LogOut", kind: "primary" }) : `<p class="muted">Se caíres, perde-se. Para o guardares a meio, volta à entrada &lt;.${crates ? ` Há ${plural(crates, "caixa", "caixas")} por abrir.` : ""}</p>`}</section>
      <ol class="log">${logLines(8)}</ol></div></div>`;
}

// ——— Combate ———
// Vermelho: vai doer. Amarelo: dá para interromper. Grafite: não te atinge.
const INTENT = {
  attack: ["Atacar", "crimson", "Um golpe direto. A proteção desconta."], heavy: ["Golpe pesado", "crimson", "A carga toda de uma vez. A proteção desconta."],
  drain: ["Drenar energia", "crimson", "E ficas com menos 1 de energia no próximo turno."], charge: ["Carregar", "yellow", "Só te atinge no turno seguinte. O Especial interrompe."],
  shield: ["Reforçar blindagem", "deck", "Não ataca, mas os teus disparos vão render menos."], repair: ["Reparar-se", "yellow", "Recupera esta vida. O Especial interrompe."], stunned: ["Reiniciar", "deck", "Não faz nada neste turno."],
};
function face(c, id) {
  const n = damageOf(c, id);
  return { shot: [n, "de dano"], special: [n, interrupts(c) ? "de dano, interrompe" : "de dano, sem desconto"], guard: [c.p.def, "de proteção"], scan: ["+50%", c.exposed ? "já exposto" : "dano, 2 turnos"], stim: ["+" + healOf(c), `de vida, tens ${c.p.stims}`] }[id];
}
function fight() {
  const { c } = g.fight, f = forecast(c), o = omen(c), [label, tone, text] = INTENT[c.e.intent], kills = f.raw && f.loss >= c.p.hp, spent = !Object.keys(ACTIONS).some(id => !whyNot(c, id));
  const pop = (a, b) => a !== undefined && a !== b ? `<em class="pop">${b > a ? "+" : "−"}${Math.abs(b - a)}</em>` : "";
  return `<div class="arena ${from && c.p.hp < from.me ? "hit" : ""} ${fresh ? "fresh" : ""}">${field(tone, `<u class="ghost"></u><div class="foe-side"><p class="over">Nível ${c.e.lvl}, turno ${c.turn + 1}</p><h1 data-testid="page-title">${c.e.name}</h1><p class="life" data-testid="foe-hp"><b>${c.e.hp}</b><span>de ${c.e.max} de vida</span>${pop(from?.foe, c.e.hp)}</p>
        <p class="tags"><span>${armorOf(c.e) ? `Blindagem ${armorOf(c.e)}, desconta em cada disparo` : "Sem blindagem"}</span>${c.exposed ? "<span class=\"on\">Falha exposta, +50% de dano</span>" : ""}</p></div>
      <div class="omen ${from?.turned ? "in" : ""}"><p>A seguir</p><strong data-testid="intent">${label}</strong><b class="${o.later ? "later" : ""}">${o.n}</b><p>${text}</p></div>${tip ? `<div class="tape advice" data-testid="advice"><strong>${[...tip.path.map(i => ACTIONS[i].name), ...(tip.after.over === "win" ? [] : ["Terminar turno"])].join(" → ")}</strong><span>${tip.wins ? `Vences em ${plural(tip.turns, "turno", "turnos")} e ficas com ${tip.hp} de vida.` : "É a jogada que te deixa em melhor posição."}</span></div>` : `<p class="tape" aria-live="polite">${said ? said.join(" ") : g.log.at(-1).text}</p>`}`, { side: true, fill: part(c.e.hp, c.e.max), from: from?.foe !== undefined ? part(from.foe, c.e.max) : undefined, cls: "stage" })}
    <section class="you"><div class="self"><p class="life"><b data-testid="my-hp">${c.p.hp}</b><span>de ${c.p.max} de vida</span>${pop(from?.me, c.p.hp)}</p>${bar(c.p.hp, c.p.max, "red", "A tua vida", f.loss)}
        <div class="stock"><p><span class="energy" role="img" aria-label="${c.p.energy} de ${ENERGY} de energia">${Array.from({ length: ENERGY }, (_, i) => `<i class="${i < c.p.energy ? "on" : ""}"></i>`).join("")}</span>Energia</p><p><b>${c.p.block}</b>Proteção</p></div></div>
      <div class="acts">${Object.entries(ACTIONS).map(([id, a], i) => { const no = whyNot(c, id), [n, what] = face(c, id); return `<button class="act ${tip?.path[0] === id ? "tip" : ""} ${id === "special" && interrupts(c) && !no ? "cuts" : ""}" data-act="do" data-arg="${id}" data-dano="${damageOf(c, id)}" ${no ? "disabled" : ""} data-testid="do-${id}"><span class="top"><strong>${a.name}</strong><span class="cost" aria-label="Custa ${a.cost} de energia">${"<i></i>".repeat(a.cost)}</span></span><b>${n}</b><small>${no && no !== "Já está exposto" ? no : what}</small><kbd>${i + 1}</kbd></button>`; }).join("")}</div>
      <div class="close"><button class="hint" data-act="tip" data-testid="tip">${icon("Lightbulb")}<span>Sugerir jogada</span></button><button class="end ${kills ? "deadly" : f.loss ? "costs" : spent ? "ready" : ""}" data-act="end" data-testid="end"><strong>Terminar turno</strong><b>${f.loss ? "−" + f.loss : "0"}</b><small data-testid="forecast">${kills ? "Se terminares agora, cais." : f.loss ? "de vida se for agora" : f.raw ? "A proteção chega." : "Não perdes vida."}</small></button></div></section></div>`;
}

// ——— Desenho ———
app.insertAdjacentHTML("beforebegin", `<canvas id="luz" aria-hidden="true"></canvas><div id="grao" aria-hidden="true"></div>`);
app.innerHTML = `<header class="topbar"><button class="brand" data-act="go" data-arg="mapa" aria-label="Cais Zero, voltar ao mapa">Cais<b>0</b></button><nav aria-label="Principal" data-slot="nav"></nav><div class="hud" data-slot="hud"></div></header><main id="main" data-slot="main"></main><nav class="mobile" aria-label="Principal" data-slot="mobile"></nav>`;
const drawn = {};
// Só mexe no que mudou: o resto da página fica quieto.
function put(name, html) { if (drawn[name] === html) return; drawn[name] = html; $(`[data-slot=${name}]`).innerHTML = html; }
const scene = () => inFight() ? "combate" : inRun() ? "zona" : view;
let shown = null;
function paint() {
  const keep = document.activeElement?.dataset?.testid, t = G.totals(g), need = G.xpNeeded(g.lvl), hp = g.fight ? g.fight.c.p.hp : g.hp, s = scene();
  fresh = s !== shown; if (s !== "zona") was = null;
  put("nav", nav("")); put("mobile", nav("-m"));
  put("hud", `<p class="level"><small>Nível</small><b>${g.lvl}</b>${bar(g.xp, need, "gold", "Experiência")}</p><p class="meter"><small>Vida</small><b>${hp}<i>/${t.hp}</i></b>${bar(hp, t.hp, "red", "Vida")}</p><p class="credits"><b data-testid="credits">${nf(g.cr)}</b><small>créditos</small></p><button class="help" data-act="help" aria-label="Como se joga" data-testid="help">${icon("CircleHelp")}</button>`);
  put("main", s === "combate" ? fight() : s === "zona" ? dungeon() : view === "registo" ? journal() : view === "mapa" ? hub() : view === "inventario" ? inventory() : view === "missoes" ? quests() : view === "perfil" ? profile() : place(view));
  document.documentElement.dataset.cena = s;
  if (fresh && shown) scrollTo(0, 0);
  shown = s; from = null; lights();
  if (keep) document.querySelector(`[data-testid="${CSS.escape(keep)}"]:not(:disabled)`)?.focus({ preventScroll: true });
}
// Ao mudar de cena, o campo onde carregaste cresce até ser o ecrã seguinte.
function render() {
  if (shown && scene() !== shown && document.startViewTransition && !calm.matches && !document.hidden) document.startViewTransition(paint).finished.catch(() => {});
  else paint();
}
// ——— Luz ———
const AMBER = { r: 1, g: .5, b: .14 }, RED = { r: 1, g: .06, b: .09 }, COLD = { r: .55, g: .67, b: .84 };
function lights() {
  const t = G.totals(g), hp = g.fight ? g.fight.c.p.hp : g.hp, wound = Math.max(0, 1 - hp / t.hp / .4), s = shown, narrow = innerWidth <= 1100;
  const base = { x: .5, y: 1.1, power: .8, lean: 0, open: .62, rain: 1, wound };
  if (dialog.open && dialog.classList.contains("poster")) return light(dialog.classList.contains("crimson") ? { ...base, ...RED, x: narrow ? .6 : .72, power: 1.1, open: .7, lean: -.2, wound: .7 } : { ...base, ...AMBER, x: .74, y: 1.08, lean: narrow ? -.2 : -.42, power: narrow ? .85 : 1.1, open: .5, wound: 0 });
  if (s === "combate") {
    const { e } = g.fight.c, tone = INTENT[e.intent][1];
    return light({ ...base, ...(tone === "crimson" ? RED : tone === "yellow" ? AMBER : COLD), x: narrow ? .7 : .72, y: 1.06, lean: -.2, open: .75, power: (tone === "crimson" ? 1.15 : .85) * (.3 + .7 * e.hp / e.max) });
  }
  if (s === "zona") return light({ ...base, ...AMBER, x: .86, y: 1.2, power: .4, rain: .5 });
  if (s === "mapa") { const b = $(".door.best")?.getBoundingClientRect(); return light({ ...base, ...AMBER, x: b ? (b.left + b.width * .56) / innerWidth : .5, power: 1.25, open: narrow ? .9 : .5 }); }
  const cover = $(".cover"), tone = cover?.matches(".crimson") ? RED : cover?.matches(".deck") ? COLD : AMBER;
  light({ ...base, ...tone, x: narrow ? .6 : .2, power: tone === RED ? 1.1 : .9, lean: .05, open: .55 });
}
function toast(text) { const el = $("#toast"); el.textContent = text; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 3200); }
function open(title, body, actions = btn("close", "Continuar", { kind: "primary" }), cls = "") {
  dialog.className = cls;
  dialog.innerHTML = `<div><h2 id="dialog-title">${title}</h2>${body}<div class="actions">${actions}</div></div>`; if (!dialog.open) dialog.showModal(); dialog.scrollTop = 0;
  lights();
}
dialog.addEventListener("close", lights);
const RULES = [["Explora", "Anda com as setas, com WASD ou a tocar no mapa. As casas riscadas a vermelho estão vigiadas."], ["Lê o adversário", "Ele anuncia sempre a ação seguinte e os números são exatos. Em combate não há sorte."], ["Gasta bem a energia", "Tens 3 por turno. Protege-te dos golpes e corta as cargas com o Especial."], ["Volta com o saque", "Só fica teu quando sais. Se caíres, fica lá."]];
const help = first => open(first ? "O porto já não é vosso." : "Como se joga", `${first ? "<p>O Contramestre tomou o cais e pôs as máquinas a patrulhar. Alguém tem de o devolver a quem lá trabalha.</p>" : ""}<dl class="how">${RULES.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`, btn("close", first ? "Começar o turno" : "Voltar ao jogo", { kind: "signal", icon: "ArrowRight" }), "poster yellow");
function report() {
  const l = g.last; if (!l) return;
  g.last = null; view = "mapa";
  const z = ZONES[l.zone].name;
  if (l.won === false) return open("Caíste.", `<p>O Dr. Maré trouxe-te de volta com metade da vida. O saque de ${z} ficou lá. Melhora a peça mais fraca antes de voltares, ou usa «Sugerir jogada» nos combates difíceis.</p>`, btn("close", "Levantar", { kind: "signal", icon: "ArrowRight" }), "poster crimson");
  const end = l.won && l.zone === "torre" && g.stats.clear_torre === 1;
  open(end ? "O porto é vosso outra vez." : l.won ? `${z}, concluída.` : "Saque guardado.", `${end ? "<p>O Contramestre está desligado e os guindastes voltam a mexer-se com gente dentro.</p>" : ""}${figures([["Créditos", l.loot.cr], ["Sucata", l.loot.sucata], ["Chips", l.loot.chips], ["Peças", l.loot.items.length]])}`, btn("close", "Continuar", { kind: "signal", icon: "ArrowRight" }), "poster yellow");
}
function update() { save(); report(); render(); }

// ——— Jogadas ———
function afterFight() {
  if (!g.fight?.c.over) return;
  const r = G.settle(g); tip = null;
  if (r.win) toast(`Venceste: +${r.xp} de experiência e ${r.cr} créditos${r.items.length ? `, ${r.items[0].name}` : ""}.`);
}
function play(fn) {
  const c = g.fight.c, r = fn(c);
  from = { foe: c.e.hp, me: c.p.hp, turned: r.c.turn !== c.turn || r.c.e.intent !== c.e.intent };
  said = r.log.map(l => l.text);
  g.fight.c = r.c; r.log.forEach(l => G.say(g, l.who, l.text));
  if (r.c.p.hp < c.p.hp) flare(.4 + (c.p.hp - r.c.p.hp) / c.p.max * 2); else if (r.c.e.hp < c.e.hp) flare(.35);
}
function move(dir) { tip = null; said = null; const ev = G.move(g, dir); if (ev === "locked") toast("A saída está trancada. Falta o cartão do guardião."); update(); return ev; }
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
  go: a => { view = a; code = ""; walk++; },
  enter: a => G.enter(g, a), leave: () => { if (G.canLeave(g)) G.finish(g); },
  do: a => { play(c => act(c, a)); tip = null; afterFight(); }, end: () => { play(endTurn); tip = null; afterFight(); }, tip: () => { tip = advise(g.fight.c); },
  equip: a => G.equip(g, +a), "equip-best": () => { const n = G.upgrades(g).length; G.equipBest(g); toast(n === 1 ? "Peça equipada." : `${n} peças equipadas.`); }, sell: a => G.sell(g, [+a]), "sell-extra": () => G.sell(g, G.surplus(g).map(i => i.id)), buy: a => G.buy(g, +a),
  heal: () => G.heal(g), "stim-buy": () => G.buyStim(g), slot: a => { slot = a; }, print: () => { G.print(g, slot); toast(g.log.at(-1).text); }, calibrate: a => G.calibrate(g, a),
  digit: a => { if (code.length < 4 && !code.includes(a)) code += a; }, erase: () => { code = code.slice(0, -1); }, guess: () => { if (code.length === 4) { const n = g.terminal.guesses.length; G.tryCode(g, code); if (g.terminal.guesses.length > n) code = ""; } },
  "bot-start": () => G.botStart(g), "bot-collect": () => G.botCollect(g), claim: () => { G.claim(g); toast("Missão concluída. Recompensa recebida."); }, spend: a => G.spend(g, a),
  help: () => help(), close: () => dialog.close(),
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
  if (b.dataset.act === "enter") b.closest(".door")?.style.setProperty("view-transition-name", "palco");
  DO[b.dataset.act](b.dataset.arg);
  if (!["help", "close", "wipe"].includes(b.dataset.act)) update();
});
// Antes de gastares energia, o campo do adversário mostra o que lhe vais tirar; no mapa, vês o caminho antes de andar.
function preview(e) {
  const ghost = $(".ghost");
  if (ghost && g.fight) {
    const b = e.target.closest?.(".act:not(:disabled)"), { hp, max } = g.fight.c.e, n = b ? Math.min(hp, +b.dataset.dano) : 0;
    ghost.style.cssText = `left:${pct(hp - n, max)}%;width:${pct(n, max)}%`;
  }
  if (inRun() && e.type === "pointerover" && e.pointerType === "mouse") {
    document.querySelectorAll(".way").forEach(c => c.classList.remove("way"));
    const cell = e.target.closest?.("[data-cell]"); if (!cell) return;
    let { x, y } = g.run;
    for (const dir of route(g.run, ...cell.dataset.cell.split(",").map(Number))) { x += DIRS[dir][0]; y += DIRS[dir][1]; $(`[data-cell="${x},${y}"]`)?.classList.add("way"); }
  }
}
app.addEventListener("pointerover", preview); app.addEventListener("focusin", preview);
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
start($("#luz")); report(); render();
if (g.log.length === 1) help(true);
// Grão de película: um azulejo de ruído gerado uma vez.
{ const c = document.createElement("canvas"); c.width = c.height = 160; const x = c.getContext("2d"), d = x.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 26; } x.putImageData(d, 0, 0); $("#grao").style.backgroundImage = `url(${c.toDataURL()})`; }
