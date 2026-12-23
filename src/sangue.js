// Sangue desenhado em código, sem imagens. Três formas: a que assenta e escorre de uma aresta,
// a mancha de impacto e o salpico fresco. A mesma semente dá sempre o mesmo desenho.
import { rng } from "./rng.js";

const f = n => n.toFixed(1);
// Cada forma é um caminho próprio: num só, os contornos que se cruzam abririam buracos.
const draw = shapes => shapes.map(d => `<path d="${d}"/>`).join("");
// Curva fechada e macia por uma lista de pontos.
function smooth(p) {
  const n = p.length, q = i => p[(i + n) % n];
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < n; i++) {
    const [a, b, c, e] = [q(i - 1), q(i), q(i + 1), q(i + 2)];
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return d + "Z";
}

// Sangue pousado numa aresta de largura w. `free(x)` diz até onde pode escorrer em cada ponto sem tapar nada.
export function edge(w, seed, amount = .5, free = () => 40) {
  const r = rng(seed * 7919 + 13), drips = [], shapes = [];
  let x = r.next() * w * .08;
  const cover = .28 + amount * .5;
  while (x < w - 30) {
    // Poças alternadas com aresta limpa; as pontas acabam em zero.
    const len = Math.min(w - x, (60 + r.next() * 190) * (.7 + amount * .6)), steps = Math.max(5, Math.round(len / 13)), top = [], low = [];
    const high = 3.5 + amount * 5 + r.next() * 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, end = Math.min(1, Math.sin(Math.PI * t) * 1.7), px = x + len * t;
      top.push([px, -end * high * (.62 + r.next() * .5)]);
      low.push([px, end * Math.min(free(px), 3 + r.next() * 4 + amount * 2)]);
    }
    shapes.push(smooth([...top, ...low.reverse()]));
    for (let cx = x + 12 + r.next() * 16; cx < x + len - 10; cx += 11 + r.next() * (46 - amount * 22)) {
      const rad = 1.7 + r.next() * r.next() * 4.2 + amount * .8, room = Math.min(free(cx - rad), free(cx), free(cx + rad));
      const want = 7 + r.next() ** 2.4 * (60 + amount * 95), y = Math.min(want, room);
      if (y < rad * 2 + 2) continue;
      const by = y - rad * 1.15, neck = rad * (.5 + r.next() * .2), flare = rad * 1.9;
      shapes.push(`M${f(cx - flare)} 0C${f(cx - neck)} 1 ${f(cx - neck)} ${f(Math.min(8, by * .5))} ${f(cx - neck)} ${f(by)}L${f(cx + neck)} ${f(by)}C${f(cx + neck)} ${f(Math.min(8, by * .5))} ${f(cx + neck)} 1 ${f(cx + flare)} 0Z`,
        `M${f(cx)} ${f(by - rad * 2.6)}C${f(cx + rad * .55)} ${f(by - rad * 1.3)} ${f(cx + rad)} ${f(by - rad * .7)} ${f(cx + rad)} ${f(by + rad * .12)}A${f(rad)} ${f(rad)} 0 0 1 ${f(cx - rad)} ${f(by + rad * .12)}C${f(cx - rad)} ${f(by - rad * .7)} ${f(cx - rad * .55)} ${f(by - rad * 1.3)} ${f(cx)} ${f(by - rad * 2.6)}Z`);
      drips.push({ x: cx, y, r: rad, room });
    }
    x += len + (18 + r.next() * 150) * (1.35 - cover);
  }
  return { drips, svg: draw(shapes) };
}

