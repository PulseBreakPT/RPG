// Interface: desenha o estado e traduz cliques e teclas em jogadas. As regras vivem em game.js e combat.js.
import * as G from "./game.js";
import { PLACES, ZONES, SLOTS, RARITY, STATS, ATTRS, QUESTS } from "./data.js";
import { ACTIONS, ENERGY, act, endTurn, advise, forecast, damageOf, healOf, interrupts, armorOf, whyNot } from "./combat.js";
import { foeAt, route, visible } from "./dungeon.js";
import { candidates } from "./puzzle.js";
import { icon } from "./icons.js";
import { DEFS, stain, splash } from "./sangue.js";

const KEY = "cais-zero.v1", $ = s => document.querySelector(s), app = $("#app"), dialog = $("#dialog"), root = document.documentElement;
let g = load(), view = "mapa", tip = null, code = "", slot = "arma", walk = 0, gore = pref() !== "nao";

function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.v === 1) return s; } catch { /* sem registo guardado */ } return G.newGame(); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch { /* joga-se na mesma, só não fica guardado */ } }
function pref(v) { try { if (v) localStorage.setItem("cais-zero.sangue", v); return localStorage.getItem("cais-zero.sangue"); } catch { return null; } }

const nf = n => n.toLocaleString("pt-PT");
const plural = (n, one, many) => `${nf(n)} ${n === 1 ? one : many}`;
const pct = (n, max) => Math.max(0, Math.min(100, n / max * 100));
// Barra com duas zonas: o que fica e o que se vai perder.
const bar = (now, max, tone, label, risk = 0) => `<span class="bar ${tone}" role="img" aria-label="${label}: ${now} de ${max}"><i style="width:${pct(now - risk, max)}%"></i>${risk ? `<u style="width:${pct(Math.min(now, risk), max)}%"></u>` : ""}</span>`;
const btn = (a, label, o = {}) => `<button class="btn ${o.kind || "secondary"}" data-act="${a}" ${o.arg !== undefined ? `data-arg="${o.arg}"` : ""} data-testid="${a}${o.arg !== undefined ? "-" + o.arg : ""}" ${o.off ? "disabled" : ""}>${o.icon && o.icon !== "ArrowRight" ? icon(o.icon) : ""}<span>${label}</span>${o.icon === "ArrowRight" ? icon(o.icon) : ""}</button>`;
const chip = (tone, text) => `<span class="chip ${tone}">${text}</span>`;
const section = (title, body, side = "", cls = "") => `<section class="part ${cls}"><header><h2>${title}</h2>${side}</header>${body}</section>`;
const figures = list => `<dl class="figures">${list.map(([n, v]) => `<div><dt>${n}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
// Capa e folha: o título de um lado, o que interessa agora do outro.
const page = (title, text, aside, body, o = {}) => `<header class="head ${o.cls || ""}" data-sangue="mancha" data-semente="${o.seed || title}" data-em="${o.at || "60,16"}" data-raio="${o.r || 120}" data-quanto=".5">
  <div class="title">${o.back ? `<button class="back" data-act="go" data-arg="mapa" data-testid="back">${icon("ArrowLeft")}Cais Central</button>` : ""}<h1 data-testid="page-title">${title}</h1>${text ? `<p>${text}</p>` : ""}</div>${aside}</header>
  <div class="sheet" data-sangue="borda" data-semente="folha-${title}" data-quanto=".12">${body}</div>`;

const NAV = [["mapa", "Mapa", "MapPin"], ["inventario", "Inventário", "Package"], ["missoes", "Missões", "ListChecks"], ["perfil", "Perfil", "UserRound"], ["registo", "Registo", "History"]];
function navBadge(id) {
  if (id === "missoes" && G.questState(g)?.ready) return "1";
  if (id === "perfil" && g.points) return g.points;
  if (id === "inventario") return G.upgrades(g).length || "";
  return "";
}
const navBase = () => NAV.some(n => n[0] === view) ? view : "mapa";
const nav = where => NAV.map(([id, name, ic]) => { const b = navBadge(id), on = navBase() === id; return `<button class="nav-link ${on ? "active" : ""} nav-${id}" ${on ? 'aria-current="page"' : ""} data-act="go" data-arg="${id}" data-testid="nav-${id}${where}">${icon(ic)}<span>${name}</span>${b ? `<b>${b}</b>` : ""}</button>`; }).join("");
const logLines = n => g.log.slice(-n).reverse().map((l, i) => `<li class="${l.who}${i ? "" : " new"}">${l.text}</li>`).join("");

