// A luz da cena: um projetor no nevoeiro e na chuva, desenhado em tempo real. Não há imagens.
// O jogo só diz como quer a luz; daqui sai a passagem suave de um estado para o outro.
const FRAG = `precision highp float;
uniform vec2 r; uniform float t; uniform vec3 c; uniform vec4 p; uniform vec3 q; uniform float a;
float h(vec2 v){ v=fract(v*vec2(123.34,456.21)); v+=dot(v,v+45.32); return fract(v.x*v.y); }
float n(vec2 v){ vec2 i=floor(v),f=fract(v); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 v){ float s=0.,k=.5; for(int i=0;i<4;i++){ s+=k*n(v); v=v*2.03+vec2(7.1,3.7); k*=.5; } return s; }
void main(){
  vec2 u=gl_FragCoord.xy/r; float w=r.x/r.y; vec2 m=vec2(u.x*w,u.y), l=vec2(p.x*w,p.y), d=m-l; float o=length(d);
  // Feixe: aberto para baixo, a perder força com a distância; p.w é a inclinação, q.x a abertura.
  float ang=atan(d.x,-d.y)-p.w, beam=smoothstep(q.x,q.x*.12,abs(ang))*exp(-o*1.15);
  vec2 f=m*1.9+vec2(t*.035,-t*.012); float fog=fbm(f+fbm(m*2.6-vec2(t*.02,0.))*1.4), low=smoothstep(.62,0.,u.y)*fbm(m*vec2(1.3,3.2)+vec2(-t*.05,0.));
  float g=p.z*(beam*(.3+1.15*fog*fog)+.055/(o*o+.045)*(.35+.65*fog)+low*.2*exp(-abs(d.x)*1.2));
  // Chuva: só se vê onde há luz.
  float rain=0.; for(int i=0;i<2;i++){ float z=52.+float(i)*46.; vec2 b=vec2(m.x*z+m.y*z*.05,m.y*(3.1+float(i)*1.2)+t*(4.6+float(i)*1.9)); float id=h(vec2(floor(b.x),float(i))); b.y+=id*17.; vec2 e=fract(b); rain+=step(.74,id)*smoothstep(.5,.0,abs(e.x-.5)*2.4)*smoothstep(.0,.5,e.y)*smoothstep(1.,.5,e.y); }
  g+=rain*q.y*(p.z*(beam*.55+.022/(o*o+.12))+.006);
  vec3 col=vec3(.009,.007,.008)+c*g*a+vec3(.013,.014,.018)*fog*(1.-u.y*.6);
  col*=1.-1.7*dot(u-.5,u-.5); col=col*col*(1.6-col*.5)+col*.34; col=col/(1.+col*.6);
  gl_FragColor=vec4(col+(h(gl_FragCoord.xy+fract(t))-.5)*.009,1.);
}`;
const calm = matchMedia("(prefers-reduced-motion:reduce)");
// x e y são a posição do projetor na janela (0 a 1, y para cima); power é a força; lean a inclinação; open a abertura.
const now = { x: .5, y: 1.12, power: 0, lean: 0, open: .6, rain: 1, r: 1, g: .72, b: .3, wound: 0 }, want = { ...now };
let draw = null, flash = 0, aim = 0, aimed = 0;

export function light(next) { Object.assign(want, next); if (draw && calm.matches) { Object.assign(now, want); draw(0); } }
// Um clarão curto: serve para os golpes.
export function flare(n) { if (!calm.matches) flash = Math.max(flash, n); }

export function start(canvas) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) return; // sem WebGL fica o fundo escuro da folha de estilos
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }, prog = gl.createProgram();
  gl.attachShader(prog, make(gl.VERTEX_SHADER, "attribute vec2 v; void main(){ gl_Position=vec4(v,0.,1.); }")); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(gl.getAttribLocation(prog, "v"), 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries("rtcpqa".split("").map(k => [k, gl.getUniformLocation(prog, k)]));
  // O nevoeiro é macio: chega desenhá-lo a menos de metade do tamanho.
  const size = () => { const k = Math.min(.5, 720 / innerWidth); canvas.width = Math.max(1, innerWidth * k); canvas.height = Math.max(1, innerHeight * k); gl.viewport(0, 0, canvas.width, canvas.height); };
  draw = time => {
    // Ferido, a luz falha.
    const s = time / 1000, fail = now.wound * (.5 + .5 * Math.sin(s * 2.1)) * (Math.sin(s * 23) * Math.sin(s * 7.3) > .55 ? .75 : .18);
    gl.uniform2f(at.r, canvas.width, canvas.height); gl.uniform1f(at.t, s % 600); gl.uniform3f(at.c, now.r, now.g, now.b);
    gl.uniform4f(at.p, now.x + aimed * .03, now.y, now.power * (1 + flash * 1.6), now.lean - aimed * .11 + Math.sin(s * .23) * .035); gl.uniform3f(at.q, now.open, now.rain, 0); gl.uniform1f(at.a, 1 - fail);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  addEventListener("resize", () => { size(); if (calm.matches) draw(0); }); size();
  if (calm.matches) { Object.assign(now, want); return draw(0); }
  // O feixe inclina-se um pouco para onde apontas.
  addEventListener("pointermove", e => { if (e.pointerType === "mouse") aim = .5 - e.clientX / innerWidth; }, { passive: true });
  let last = 0;
  requestAnimationFrame(function loop(time) {
    requestAnimationFrame(loop);
    if (time - last < 30) return; // cerca de 30 imagens por segundo, como no cinema e sem gastar bateria
    const step = Math.min(.1, (time - last) / 1000), ease = 1 - Math.exp(-step * 3.2);
    last = time; flash *= Math.exp(-step * 6);
    for (const k in now) now[k] += (want[k] - now[k]) * ease;
    aimed += (aim - aimed) * ease * .6;
    draw(time);
  });
}