// Mancha de impacto com raio R: corpo irregular, dedos que acabam em gota e pingos à volta.
export function splat(R, seed, dir = null, spread = 1) {
  const r = rng(seed * 104729 + 7), body = [], n = 34, aim = dir ?? r.next() * 6.283;
  const w1 = r.next() * 6.283, w2 = r.next() * 6.283, w3 = r.next() * 6.283;
  const bias = a => 1 + .55 * Math.max(0, Math.cos(a - aim)) ** 2;
  for (let i = 0; i < n; i++) { const a = i / n * 6.283; body.push([a, R * (.5 + .09 * Math.sin(a * 2 + w1) + .07 * Math.sin(a * 5 + w2) + .05 * Math.sin(a * 9 + w3) + r.next() * .06) * (.8 + .2 * bias(a))]); }
  const xy = (a, l) => [Math.cos(a) * l, Math.sin(a) * l], P = p => `${f(p[0])} ${f(p[1])}`;
  const shapes = [smooth(body.map(([a, l]) => xy(a, l)))];
  const drop = (a, l, s, stretch) => { const [x, y] = xy(a, l); return `M${P(xy(a, l - s * stretch))}C${P([x + Math.cos(a + 1.57) * s, y + Math.sin(a + 1.57) * s])} ${P([x + Math.cos(a + 1.57) * s + Math.cos(a) * s * 1.2, y + Math.sin(a + 1.57) * s + Math.sin(a) * s * 1.2])} ${P(xy(a, l + s))}C${P([x - Math.cos(a + 1.57) * s + Math.cos(a) * s * 1.2, y - Math.sin(a + 1.57) * s + Math.sin(a) * s * 1.2])} ${P([x - Math.cos(a + 1.57) * s, y - Math.sin(a + 1.57) * s])} ${P(xy(a, l - s * stretch))}Z`; };
  const rays = Math.round(13 + r.next() * 7);
  for (let i = 0; i < rays; i++) {
    const a = i / rays * 6.283 + (r.next() - .5) * .35, l = R * (.68 + r.next() ** 2 * .75) * bias(a), root = .05 + r.next() * .07, tip = R * (.012 + r.next() * .018);
    shapes.push(`M${P(xy(a - root, R * .42))}Q${P(xy(a - .01, R * .62))} ${P([xy(a, l)[0] - Math.sin(a) * -tip, xy(a, l)[1] - Math.cos(a) * tip])}L${P([xy(a, l)[0] + Math.sin(a) * -tip, xy(a, l)[1] + Math.cos(a) * tip])}Q${P(xy(a + .01, R * .62))} ${P(xy(a + root, R * .42))}Z`, drop(a, l, R * (.022 + r.next() * .04), 1.6));
  }
  for (let i = 0; i < 46 * spread; i++) {
    const a = r.next() < .6 ? aim + (r.next() + r.next() - 1) * 1.5 : r.next() * 6.283, far = r.next(), l = R * (.75 + far * 1.35 * bias(a)), s = Math.max(.7, R * (.042 - far * .03) * (.4 + r.next()));
    shapes.push(drop(a, l, s, 1.1 + far * 3.2));
  }
  return draw(shapes);
}