// ——— Cais Central ———
function nextPanel() {
  const n = G.nextMove(g), q = G.questState(g);
  return `<aside class="next" data-sangue="borda" data-semente="proxima" data-quanto=".35"><small>Próxima jogada</small><strong>${n.title}</strong><p>${n.why}</p>${btn(n.act, n.label, { arg: n.arg, kind: "signal", icon: "ArrowRight" })}
    ${q ? `<div class="mission"><span>${q.name}: ${q.text.charAt(0).toLowerCase() + q.text.slice(1)}</span><b>${q.now}/${q.goal}</b>${bar(q.now, q.goal, "yellow", "Missão")}</div>` : ""}</aside>`;
}
const VERDICT = { fit: ["green", "À tua medida"], risky: ["amber", "Arriscado"], above: ["red", "Acima de ti"] };
function hub() {
  const t = G.totals(g), earned = G.botEarned(g), ups = g.shop.filter(i => g.cr >= G.price(i) && G.power(i) > G.power(g.gear[i.slot])).length, pc = G.printCost(g);
  const state = {
    armeiro: ups ? [plural(ups, "peça melhor que a tua", "peças melhores que as tuas"), 1] : [plural(g.shop.length, "peça à venda", "peças à venda"), 0],
    clinica: g.hp < t.hp ? [`${g.hp} de ${t.hp} de vida`, g.hp < t.hp * .6] : ["Estás em forma", 0],
    impressora: g.sucata >= pc.sucata && g.cr >= pc.cr ? ["Podes fabricar", 1] : [`${g.sucata} de ${pc.sucata} de sucata`, 0],
    terminal: g.terminal.done ? ["Bloqueado até à próxima incursão", 0] : ["Código por decifrar", 1],
    bot: g.bot ? [`${plural(earned.cr, "crédito pronto", "créditos prontos")}`, earned.min >= G.BOT_CAP] : ["Parado", 1],
  };
  const n = G.nextMove(g), best = n.act === "enter" ? n.arg : [...Object.keys(ZONES)].reverse().find(z => g.lvl >= ZONES[z].lvl && G.readiness(g, z).level === "fit");
  return page("Cais Central", "O último ponto do porto que o Contramestre não controla. Prepara-te aqui, avança dali.", nextPanel(),
    section("Zonas do porto", `<ul class="doors">${Object.entries(ZONES).map(([id, z]) => {
      const locked = g.lvl < z.lvl, r = G.readiness(g, id), [tone, word] = VERDICT[r.level], done = g.stats["clear_" + id] || 0;
      return `<li class="door ${locked ? "locked" : id === best ? "best" : ""}" ${id === best && !locked ? 'data-sangue="mancha" data-semente="porta" data-em="88,12" data-raio="56" data-quanto=".3"' : ""}><span class="num"><small>Nível</small>${z.lvl}</span><h3>${z.name}</h3><p>${z.text}</p>
        ${figures([["Inimigos", z.foes], ["Caixas", z.crates], ["Concluída", done + "×"]])}
        <p class="verdict">${locked ? chip("neutral", `Abre no nível ${z.lvl}`) : `${chip(tone, word)}<span>${r.win ? `Se jogares bem, vences o guardião com ${r.hp} de vida.` : "Mesmo a jogar bem, o guardião vence-te."}</span>`}</p>
        ${locked ? "" : btn("enter", "Entrar", { arg: id, kind: id === best ? "primary" : "secondary", icon: "ArrowRight" })}</li>`; }).join("")}</ul>`)
    + section("Locais", `<div class="spots">${Object.entries(PLACES).map(([id, p]) => `<button class="spot ${state[id][1] ? "hot" : ""}" data-act="go" data-arg="${id}" data-testid="place-${id}">${icon(p.icon)}<strong>${p.name}</strong><small>${state[id][0]}</small></button>`).join("")}</div>`), { at: "50,70", r: 130 });
}

// ——— Equipamento ———
const mainStat = it => SLOTS[it.slot].stat;
const extras = it => Object.entries(it.stats).filter(([k]) => k !== mainStat(it)).map(([k, v]) => `+${v} ${STATS[k].toLowerCase()}`).join(" · ");
const fullName = it => it.name + (it.plus ? ` +${it.plus}` : "");
function delta(it) {
  const cur = g.gear[it.slot]?.stats || {};
  return [...new Set([...Object.keys(it.stats), ...Object.keys(cur)])].map(k => [k, (it.stats[k] || 0) - (cur[k] || 0)]).filter(([, d]) => d)
    .map(([k, d]) => `<span class="${d > 0 ? "up" : "down"}">${d > 0 ? "+" : "−"}${Math.abs(d)} ${STATS[k].toLowerCase()}</span>`).join("") || `<span>Igual ao que usas</span>`;
}
const itemRow = (it, tail) => { const k = mainStat(it); return `<li class="item"><span class="stat"><b>${it.stats[k]}</b><small>${STATS[k]}</small></span><div class="grow"><strong>${fullName(it)}</strong><p>${chip(RARITY[it.rar].tone, RARITY[it.rar].name)}${extras(it) ? `<span>${extras(it)}</span>` : ""}</p></div><p class="diff">${delta(it)}</p><div class="tail">${tail}</div></li>`; };

