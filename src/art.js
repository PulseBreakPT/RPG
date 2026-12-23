// Adversários em volumes isométricos, na mesma linguagem das ilustrações do Cais.
const U = 40, C = Math.cos(Math.PI / 6) * U, S = U / 2;
const at = (x, y, z) => [(x - y) * C, (x + y) * S - z * U];
const path = (pts, fill) => `<path fill="${fill}" d="M${pts.map(p => p.map(n => n.toFixed(1)).join(" ")).join("L")}Z"/>`;
const tones = {
  yellow: ["#ffe04a", "#f3bd00", "#cf9500"], red: ["#e8304a", "#b50d29", "#8d0a20"],
  paper: ["#ffffff", "#ddd5d2", "#b9afad"], carbon: ["#6d6265", "#4b4245", "#393133"], steel: ["#8ea3af", "#5d727e", "#465862"],
};
const face = (a, b, z1, z2, x) => [at(x, a, z2), at(x, b, z2), at(x, b, z1), at(x, a, z1)];
function box(x, y, z, w, d, h, tone) {
  const [t, l, r] = tones[tone], u = z + h;
  return path([at(x, y, u), at(x + w, y, u), at(x + w, y + d, u), at(x, y + d, u)], t)
    + path([at(x, y + d, u), at(x + w, y + d, u), at(x + w, y + d, z), at(x, y + d, z)], l)
    + path([at(x + w, y, u), at(x + w, y + d, u), at(x + w, y + d, z), at(x + w, y, z)], r);
}
// Visor na face esquerda (a que olha para quem joga).
const visor = (x1, x2, y, z1, z2, fill) => path([at(x1, y, z2), at(x2, y, z2), at(x2, y, z1), at(x1, y, z1)], fill);
const glow = "#ffda08", alarm = "#ff5a6e";

const ART = {
  drone: () => box(-.2, -.2, 1.7, .4, .4, .25, "carbon") + box(-1, -.5, 1.9, 2, 1.2, .55, "steel") + visor(-.7, .7, .7, 2.05, 2.28, glow)
    + box(-1.5, -.9, 2.45, .9, .5, .12, "paper") + box(.7, -.9, 2.45, .9, .5, .12, "paper") + box(-1.5, .5, 2.45, .9, .5, .12, "red") + box(.7, .5, 2.45, .9, .5, .12, "red"),
  vigia: () => box(-.8, -.4, 0, .6, .8, .9, "carbon") + box(.2, -.4, 0, .6, .8, .9, "carbon") + box(-1, -.6, .9, 2, 1.2, 1.4, "paper")
    + visor(-1, 1, .6, 1.45, 1.65, "#c7102e") + box(-.55, -.45, 2.3, 1.1, .9, .75, "steel") + visor(-.4, .4, .45, 2.6, 2.8, glow) + box(-1.5, .5, .5, 1.5, .25, 1.6, "red") + visor(-1.3, -.2, .75, 1.15, 1.35, "#fff"),
  sombra: () => box(-.7, -.5, 0, 1.4, 1, .5, "carbon") + box(-.55, -.4, .5, 1.1, .8, 1.5, "carbon") + box(-1, -.3, 1.1, .4, .6, 1, "steel") + box(.6, -.3, 1.1, .4, .6, 1, "steel")
    + box(-.65, -.5, 2, 1.3, 1, .85, "carbon") + visor(-.45, -.1, .5, 2.3, 2.5, alarm) + visor(.1, .45, .5, 2.3, 2.5, alarm) + visor(-.12, .12, .4, .8, 1.8, "#c7102e"),
  estivador: () => box(-1.2, -.7, 0, .9, 1.4, .45, "carbon") + box(.3, -.7, 0, .9, 1.4, .45, "carbon") + box(-1.1, -.7, .45, 2.2, 1.4, 1.5, "yellow")
    + visor(-1.1, 1.1, .7, .55, .75, "#1f1b1c") + box(-.5, -.5, 1.95, 1, 1, .65, "carbon") + visor(-.35, .35, .5, 2.2, 2.4, glow)
    + box(-1.7, -.2, .9, .5, 1.6, .5, "carbon") + box(1.2, -.2, .9, .5, 1.6, .5, "carbon") + box(-1.75, 1.4, .7, .6, .3, .9, "paper") + box(1.15, 1.4, .7, .6, .3, .9, "paper"),
  contramestre: () => box(-1.2, -.7, 0, .9, 1.4, 1, "carbon") + box(.3, -.7, 0, .9, 1.4, 1, "carbon") + box(-1.4, -.9, 1, 2.8, 1.8, 1.7, "red")
    + visor(-1.4, 1.4, .9, 1.15, 1.35, glow) + visor(-.4, .4, .9, 1.65, 2.25, "#1f1b1c") + visor(-.25, .25, .9, 1.8, 2.1, glow)
    + box(-1.9, -.7, 1.7, .7, 1.4, 1.2, "carbon") + box(1.2, -.7, 1.7, .7, 1.4, 1.2, "carbon") + box(-.75, -.6, 2.7, 1.5, 1.2, .85, "paper") + visor(-.55, .55, .6, 3, 3.25, "#c7102e") + box(-.9, -.75, 3.55, 1.8, 1.5, .25, "carbon") + box(-.6, -.5, 3.8, 1.2, 1, .3, "yellow"),
};
export function foeArt(kind) {
  const f = [at(-2.2, -2.2, 0), at(2.2, -2.2, 0), at(2.2, 2.2, 0), at(-2.2, 2.2, 0)].map(p => p.map(n => n.toFixed(1)).join(",")).join(" ");
  return `<svg class="foe-art" viewBox="-160 -170 320 262" aria-hidden="true"><polygon points="${f}" fill="none" stroke="#ffda08" stroke-width="2.5" stroke-dasharray="12 9"/>
    <ellipse cy="8" rx="78" ry="36" fill="#000" opacity=".35"/><g class="bob" stroke-linejoin="round">${ART[kind]()}</g></svg>`;
}