// Uma vez por página: brilho húmido para o sangue fresco, relevo discreto para o seco.
export const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <filter id="molhado" x="-3%" y="-30%" width="106%" height="160%" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceAlpha" stdDeviation="1.7" result="v"/>
    <feDiffuseLighting in="v" surfaceScale="3.4" diffuseConstant="1.15" lighting-color="#fff" result="l"><feDistantLight azimuth="250" elevation="58"/></feDiffuseLighting>
    <feComposite in="SourceGraphic" in2="l" operator="arithmetic" k1="1.05" result="c"/><feComposite in="c" in2="SourceAlpha" operator="in" result="c"/>
    <feSpecularLighting in="v" surfaceScale="4.2" specularConstant="1.25" specularExponent="34" lighting-color="#ffe3de" result="s"><feDistantLight azimuth="238" elevation="46"/></feSpecularLighting>
    <feComposite in="s" in2="SourceAlpha" operator="in" result="s"/>
    <feDropShadow in="SourceAlpha" dx="0" dy="1.2" stdDeviation="1" flood-color="#1c0004" flood-opacity=".45" result="d"/>
    <feMerge><feMergeNode in="d"/><feMergeNode in="c"/><feMergeNode in="s"/></feMerge></filter>
  <filter id="seco" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
    <feMorphology in="SourceAlpha" operator="erode" radius="1.4" result="e"/><feGaussianBlur in="e" stdDeviation=".7" result="e"/>
    <feFlood flood-color="#2e0007" flood-opacity=".7"/><feComposite in2="SourceAlpha" operator="in"/><feComposite in2="e" operator="out" result="rim"/>
    <feTurbulence type="fractalNoise" baseFrequency=".034" numOctaves="4" seed="4" result="t"/><feColorMatrix in="t" values="0 0 0 0 .2  0 0 0 0 0  0 0 0 0 .03  0 0 0 11 -5.6" result="t"/>
    <feComponentTransfer in="t" result="t"><feFuncA type="linear" slope=".42"/></feComponentTransfer><feComposite in="t" in2="SourceAlpha" operator="in" result="t"/>
    <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="t"/><feMergeNode in="rim"/></feMerge></filter></defs></svg>`;

// ——— Colocação na página ———
// Retângulos do que não pode ficar tapado: texto, botões, barras e campos.
function obstacles(host, box) {
  const out = [], add = b => b.width && b.height && out.push({ l: b.left - box.left, r: b.right - box.left, t: b.top - box.top, b: b.bottom - box.top });
  for (const el of host.querySelectorAll("button,.bar,.energy,.chip,.icon,[data-livre=nao]")) if (!el.closest(".sangue")) add(el.getBoundingClientRect());
  const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT), range = document.createRange();
  while (w.nextNode()) if (w.currentNode.data.trim() && !w.currentNode.parentElement.closest(".sangue")) { range.selectNodeContents(w.currentNode); for (const b of range.getClientRects()) add(b); }
  return out;
}
const hash = s => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

// Percorre os elementos com data-sangue ("borda" ou "mancha") e desenha em cada um.
export function stain(root, amount, salt = "") {
  for (const host of root.querySelectorAll("[data-sangue]")) {
    const box = host.getBoundingClientRect(), w = Math.round(box.width), h = Math.round(box.height), kind = host.dataset.sangue, seed = hash(host.dataset.semente + salt) % 9973;
    if (!w || !h) continue;
    const level = Math.round(Math.min(1, +(host.dataset.quanto || .4) + amount * .6) * 10) / 10, key = [kind, w, h, seed, level, kind === "borda" ? host.textContent.length : 0].join();
    if (host.dataset.pintado === key && host.querySelector(":scope>.sangue")) continue;
    host.querySelectorAll(":scope>.sangue").forEach(e => e.remove()); host.dataset.pintado = key;
    if (kind === "borda") {
      const obs = obstacles(host, box), gap = 5;
      const free = x => Math.max(0, Math.min(h - 6, ...obs.filter(o => x > o.l - gap && x < o.r + gap && o.b > 0).map(o => o.t - gap)));
      const { svg, drips } = edge(w, seed, level, free), H = Math.min(h, 170);
      host.insertAdjacentHTML("beforeend", `<svg class="sangue borda" width="${w}" height="${H + 18}" viewBox="0 -18 ${w} ${H + 18}" aria-hidden="true"><g filter="url(#molhado)">${svg}</g></svg>`);
      // A gota mais comprida ainda pinga, se houver espaço por baixo.
      const live = drips.filter(d => d.room - d.y > 26).sort((a, b) => b.y - a.y)[0];
      if (live) host.insertAdjacentHTML("beforeend", `<i class="sangue gota" aria-hidden="true" style="left:${f(live.x)}px;top:${f(live.y - live.r * 2)}px;--r:${f(live.r)}px;--cai:${f(live.room - live.y)}px"></i>`);
    } else {
      const R = +(host.dataset.raio || 90) * (.75 + level * .45), [px, py] = (host.dataset.em || "85,30").split(",").map(n => n / 100);
      host.insertAdjacentHTML("afterbegin", `<svg class="sangue mancha" width="${w}" height="${h}" aria-hidden="true"><g filter="url(#seco)" transform="translate(${f(w * px)} ${f(h * py)})">${splat(R, seed)}</g></svg>`);
    }
  }
}

// Salpico fresco quando és ferido: mais dano, mais sangue. Cai no espaço livre e encolhe até caber entre os números.
export function splash(layer, ratio) {
  const n = 2 + Math.round(ratio * 6), W = innerWidth, H = innerHeight, busy = obstacles(document.body, { left: 0, top: 0 }).filter(o => o.b > 0 && o.t < H);
  for (let i = 0; i < n; i++) {
    const want = (30 + Math.random() * 60) * (.8 + ratio * 1.5);
    let spot = { R: 0 };
    for (let k = 0; k < 40; k++) {
      const x = Math.random() * (W + 60) - 30, y = Math.random() * H, away = Math.min(...busy.map(o => Math.hypot(Math.max(o.l - x, 0, x - o.r), Math.max(o.t - y, 0, y - o.b)))), R = Math.min(want, away / .72);
      if (R > spot.R) spot = { x, y, R };
    }
    const { x, y, R } = spot;
    if (R < 9) continue;
    busy.push({ l: x - R * .7, r: x + R * .7, t: y - R * .7, b: y + R * .7 });
    const el = document.createElement("div"); el.className = "salpico"; el.style.cssText = `left:${x}px;top:${y}px;animation-delay:${i * 45}ms`;
    el.innerHTML = `<svg width="${R * 6}" height="${R * 6}" viewBox="${-R * 3} ${-R * 3} ${R * 6} ${R * 6}"><g filter="url(#molhado)">${splat(R, Math.random() * 9999 | 0, x < W / 2 ? 0 : Math.PI)}</g></svg>`;
    layer.append(el); setTimeout(() => el.remove(), 3400 + i * 45);
  }
}