function inventory() {
  const t = G.totals(g), extra = G.surplus(g), gain = extra.reduce((n, i) => n + G.sellPrice(i), 0), ups = G.upgrades(g), gainOf = i => G.power(i) - G.power(g.gear[i.slot]);
  const bag = [...g.bag].sort((a, b) => gainOf(b) - gainOf(a));
  return page("Inventário", `${plural(g.stims, "estimulante", "estimulantes")}, ${g.sucata} de sucata e ${plural(g.chips, "chip", "chips")}.`, `<aside class="readout">${figures(Object.entries(STATS).map(([k, n]) => [n, t[k]]))}</aside>`,
    (g.fight ? `<p class="notice">Não podes trocar de equipamento a meio de um combate.</p>` : "")
    + section("Equipado", `<ul class="gear">${Object.entries(SLOTS).map(([s, d], i) => { const it = g.gear[s]; return `<li class="tag ${it ? RARITY[it.rar].tone : "empty"}" ${i === 3 ? 'data-sangue="mancha" data-semente="etiqueta" data-em="94,96" data-raio="40" data-quanto=".2"' : ""}><small>${d.name}</small><span class="stat"><b>${it ? it.stats[d.stat] : "0"}</b><small>${STATS[d.stat]}</small></span><strong>${it ? fullName(it) : "Vazio"}</strong><p>${it ? [RARITY[it.rar].name, extras(it)].filter(Boolean).join(" · ") : "Encontra, compra ou fabrica."}</p></li>`; }).join("")}</ul>`,
      ups.length && !g.fight ? btn("equip-best", ups.length === 1 ? "Equipar a peça melhor" : `Equipar as ${ups.length} melhores`, { kind: "primary", icon: "Check" }) : "")
    + section("Mochila", bag.length ? `<ul class="rows">${bag.map(it => itemRow(it, btn("equip", "Equipar", { arg: it.id, off: !!g.fight }) + btn("sell", `Vender por ${G.sellPrice(it)}`, { arg: it.id, kind: "text-btn" }))).join("")}</ul>`
      : `<p class="empty">A mochila está vazia. As caixas e os guardiões das zonas deixam peças.</p>`, extra.length > 1 ? btn("sell-extra", `Vender ${extra.length} que não melhoram nada por ${nf(gain)}`) : ""), { at: "46,20", r: 105 });
}

