// Terminal: dedução pura. Quatro dígitos diferentes, de 1 a 6.
import { rng } from "./rng.js";
const all = [];
for (let n = 1111; n <= 6666; n++) { const s = String(n); if (/^[1-6]{4}$/.test(s) && new Set(s).size === 4) all.push(s); }

export function newPuzzle(seed, tries) { return { code: rng(seed).pick(all), tries, guesses: [], done: null }; }
export function check(code, guess) {
  let exact = 0, near = 0;
  [...guess].forEach((c, i) => { if (code[i] === c) exact++; else if (code.includes(c)) near++; });
  return { exact, near };
}
export const candidates = p => all.filter(c => p.guesses.every(g => { const r = check(c, g.guess); return r.exact === g.exact && r.near === g.near; }));
export function guess(p, value) {
  if (p.done || !all.includes(value) || p.guesses.some(g => g.guess === value)) return p;
  const guesses = [...p.guesses, { guess: value, ...check(p.code, value) }];
  return { ...p, guesses, done: value === p.code ? "win" : guesses.length >= p.tries ? "loss" : null };
}