// ——— Locais ———
function place(id) {
  const p = PLACES[id], quote = `<aside class="quote"><q>${p.line}</q><span>${p.npc}</span></aside>`;
  const body = { armeiro: shop, clinica: clinic, impressora: printer, terminal, bot }[id]();
  return page(p.name, "", quote, body, { back: true, at: "40,88", r: 96 });
}
function shop() {
  const gain = i => G.power(i) - G.power(g.gear[i.slot]), best = g.shop.filter(i => g.cr >= G.price(i) && gain(i) > 0).sort((a, b) => gain(b) - gain(a))[0];
  return section("À venda", g.shop.length ? `<ul class="rows">${g.shop.map(it => itemRow(it, btn("buy", `Comprar por ${nf(G.price(it))}`, { arg: it.id, off: g.cr < G.price(it), kind: it === best ? "primary" : "secondary" }))).join("")}</ul>` : `<p class="empty">Esgotado. O Armeiro repõe depois de cada incursão.</p>`, `<span class="muted">Muda a cada incursão</span>`);
}
function clinic() {
  const o = G.healOffer(g), t = G.totals(g), w = G.wounded(g);
  return `<div class="duo">${section("Tratamento", `<div class="big"><b>${g.hp}</b><span>de ${t.hp} de vida</span></div>${bar(g.hp, t.hp, "red thick", "Vida")}<p>${!o && w <= 0 ? "Estás em forma e limpo. Não há nada para tratar." : w > .5 ? "Perdeste muito sangue, e nota-se por onde passas. Aqui tratam disso." : "Umas feridas por fechar. Tratadas, o sangue também sai."}</p><div class="actions">${o ? btn("heal", o.cost ? `Curar tudo por ${o.cost} créditos` : "Curar até metade, sem custo", { kind: "primary", icon: "Heart" }) : ""}</div>`, "", "panel")
    + section("Estimulantes", `<div class="big"><b>${g.stims}</b><span>contigo</span></div><p>Repõem 40% da vida a meio de um combate e gastam 1 de energia.</p><div class="actions">${btn("stim-buy", `Comprar por ${G.STIM_PRICE} créditos`, { off: g.cr < G.STIM_PRICE, icon: "Syringe" })}</div>`, "", "panel")}</div>`;
}
function printer() {
  const c = G.printCost(g), can = g.sucata >= c.sucata && g.cr >= c.cr;
  return section("Fabricar", `<p>Escolhe o tipo de peça. Sai sempre rara ou épica, do teu nível.</p><div class="pick" role="group" aria-label="Tipo de peça">${Object.entries(SLOTS).map(([s, d]) => `<button data-act="slot" data-arg="${s}" aria-pressed="${slot === s}" data-testid="slot-${s}"><strong>${d.name}</strong><small>${g.gear[s] ? `Usas ${STATS[d.stat].toLowerCase()} ${g.gear[s].stats[d.stat]}` : "Espaço vazio"}</small></button>`).join("")}</div>
      <div class="actions"><span class="${can ? "muted" : "warn"}">Custa ${c.sucata} de sucata e ${c.cr} créditos. Tens ${g.sucata} e ${nf(g.cr)}.</span>${btn("print", "Fabricar", { kind: "primary", off: !can, icon: "Printer" })}</div>`)
    + section("Calibrar", `<ul class="rows">${Object.keys(SLOTS).filter(s => g.gear[s]).map(s => { const it = g.gear[s], k = G.calibrateCost(it), max = it.plus >= G.MAX_PLUS, up = G.calibrated(it), m = mainStat(it);
      return `<li class="item"><span class="stat"><b>${it.stats[m]}</b><small>${STATS[m]}</small></span><div class="grow"><strong>${fullName(it)}</strong><p>${max ? "Calibração máxima" : Object.entries(it.stats).map(([a, v]) => `${STATS[a]} ${v} → <b>${up[a]}</b>`).join(" · ")}</p></div><div class="tail">${max ? "" : btn("calibrate", `Calibrar: ${plural(k.chips, "chip", "chips")} e ${k.cr} créditos`, { arg: s, off: g.chips < k.chips || g.cr < k.cr })}</div></li>`; }).join("")}</ul>`, `<span class="muted">Nunca falha</span>`);
}
function terminal() {
  const p = g.terminal, r = G.terminalReward(g), left = candidates(p), sharp = g.attrs.qi > 0;
  const row = (v, a, b, cls = "") => `<li class="${cls}"><span class="digits">${[0, 1, 2, 3].map(i => `<i>${v[i] || ""}</i>`).join("")}</span>${a === null ? "" : `<span class="marks"><b>${a}</b> no sítio</span><span class="marks"><b>${b}</b> fora do sítio</span>`}</li>`;
  return section("Código de acesso", `<div class="code"><ol class="guesses">${p.guesses.map(x => row(x.guess, x.exact, x.near, x.exact === 4 ? "hit" : "")).join("")}${p.done ? "" : row(code, null, null, "typing")}</ol>
    <div class="side">${p.done ? `<p class="${p.done === "win" ? "good" : "warn"}">${p.done === "win" ? `Código ${p.code} decifrado.` : `Bloqueado. O código era ${p.code}.`}</p><p class="muted">O Terminal gera outro depois da próxima incursão.</p>`
      : `<div class="big"><b data-testid="possible">${left.length}</b><span>${left.length === 1 ? "código possível" : "códigos possíveis"}</span></div><p>Quatro dígitos diferentes, de 1 a 6. Cada tentativa diz quantos estão no sítio certo e quantos existem mas noutro sítio.</p>
      <div class="keys">${[1, 2, 3, 4, 5, 6].map(n => { const no = sharp && !left.some(c => c.includes(n)); return `<button class="btn secondary ${no ? "ruled" : ""}" data-act="digit" data-arg="${n}" data-testid="digit-${n}" ${code.includes(n) || code.length > 3 ? "disabled" : ""} ${no ? `aria-label="${n}, impossível"` : ""}><span>${n}</span></button>`; }).join("")}</div>
      <div class="actions">${btn("erase", "Apagar", { off: !code })}${btn("guess", "Testar código", { kind: "primary", off: code.length < 4 || p.guesses.some(x => x.guess === code) })}</div>${p.guesses.some(x => x.guess === code) ? `<p class="warn">Já testaste ${code}.</p>` : ""}<p class="muted">Vale ${r.cr} créditos, ${plural(r.chips, "chip", "chips")} e ${r.xp} de experiência.</p>`}</div></div>`,
    p.done ? "" : `<span class="muted">${plural(p.tries - p.guesses.length, "tentativa", "tentativas")} por usar</span>`);
}
function bot() {
  const e = G.botEarned(g);
  return section("Turno do BOT-12", g.bot ? `<div class="big"><b>${nf(e.cr)}</b><span>créditos prontos</span></div>${bar(e.min, G.BOT_CAP, "yellow thick", "Minutos de trabalho")}<p>${e.min >= G.BOT_CAP ? "Porão cheio. Recolhe para o bot voltar ao trabalho." : `${plural(e.min, "minuto", "minutos")} de ${G.BOT_CAP}. Rende ${nf(G.botRate(g))} créditos por minuto, mesmo com o jogo fechado.`}</p><div class="actions">${btn("bot-collect", "Recolher", { kind: "primary", off: !e.cr, icon: "Banknote" })}</div>`
    : `<div class="big"><b>${nf(G.botRate(g))}</b><span>créditos por minuto</span></div><p>Trabalha até 4 horas seguidas, mesmo com o jogo fechado.</p><div class="actions">${btn("bot-start", "Pôr a trabalhar", { kind: "primary", icon: "Package" })}</div>`, "", "panel");
}

// ——— Missões, perfil, registo ———
function quests() {
  const q = G.questState(g);
  return page("Missões", q ? "Sete passos para devolver o porto a quem lá trabalha." : "O porto voltou a ser de quem lá trabalha.", `<aside class="readout">${figures([["Concluídas", `${g.quest}<small>/${QUESTS.length}</small>`]])}<div class="ticks">${QUESTS.map((_, i) => `<i class="${i < g.quest ? "on" : i === g.quest ? "now" : ""}"></i>`).join("")}</div></aside>`,
    `<ol class="rows quests">${QUESTS.map((m, i) => { const s = G.questState(g, i), done = i < g.quest, now = i === g.quest;
      return `<li class="${done ? "done" : now ? "now" : "later"}"><span class="mark">${done ? icon("Check") : i + 1}</span><div class="grow"><strong>${m.name}</strong><p>${m.text}</p>${now ? `<span class="track">${bar(s.now, m.goal, "yellow", "Progresso")}<b>${s.now}/${m.goal}</b></span>` : ""}</div>${now && s.ready ? btn("claim", `Receber ${m.cr} créditos`, { kind: "primary", icon: "Check" }) : now && m.go !== "mapa" && !(g.run && PLACES[m.go]) ? btn("go", "Ir para lá", { arg: m.go }) : `<span class="muted">${m.cr} créditos · ${m.xp} exp.</span>`}</li>`; }).join("")}</ol>`, { at: "64,24", r: 120 });
}
function profile() {
  const t = G.totals(g), need = G.xpNeeded(g.lvl);
  return page("Perfil", `Faltam ${need - g.xp} de experiência para o nível ${g.lvl + 1}.`, `<aside class="readout">${figures([["Nível", g.lvl], ["Combates vencidos", g.stats.kills || 0], ["Códigos decifrados", g.stats.hacks || 0]])}${bar(g.xp, need, "yellow thick", "Experiência")}</aside>`,
    section("Atributos", `<ul class="attrs">${Object.entries(ATTRS).map(([k, a]) => `<li><b>${g.attrs[k]}</b><strong>${a.name}</strong><p>${a.text}</p>${btn("spend", `Subir para ${g.attrs[k] + 1}`, { arg: k, off: !g.points || !!g.fight })}</li>`).join("")}</ul>`, g.points ? chip("amber", plural(g.points, "ponto por atribuir", "pontos por atribuir")) : `<span class="muted">Ganhas 1 ponto por nível</span>`)
    + section("Em combate", figures(Object.entries(STATS).map(([k, n]) => [n, t[k]])))
    + section("Opções", `<div class="option"><p><strong>Sangue</strong><span>Manchas e pingos na página, conforme a vida que perdes.</span></p><button class="switch" role="switch" aria-checked="${gore}" aria-label="Mostrar sangue" data-act="gore" data-testid="gore"><i></i></button></div>
      <div class="option"><p><strong>Começar de novo</strong><span>Apaga este jogo e volta ao nível 1.</span></p>${btn("wipe", "Recomeçar", { icon: "RotateCcw" })}</div>`), { at: "58,26", r: 125 });
}
const journal = () => page("Registo", "Do mais recente para o mais antigo.", "", `<ol class="log">${logLines(120)}</ol>`, { at: "78,30", r: 120 });

// ——— Zona ———
function dungeon() {
  const d = g.run, z = ZONES[d.zone], t = G.totals(g), here = G.canLeave(g), l = d.loot, blood = d.blood || {};
  let cells = "";
  for (let y = 0; y < d.n; y++) for (let x = 0; x < d.n; x++) {
    const seen = d.seen[x + "," + y], near = visible(d, x, y), foe = near && foeAt(d, x, y), c = d.grid[y][x], b = seen && gore ? blood[x + "," + y] : 0;
    let ch = "", cls = "";
    if (seen) [ch, cls] = c === "#" ? ["#", "wall"] : c === "c" ? ["■", "crate"] : c === ">" ? [">", d.key ? "exit open" : "exit"] : c === "<" ? ["<", "entry"] : ["·", "floor"];
    if (foe) [ch, cls] = [foe.guard ? "G" : "E", foe.guard ? "foe guard" : foe.alert ? "foe alert" : "foe"];
    if (x === d.x && y === d.y) [ch, cls] = ["@", "me"];
    const far = Math.hypot(x - d.x, y - d.y);
    cells += `<i class="${cls}${b ? ` b${b} t${(x * 7 + y * 3) % 4}` : ""}" style="--l:${near ? (1 - far * .1).toFixed(2) : ".32"}"${seen && c !== "#" ? ` data-cell="${x},${y}"` : ""}>${ch}</i>`;
  }
  const crates = d.grid.flat().filter(c => c === "c").length;
  return `<header class="head tight"><div class="title"><h1 data-testid="page-title">${z.name}</h1><p>${d.key ? "Tens o cartão. Falta chegar à saída <b>&gt;</b>." : "O guardião <b>G</b> tem o cartão da saída."}</p></div></header>
    <div class="sheet run"><section class="board" data-sangue="borda" data-semente="mapa-${d.seed}" data-quanto=".3"><div class="map" style="--n:${d.n}" role="application" tabindex="0" aria-label="Mapa de ${z.name}. Usa as setas para andar." data-testid="map">${cells}</div>
      <p class="legend"><span><i class="me">@</i> Tu</span><span><i class="foe">E</i> Inimigo</span><span><i class="foe guard">G</i> Guardião</span><span><i class="crate">■</i> Caixa</span><span><i class="exit open">&gt;</i> Saída</span></p></section>
    <div class="run-side"><section class="vital"><div class="big"><b>${g.hp}</b><span>de ${t.hp} de vida</span></div>${bar(g.hp, t.hp, "red thick", "Vida")}<p class="muted">${plural(g.stims, "estimulante", "estimulantes")} para os combates</p></section>
      <div class="dpad" role="group" aria-label="Andar">${[["up", "ChevronUp", "Cima"], ["left", "ChevronLeft", "Esquerda"], ["down", "ChevronDown", "Baixo"], ["right", "ChevronRight", "Direita"]].map(([a, ic, n]) => `<button class="${a}" data-act="move" data-arg="${a}" aria-label="${n}" data-testid="move-${a}">${icon(ic)}</button>`).join("")}</div>
      <p class="muted hint">Anda com as setas, com WASD ou a clicar no mapa.</p>
      <section class="loot"><h2>Saque por guardar</h2>${figures([["Créditos", l.cr], ["Sucata", l.sucata], ["Chips", l.chips]])}${l.items.length ? `<ul class="mini">${l.items.map(i => `<li><span>${i.name}</span>${chip(RARITY[i.rar].tone, RARITY[i.rar].name)}</li>`).join("")}</ul>` : ""}
      <p class="muted">${crates ? `${plural(crates, "caixa", "caixas")} por abrir. ` : ""}Se caíres em combate, isto perde-se.</p>${here ? btn("leave", "Sair e guardar", { icon: "LogOut", kind: "primary" }) : `<p class="muted">Para saíres antes do fim, volta à entrada <b>&lt;</b>.</p>`}</section></div></div>`;
}

// ——— Combate ———
const INTENT = { attack: ["Atacar", "red"], heavy: ["Golpe pesado", "red"], drain: ["Drenar energia", "red"], charge: ["A carregar", "amber"], shield: ["Reforçar blindagem", "calm"], repair: ["Reparar-se", "amber"], stunned: ["A reiniciar", "calm"] };
const INTENT_TEXT = { attack: "Um golpe direto. A proteção desconta.", heavy: "A carga que acumulou, toda de uma vez.", drain: "E ficas com menos 1 de energia no próximo turno.", charge: "Não ataca agora, mas o golpe seguinte é pesado. O Especial interrompe.", shield: "Não ataca. Fica mais protegido no próximo turno.", repair: "Vai recuperar vida. O Especial interrompe.", stunned: "Não faz nada neste turno." };
function face(c, id) {
  const n = damageOf(c, id);
  return { shot: [n, "de dano"], special: [n, interrupts(c) ? "de dano, interrompe" : "de dano, sem desconto"], guard: [c.p.def, "de proteção"], scan: ["+50%", c.exposed ? "já exposto" : "dano, 2 turnos"], stim: ["+" + healOf(c), `de vida, tens ${c.p.stims}`] }[id];
}
function fight() {
  const { c } = g.fight, f = forecast(c), [label, tone] = INTENT[c.e.intent], kills = f.raw && f.loss >= c.p.hp;
  return `<header class="head stage" data-sangue="mancha" data-semente="${c.e.kind}${g.fight.foe}" data-em="54,58" data-raio="110" data-quanto="${(.3 + (1 - c.e.hp / c.e.max) * .7).toFixed(1)}"><div class="title"><p class="over">Nível ${c.e.lvl}, turno ${c.turn + 1}</p><h1 data-testid="page-title">${c.e.name}</h1>
      <div class="foe-life"><b data-testid="foe-hp">${c.e.hp}<small>/${c.e.max}</small></b>${bar(c.e.hp, c.e.max, "red thick foe-bar", "Vida do adversário")}</div>
      <p class="tags">${armorOf(c.e) ? chip("onDeck", `Blindagem ${armorOf(c.e)}: desconta em cada disparo`) : chip("onDeck", "Sem blindagem")}${c.exposed ? chip("signal", "Falha exposta: +50% de dano") : ""}</p></div>
      <aside class="intent ${tone}"><small>A seguir</small><strong data-testid="intent">${label}</strong>${f.raw ? `<b class="hit">−${f.raw}</b>` : ""}<p>${INTENT_TEXT[c.e.intent]}</p></aside></header>
    <div class="sheet fight" data-sangue="borda" data-semente="tu" data-quanto=".25"><div class="me-line"><div class="me-life"><span class="big"><b data-testid="my-hp">${c.p.hp}</b><span>de ${c.p.max} de vida</span></span>${bar(c.p.hp, c.p.max, "red thick", "A tua vida", f.loss)}</div>
      <div class="gauge"><small>Energia</small><span class="energy" role="img" aria-label="${c.p.energy} de ${ENERGY}">${Array.from({ length: ENERGY }, (_, i) => `<i class="${i < c.p.energy ? "on" : ""}"></i>`).join("")}</span></div><div class="gauge"><small>Proteção</small><b>${c.p.block}</b></div></div>
      <div class="acts">${Object.entries(ACTIONS).map(([id, a], i) => { const no = whyNot(c, id), [n, what] = face(c, id); return `<button class="act ${tip?.path[0] === id ? "tip" : ""}" data-act="do" data-arg="${id}" data-dano="${damageOf(c, id)}" ${no ? "disabled" : ""} data-testid="do-${id}"><span class="top"><strong>${a.name}</strong><span class="cost" aria-label="Custa ${a.cost} de energia">${"<i></i>".repeat(a.cost)}</span></span><b>${n}</b><small>${no && no !== "Já está exposto" ? no : what}</small><kbd>${i + 1}</kbd></button>`; }).join("")}</div>
      <div class="end">${tip ? `<div class="advice" data-testid="advice"><strong>${[...tip.path.map(i => ACTIONS[i].name), ...(tip.after.over === "win" ? [] : ["Terminar turno"])].join(" → ")}</strong><span>${tip.wins ? `Vences em ${plural(tip.turns, "turno", "turnos")} e ficas com ${tip.hp} de vida.` : "É a jogada que te deixa em melhor posição."}</span></div>` : `<p class="${kills ? "danger" : f.loss ? "warn" : "good"}" data-testid="forecast">${kills ? "Se terminares agora, cais." : f.loss ? `Se terminares agora, perdes ${f.loss} de vida.` : "Se terminares agora, não perdes vida."}</p>`}
      ${btn("tip", "Sugerir jogada", { icon: "Lightbulb" })}${btn("end", "Terminar turno", { kind: "primary", icon: "ArrowRight" })}</div>
      <ol class="log short">${logLines(3)}</ol></div>`;
}

// ——— Desenho ———
app.innerHTML = `${DEFS}<aside class="sidebar" data-sangue="mancha" data-semente="calha" data-em="28,88" data-raio="92" data-quanto=".5"><div class="brand">Cais<b>0</b></div><nav aria-label="Principal" data-slot="nav"></nav></aside>
  <div class="workspace"><header class="topbar" data-slot="top"></header><div class="columns"><main id="main" data-slot="main"></main><aside class="feed" aria-label="Registo" data-sangue="mancha" data-semente="registo" data-em="82,90" data-raio="105" data-quanto=".5"><h2>Registo</h2><ol class="log" aria-live="polite" data-slot="feed"></ol></aside></div></div>
  <nav class="mobile" aria-label="Principal" data-slot="mobile" data-sangue="borda" data-semente="barra" data-quanto=".55"></nav><div id="salpicos" aria-hidden="true"></div>`;
const drawn = {};
// Só mexe no que mudou: o resto da página fica quieto.
function put(name, html) { if (drawn[name] === html) return; drawn[name] = html; const el = $(`[data-slot=${name}]`); el.innerHTML = html; delete el.dataset.pintado; }
function render() {
  const keep = document.activeElement?.dataset?.testid, t = G.totals(g), need = G.xpNeeded(g.lvl), hp = g.fight ? g.fight.c.p.hp : g.hp;
  put("nav", nav("")); put("mobile", nav("-m")); put("feed", logLines(40));
  put("top", `<span class="level"><small>Nível</small>${g.lvl}</span><span class="meter"><small>Vida</small><b>${hp}<i>/${t.hp}</i></b>${bar(hp, t.hp, "red", "Vida")}</span><span class="meter"><small>Experiência</small><b>${g.xp}<i>/${need}</i></b>${bar(g.xp, need, "yellow", "Experiência")}</span>
    <span class="credits"><b data-testid="credits">${nf(g.cr)}</b><small>créditos</small></span><button class="help" data-act="help" aria-label="Como se joga" data-testid="help">${icon("CircleHelp")}</button>`);
  put("main", view === "registo" ? journal() : g.fight && navBase() === "mapa" ? fight() : g.run && navBase() === "mapa" ? dungeon()
    : view === "mapa" ? hub() : view === "inventario" ? inventory() : view === "missoes" ? quests() : view === "perfil" ? profile() : place(view));
  root.dataset.vista = g.fight && navBase() === "mapa" ? "combate" : view;
  if (keep) document.querySelector(`[data-testid="${CSS.escape(keep)}"]:not(:disabled)`)?.focus({ preventScroll: true });
  blood();
}
function blood() {
  const w = Math.max(0, G.wounded(g));
  root.classList.toggle("sem-sangue", !gore); root.classList.toggle("ferido", gore && w > .65);
  if (!gore) return document.querySelectorAll(".sangue").forEach(e => { delete e.parentElement.dataset.pintado; e.remove(); });
  stain(document, w, String(g.stats.clear_armazem || 0));
}
function toast(text) { const el = $("#toast"); el.textContent = text; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 3200); }
function open(title, body, actions = btn("close", "Continuar", { kind: "primary" }), cls = "") {
  dialog.className = cls; dialog.dataset.sangue = "borda"; dialog.dataset.semente = title; dialog.dataset.quanto = cls === "fallen" ? 1 : .45; delete dialog.dataset.pintado;
  dialog.innerHTML = `<h2 id="dialog-title">${title}</h2>${body}<div class="actions">${actions}</div>`; if (!dialog.open) dialog.showModal(); if (gore) stain(dialog.parentElement, 0);
}
const RULES = [["Explora", "Entra numa zona e anda com as setas, WASD ou tocando no mapa. Quem te vê persegue-te."], ["Lê o adversário", "Ele anuncia sempre a ação seguinte e os números são exatos. Em combate não há sorte."], ["Gasta bem a energia", "Tens 3 por turno. Protege-te dos golpes, interrompe as cargas com o Especial, analisa antes de disparar."], ["Volta com o saque", "Só fica teu quando sais. Se caíres, perde-se, e o sangue fica no chão."]];
const help = first => open(first ? "O porto já não é vosso." : "Como se joga", `${first ? "<p>O Contramestre tomou o cais e pôs as máquinas a patrulhar. Alguém tem de o devolver a quem lá trabalha.</p>" : ""}<dl class="how">${RULES.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`, btn("close", first ? "Começar o turno" : "Voltar ao jogo", { kind: "primary" }));
function report() {
  const l = g.last; if (!l) return;
  g.last = null; view = "mapa";
  const z = ZONES[l.zone].name;
  if (l.won === false) return open("Caíste.", `<p>O Dr. Maré trouxe-te de volta com metade da vida. O saque de ${z} ficou lá, e parte do teu sangue também.</p><p>Melhora a peça mais fraca antes de voltares, ou usa «Sugerir jogada» nos combates difíceis.</p>`, btn("close", "Levantar", { kind: "primary" }), "fallen");
  const end = l.won && l.zone === "torre" && g.stats.clear_torre === 1;
  open(end ? "O porto é vosso outra vez." : l.won ? `${z}: concluída` : "Saque guardado", `${end ? "<p>O Contramestre está desligado e os guindastes voltam a mexer-se com gente dentro.</p>" : ""}${figures([["Créditos", l.loot.cr], ["Sucata", l.loot.sucata], ["Chips", l.loot.chips], ["Peças", l.loot.items.length]])}`);
}
function update() { save(); report(); render(); }

// ——— Jogadas ———
function afterFight() {
  if (!g.fight?.c.over) return;
  const r = G.settle(g); tip = null;
  if (r.win) toast(`Venceste: +${r.xp} de experiência e ${r.cr} créditos${r.items.length ? `, ${r.items[0].name}` : ""}.`);
}
function play(fn) {
  const hp = g.fight.c.p.hp, r = fn(g.fight.c), lost = hp - r.c.p.hp;
  g.fight.c = r.c; r.log.forEach(l => G.say(g, l.who, l.text));
  if (lost > 0 && gore) splash($("#salpicos"), lost / r.c.p.max);
}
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
  enter: a => { G.enter(g, a); scrollTo(0, 0); }, leave: () => { if (G.canLeave(g)) G.finish(g); },
  do: a => { play(c => act(c, a)); tip = null; afterFight(); }, end: () => { play(endTurn); tip = null; afterFight(); }, tip: () => { tip = advise(g.fight.c); },
  equip: a => G.equip(g, +a), "equip-best": () => { const n = G.upgrades(g).length; G.equipBest(g); toast(n === 1 ? "Peça equipada." : `${n} peças equipadas.`); }, sell: a => G.sell(g, [+a]), "sell-extra": () => G.sell(g, G.surplus(g).map(i => i.id)), buy: a => G.buy(g, +a),
  heal: () => G.heal(g), "stim-buy": () => G.buyStim(g), slot: a => { slot = a; }, print: () => { G.print(g, slot); toast(g.log.at(-1).text); }, calibrate: a => G.calibrate(g, a),
  digit: a => { if (code.length < 4 && !code.includes(a)) code += a; }, erase: () => { code = code.slice(0, -1); }, guess: () => { if (code.length === 4) { const n = g.terminal.guesses.length; G.tryCode(g, code); if (g.terminal.guesses.length > n) code = ""; } },
  "bot-start": () => G.botStart(g), "bot-collect": () => G.botCollect(g), claim: () => { G.claim(g); toast("Missão concluída. Recompensa recebida."); }, spend: a => G.spend(g, a),
  gore: () => { gore = !gore; pref(gore ? "sim" : "nao"); },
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
  DO[b.dataset.act](b.dataset.arg);
  if (!["help", "close", "wipe"].includes(b.dataset.act)) update();
});
// Antes de gastares energia, a barra do adversário mostra o que lhe vais tirar.
function preview(e) {
  const line = $(".foe-bar"); if (!line || !g.fight) return;
  const b = e.target.closest?.(".act:not(:disabled)"), { hp, max } = g.fight.c.e, n = b ? Math.min(hp, +b.dataset.dano) : 0;
  line.innerHTML = `<i style="width:${pct(hp - n, max)}%"></i>${n ? `<u style="width:${pct(n, max)}%"></u>` : ""}`;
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
let wide = innerWidth; addEventListener("resize", () => { if (innerWidth !== wide) { wide = innerWidth; clearTimeout(blood.t); blood.t = setTimeout(blood, 120); } });
report(); render();
document.fonts?.ready.then(() => { document.querySelectorAll("[data-pintado]").forEach(e => delete e.dataset.pintado); blood(); });
if (g.log.length === 1) help(true);
