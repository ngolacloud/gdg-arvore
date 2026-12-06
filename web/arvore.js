// arvore.js — a árvore de Natal dos pedidos, desenhada num <canvas>.
//
// - O PINHEIRO cresce com o total de pedidos: começa pequeno e chega à altura
//   toda por volta dos 100 mil.
// - Ao centro, a fita com «GDG-Luanda (Delonix)» e o total.
// - Cada POD é um festão de luzes na sua cor. As luzes correm mais depressa
//   quanto mais o pod serve. Um pod a drenar pisca, um pod perdido apaga-se, e
//   um pod que sai deixa cair o festão. Escalar horizontalmente vê-se assim:
//   cada pod novo acende um festão novo.
// - Cada ORIGEM (o IP de quem pede) é uma bola pendurada. O tamanho segue a raiz
//   dos pedidos, por isso o IP que mais pede cresce mais depressa. As cores da
//   bola são as dos pods que o serviram, em fatias.
// - Cada grupo de pedidos é uma faísca que vai da bola ao festão do pod que o
//   serviu.
// - A estrela pulsa com os pedidos por segundo. Neva sempre.
// - Na fase do Pai Natal, o trenó atravessa o céu e larga presentes para a
//   plateia (ver natal.js).
//
// Sem dependências: Canvas 2D puro e um ciclo requestAnimationFrame. Os valores
// visíveis seguem os reais com uma suavização exponencial.

import { PaiNatal } from "./natal.js";

// ------------------------------------------------------------------ as cores

/** As cores dos pods: vivas sobre o verde escuro do pinheiro. */
const PALETA = [
  "#ff4d4d", "#ffd23f", "#4fc3f7", "#ff8af0", "#7cff6b",
  "#ff9f1a", "#b388ff", "#ffffff", "#40e0d0", "#ff6f91",
];
const corPorPod = new Map();

/** A cor de um pod, estável enquanto o pod existir. */
export function corDoPod(pod) {
  let cor = corPorPod.get(pod);
  if (!cor) {
    const usadas = new Set(corPorPod.values());
    cor = PALETA.find((c) => !usadas.has(c)) ?? PALETA[corPorPod.size % PALETA.length];
    corPorPod.set(pod, cor);
  }
  return cor;
}

/** Devolve a cor de um pod que saiu, para o próximo pod a poder usar. */
export function libertarCor(pod) {
  corPorPod.delete(pod);
}

/** O nome curto de um pod: o sufixo aleatório do Kubernetes (`arvore-6d4f-x7k2p` → `x7k2p`). */
export function nomeCurto(pod) {
  const partes = pod.split("-");
  return partes.length >= 3 ? partes[partes.length - 1] : pod;
}

/** Um número à portuguesa (1.234). */
export const fmtN = (n) => Math.round(n).toLocaleString("pt-PT");

// ---------------------------------------------------------------- utilidades

const TAU = Math.PI * 2;
/** Aproxima `atual` de `alvo` com uma constante de tempo em segundos. */
const suavizar = (atual, alvo, dt, tau) => atual + (alvo - atual) * (1 - Math.exp(-dt / tau));
/** Um gerador pseudo-aleatório com semente (mulberry32). */
export function semente(s) {
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Um ponto de uma curva de Bézier quadrática. */
function bezier(p0, c, p1, t) {
  const u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]];
}

const sprites = new Map();
/** Um brilho radial pré-desenhado numa cor (um gradiente por luz custaria caro). */
export function brilho(cor) {
  let s = sprites.get(cor);
  if (!s) {
    s = document.createElement("canvas");
    s.width = s.height = 64;
    const g = s.getContext("2d");
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.12, cor);
    grad.addColorStop(0.35, cor + "aa");
    grad.addColorStop(1, cor + "00");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    sprites.set(cor, s);
  }
  return s;
}

// ------------------------------------------------------------ a silhueta

/** Os andares do pinheiro, em fracções da altura: [topo, base]. */
const ANDARES = [
  [0.0, 0.24],
  [0.1, 0.38],
  [0.22, 0.53],
  [0.36, 0.68],
  [0.5, 0.83],
  [0.64, 0.97],
];
/** A meia largura do pinheiro (em fracções da largura) a uma fracção `v` da
 *  altura (0 = ponta, 1 = base). */
const meiaLargura = (v) => 0.5 * Math.pow(Math.max(0, v), 0.92);
/** Onde fica a fita do nome, em fracção da altura. */
const FITA_V = 0.555;
/** A largura do pinheiro em fracção da altura. */
const PROPORCAO = 0.84;

/** Desenha o pinheiro (andares, agulhas, neve nas orlas, tronco) num canvas à parte. */
function pintarPinheiro(alt, dpr) {
  const larg = alt * PROPORCAO;
  const pad = 16;
  const c = document.createElement("canvas");
  c.width = Math.ceil((larg + pad * 2) * dpr);
  c.height = Math.ceil((alt * 1.08 + pad * 2) * dpr);
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  const cx = larg / 2 + pad;
  const y0 = pad;
  const aleatorio = semente(7);

  // O tronco.
  const tronco = g.createLinearGradient(cx - alt * 0.05, 0, cx + alt * 0.05, 0);
  tronco.addColorStop(0, "#3b2314");
  tronco.addColorStop(0.5, "#6d4326");
  tronco.addColorStop(1, "#2e1b0f");
  g.fillStyle = tronco;
  g.fillRect(cx - alt * 0.045, y0 + alt * 0.9, alt * 0.09, alt * 0.16);

  const orla = (w, yb, recortes) => {
    for (let k = recortes; k > 0; k--) {
      const x1 = cx - w + (2 * w * (k - 1)) / recortes;
      const xm = (x1 + cx - w + (2 * w * k) / recortes) / 2;
      g.quadraticCurveTo(xm, yb + alt * 0.028, x1, yb);
    }
  };

  ANDARES.forEach(([a, b], i) => {
    const ya = y0 + a * alt;
    const yb = y0 + b * alt;
    const w = meiaLargura(b) * larg * 1.02;
    const recortes = 5 + i;
    // O andar: um triângulo de lados curvos com a orla em festões.
    g.beginPath();
    g.moveTo(cx, ya);
    g.quadraticCurveTo(cx + w * 0.35, ya + (yb - ya) * 0.55, cx + w, yb);
    orla(w, yb, recortes);
    g.quadraticCurveTo(cx - w * 0.35, ya + (yb - ya) * 0.55, cx, ya);
    g.closePath();
    const verde = g.createLinearGradient(cx - w, ya, cx + w, yb);
    verde.addColorStop(0, "#1f7a43");
    verde.addColorStop(0.45, "#145c32");
    verde.addColorStop(1, "#0a3b20");
    g.fillStyle = verde;
    g.fill();
    // A sombra do andar de cima.
    const sombra = g.createLinearGradient(0, ya, 0, ya + (yb - ya) * 0.35);
    sombra.addColorStop(0, "rgba(0,0,0,0.35)");
    sombra.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = sombra;
    g.fill();

    // As agulhas: traços curtos, mais claros do lado da luz.
    g.save();
    g.clip();
    g.lineCap = "round";
    const n = Math.round(260 * (b - a) * (1 + i * 0.3));
    for (let k = 0; k < n; k++) {
      const v = aleatorio();
      const y = ya + (yb - ya) * v;
      const meia = w * (0.15 + 0.85 * v);
      const x = cx + (aleatorio() * 2 - 1) * meia;
      const luz = (cx - x) / (w || 1);
      g.strokeStyle = luz > 0.1 ? `rgba(120,200,120,${0.18 + 0.2 * luz})` : `rgba(10,40,20,${0.3 + 0.2 * aleatorio()})`;
      g.lineWidth = 1.2;
      const ang = Math.PI / 2 + (x < cx ? 0.6 : -0.6) + (aleatorio() - 0.5) * 0.5;
      const len = alt * (0.012 + 0.02 * aleatorio());
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      g.stroke();
    }
    g.restore();

    // A neve na orla.
    g.strokeStyle = "rgba(240,248,255,0.85)";
    g.lineWidth = alt * 0.008;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(cx + w, yb);
    orla(w, yb, recortes);
    g.stroke();
  });
  return { canvas: c, larg, alt, pad, dpr };
}

/** Os lugares das bolas, em coordenadas do pinheiro: u ∈ [-1, 1] da meia
 *  largura, v ∈ [0, 1] da altura. Os primeiros ficam em baixo ao centro, onde
 *  cabe uma bola grande. */
function lugaresDasBolas(n) {
  const aleatorio = semente(2026);
  const lugares = [];
  let dmin = 0.085;
  let tentativas = 0;
  while (lugares.length < n && tentativas < 20000) {
    tentativas++;
    if (tentativas % 2000 === 0) dmin *= 0.85;
    const v = 0.16 + 0.8 * Math.sqrt(aleatorio());
    if (Math.abs(v - FITA_V) < 0.06) continue;
    const u = (aleatorio() * 2 - 1) * 0.8;
    const x = u * meiaLargura(v) * PROPORCAO;
    if (lugares.every((l) => Math.hypot(l.x - x, l.v - v) > dmin)) lugares.push({ u, v, x });
  }
  lugares.sort((a, b) => Math.hypot(a.x, (a.v - 0.8) * 0.8) - Math.hypot(b.x, (b.v - 0.8) * 0.8));
  return lugares;
}
const LUGARES = lugaresDasBolas(64);

/** As alturas dos festões, por lugar (o 1.º pod a meio, os seguintes alternam). */
const FESTOES_V = [0.47, 0.66, 0.31, 0.8, 0.39, 0.74, 0.22, 0.89, 0.6, 0.93];

// ------------------------------------------------------------------ a árvore

/** O máximo de faíscas vivas. */
const MAX_FAISCAS = 1400;
/** O tempo de uma faísca da bola ao festão, em ms. */
const VIAGEM_MS = 1100;

export class Arvore {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    /** IP → {nome, ordem, lugar, ramos: Map<pod, {total, d, saindo}>, d, r, calor, geo} */
    this.origens = new Map();
    /** pod → o último PodVista */
    this.pods = new Map();
    /** pod → {lugar, cair (s desde que saiu, ou null), ritmo, fase, nasce} */
    this.festoes = new Map();
    /** IP → a OrigemVista da plateia (operadora, aparelhos) */
    this.plateia = new Map();
    /** IP → nome do pod `cliente` */
    this.nomes = new Map();
    this.faiscas = [];
    this.rps = 0;
    this.rpsSuave = 0;
    this.total = 0;
    this.totalSuave = 0;
    this.ordem = 0;
    this.escala = 0.5;
    this.palco = { fase: "espera", decorrido_s: 0, pai_natal_s: 30 };
    this.faseDesde = performance.now();
    this.paiNatal = new PaiNatal();
    this.antes = performance.now();
    this.largura = 0;
    this.altura = 0;
    this.pinheiro = null;
    const neve = semente(11);
    this.flocos = Array.from({ length: 170 }, () => ({ x: neve(), y: neve(), r: 0.6 + neve() * 2.2, v: 0.02 + neve() * 0.05, f: neve() * TAU }));
    this.estrelas = Array.from({ length: 90 }, () => ({ x: neve(), y: neve() * 0.75, r: 0.4 + neve() * 1.2, f: neve() * TAU }));
    const prendas = semente(5);
    this.prendas = Array.from({ length: 14 }, (_, i) => ({
      x: (i % 2 ? 1 : -1) * (0.12 + 0.5 * prendas()),
      w: 0.07 + 0.06 * prendas(),
      h: 0.05 + 0.05 * prendas(),
      cor: ["#d62828", "#1d4ed8", "#f2c14e", "#7b2cbf", "#2a9d8f", "#e76f51"][i % 6],
      fita: ["#f2c14e", "#ffffff", "#d62828"][i % 3],
    }));
    new ResizeObserver(() => this.medir()).observe(canvas);
    this.medir();
    const ciclo = (agora) => {
      this.desenhar(agora);
      requestAnimationFrame(ciclo);
    };
    requestAnimationFrame(ciclo);
  }

  medir() {
    const dpr = window.devicePixelRatio || 1;
    const r = this.canvas.getBoundingClientRect();
    this.largura = r.width;
    this.altura = r.height;
    this.canvas.width = Math.max(1, Math.round(r.width * dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // O pinheiro é pintado uma vez por tamanho, à altura toda; cresce por escala.
    const alt = Math.max(100, Math.min(this.altura * 0.8, (this.largura * 0.6) / PROPORCAO));
    if (!this.pinheiro || Math.abs(this.pinheiro.alt - alt) > 4 || this.pinheiro.dpr !== dpr) {
      this.pinheiro = pintarPinheiro(alt, dpr);
    }
  }

  origem(nome) {
    let o = this.origens.get(nome);
    if (!o) {
      const ocupados = new Set([...this.origens.values()].map((x) => x.lugar));
      let lugar = 0;
      while (ocupados.has(lugar) && lugar < LUGARES.length) lugar++;
      o = { nome, ordem: this.ordem++, lugar: lugar % LUGARES.length, ramos: new Map(), d: 0, r: 0, calor: 0, geo: null };
      this.origens.set(nome, o);
    }
    return o;
  }

  ramo(o, pod) {
    let r = o.ramos.get(pod);
    if (!r) {
      r = { total: 0, d: 0, saindo: false };
      o.ramos.set(pod, r);
    }
    return r;
  }

  festao(pod) {
    let f = this.festoes.get(pod);
    if (!f) {
      const ocupados = new Set([...this.festoes.values()].filter((x) => x.cair == null).map((x) => x.lugar));
      let lugar = 0;
      while (ocupados.has(lugar)) lugar++;
      f = { lugar, cair: null, ritmo: 0, fase: Math.random() * TAU, nasce: performance.now() };
      this.festoes.set(pod, f);
    }
    return f;
  }

  /** A árvore inteira, ao ligar (ou religar) ao painel. */
  inicio(arvore) {
    for (const o of this.origens.values()) for (const r of o.ramos.values()) r.total = 0;
    for (const f of arvore) {
      const r = this.ramo(this.origem(f.origem), f.pod);
      r.total = f.n;
      r.saindo = false;
    }
    this.total = arvore.reduce((s, f) => s + f.n, 0);
  }

  /** Um quadro do painel. */
  quadro(q) {
    const vivos = new Set(q.pods.map((p) => p.pod));
    for (const p of q.pods) {
      corDoPod(p.pod);
      this.pods.set(p.pod, p);
      this.festao(p.pod).cair = null;
    }
    for (const nome of [...this.pods.keys()]) {
      if (vivos.has(nome)) continue;
      this.pods.delete(nome);
      const f = this.festoes.get(nome);
      if (f && f.cair == null) f.cair = 0;
      for (const o of this.origens.values()) {
        const r = o.ramos.get(nome);
        if (r) r.saindo = true;
      }
      setTimeout(() => {
        if (!this.pods.has(nome)) libertarCor(nome);
      }, 4000);
    }
    this.rps = q.pods.reduce((s, p) => s + p.rps, 0);
    this.nomes = new Map((q.gerador?.clientes ?? []).map((c) => [c.ip, c.nome]));
    this.total = q.total;
    for (const o of q.plateia?.publico?.origens ?? []) this.plateia.set(o.ip, o);

    const palco = q.plateia?.palco;
    if (palco) {
      if (palco.fase !== this.palco.fase) {
        this.faseDesde = performance.now() - palco.decorrido_s * 1000;
        if (palco.fase === "pai-natal") this.paiNatal.reiniciar();
      }
      this.palco = palco;
    }

    // Uma faísca por grupo de pedidos: com muita carga, cada uma vale mais.
    const n = q.fluxos.reduce((s, f) => s + f.n, 0);
    const porFaisca = Math.max(1, n / 160);
    const agora = performance.now();
    for (const f of q.fluxos) {
      const o = this.origem(f.origem);
      const r = this.ramo(o, f.pod);
      r.total += f.n;
      r.saindo = false;
      o.calor += f.n;
      let k = Math.min(30, Math.round(f.n / porFaisca) || 1);
      while (k-- > 0 && this.faiscas.length < MAX_FAISCAS) {
        this.faiscas.push({
          origem: o,
          pod: f.pod,
          nasce: agora + Math.random() * 500,
          dur: VIAGEM_MS * (0.8 + Math.random() * 0.4),
          lado: Math.random() * 2 - 1,
        });
      }
    }
  }

  /** Esquece as bolas (o botão «limpar»). */
  limpar() {
    this.origens.clear();
    this.plateia.clear();
    this.faiscas = [];
    this.total = 0;
    this.totalSuave = 0;
    this.ordem = 0;
  }

  // -------------------------------------------------------------- desenhar

  desenhar(agora) {
    const dt = Math.min(0.1, (agora - this.antes) / 1000);
    this.antes = agora;
    const { ctx, largura: W, altura: H } = this;
    if (W < 10 || H < 10 || !this.pinheiro) return;
    const t = agora / 1000;
    this.rpsSuave = suavizar(this.rpsSuave, this.rps, dt, 0.6);
    this.totalSuave = suavizar(this.totalSuave, this.total, dt, 0.4);
    // A suavização nunca chega ao alvo; perto dele, o número certo.
    if (Math.abs(this.total - this.totalSuave) < 8) this.totalSuave = this.total;
    // O pinheiro cresce com o total: metade da altura no início, a altura toda
    // por volta dos 100 mil pedidos.
    const alvoEscala = 0.5 + 0.5 * Math.min(1, Math.log10(1 + this.total) / 5);
    this.escala = suavizar(this.escala, alvoEscala, dt, 1.2);

    // A geometria de agora.
    const P = this.pinheiro;
    const s = this.escala;
    const alt = P.alt * s;
    const larg = P.larg * s;
    const cx = W / 2;
    const chao = H * 0.94;
    const topo = chao - alt * 1.04;
    const base = topo + alt;
    const ponto = (u, v) => [cx + u * meiaLargura(v) * larg, topo + v * (base - topo)];

    this.fundo(ctx, W, H, t, chao);

    // O pinheiro, a crescer a partir do chão.
    ctx.drawImage(P.canvas, cx - (P.larg / 2 + P.pad) * s, topo - P.pad * s, (P.canvas.width / P.dpr) * s, (P.canvas.height / P.dpr) * s);
    this.desenharPrendas(ctx, cx, chao, larg);

    // --- os festões
    const maxRps = Math.max(1, ...[...this.pods.values()].map((p) => p.rps));
    const geoFestao = new Map();
    // As etiquetas dos pods desenham-se no fim, depois dos cartões dos IPs, para
    // poderem fugir deles (ver desenharEtiquetasPods).
    const etiquetas = [];
    for (const [pod, f] of [...this.festoes.entries()]) {
      const p = this.pods.get(pod);
      if (f.cair != null) {
        f.cair += dt;
        if (f.cair > 2.2) {
          this.festoes.delete(pod);
          continue;
        }
      }
      f.ritmo = suavizar(f.ritmo, p ? p.rps / maxRps : 0, dt, 0.5);
      f.fase += (1.5 + 9 * f.ritmo) * dt;
      const v = FESTOES_V[f.lugar % FESTOES_V.length];
      const inclina = (f.lugar % 2 ? 1 : -1) * 0.035;
      const queda = f.cair != null ? 0.5 * 900 * f.cair * f.cair : 0;
      const pe = ponto(-0.96, v - inclina);
      const pd = ponto(0.96, v + inclina);
      pe[1] += queda;
      pd[1] += queda * 1.15;
      const ctrl = [(pe[0] + pd[0]) / 2, (pe[1] + pd[1]) / 2 + alt * 0.06 + queda * 0.2];
      geoFestao.set(pod, { pe, ctrl, pd });
      this.desenharFestao(ctx, pod, f, p, pe, ctrl, pd, t, etiquetas);
    }

    // --- as bolas
    let maior = 1;
    const bolas = [];
    for (const o of this.origens.values()) {
      let soma = 0;
      for (const [pod, r] of o.ramos) {
        r.d = suavizar(r.d, r.saindo ? 0 : r.total, dt, r.saindo ? 0.8 : 0.5);
        if (r.saindo && r.d < 0.5) o.ramos.delete(pod);
        else soma += r.d;
      }
      o.d = soma;
      o.calor *= Math.exp(-dt / 1.0);
      maior = Math.max(maior, soma);
      if (o.ramos.size > 0) bolas.push(o);
    }
    const rMax = Math.max(14, alt * 0.055);
    for (const o of bolas) {
      const l = LUGARES[o.lugar];
      const [x, y] = ponto(l.u, l.v);
      // O tamanho segue a raiz dos pedidos: quem mais pede cresce mais depressa.
      const alvo = 4 + rMax * Math.sqrt(o.d / maior);
      o.r = suavizar(o.r, Math.min(alvo, meiaLargura(l.v) * larg * 0.5), dt, 0.4);
      const balanco = Math.sin(t * 1.3 + o.ordem) * 6;
      o.geo = { x: x + balanco, y: y + 10, ancora: [x, y - 6] };
    }
    // As grandes por trás, as pequenas à frente.
    bolas.sort((a, b) => b.r - a.r);
    for (const o of bolas) this.desenharBola(ctx, o, t);

    // --- as faíscas: da bola ao festão do pod que serviu
    ctx.globalCompositeOperation = "lighter";
    const vivas = [];
    for (const fa of this.faiscas) {
      const u = (agora - fa.nasce) / fa.dur;
      if (u < 0) {
        vivas.push(fa);
        continue;
      }
      const g = geoFestao.get(fa.pod);
      if (u >= 1 || !g || !fa.origem.geo) continue;
      vivas.push(fa);
      const o = fa.origem.geo;
      // O ponto do festão mais perto da bola, na horizontal.
      const tf = Math.min(1, Math.max(0, (o.x - g.pe[0]) / (g.pd[0] - g.pe[0] || 1) + fa.lado * 0.12));
      const alvo = bezier(g.pe, g.ctrl, g.pd, tf);
      const meio = [(o.x + alvo[0]) / 2 + fa.lado * 40, Math.min(o.y, alvo[1]) - 30];
      const [x, y] = bezier([o.x, o.y], meio, alvo, u);
      const sz = 9 + 5 * Math.sin(u * Math.PI);
      ctx.globalAlpha = 0.9;
      ctx.drawImage(brilho(corDoPod(fa.pod)), x - sz / 2, y - sz / 2, sz, sz);
    }
    this.faiscas = vivas;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    // --- a estrela, a fita e os nomes
    this.desenharEstrela(ctx, cx, topo + alt * 0.005, alt, t);
    this.desenharFita(ctx, ponto(0, FITA_V), larg, alt);
    const cartoes = this.desenharNomes(ctx, bolas, cx, larg, W, H);
    this.desenharEtiquetasPods(ctx, etiquetas, cartoes);

    // --- a neve à frente de tudo
    this.desenharNeve(ctx, W, H, dt, t);

    // --- o Pai Natal
    if (this.palco.fase === "pai-natal") {
      const decorrido = (agora - this.faseDesde) / 1000;
      const destinos = bolas
        .slice()
        .sort((a, b) => b.d - a.d)
        .slice(0, 12)
        .map((o) => this.rotulo(o.nome).curto);
      this.paiNatal.desenhar(ctx, W, H, decorrido, this.palco.pai_natal_s || 30, dt, destinos);
    }
  }

  fundo(ctx, W, H, t, chao) {
    const ceu = ctx.createLinearGradient(0, 0, 0, H);
    ceu.addColorStop(0, "#030617");
    ceu.addColorStop(0.6, "#0b1838");
    ceu.addColorStop(1, "#13284f");
    ctx.fillStyle = ceu;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#dfe8ff";
    for (const e of this.estrelas) {
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.5 + e.f);
      ctx.beginPath();
      ctx.arc(e.x * W, e.y * H, e.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // A lua, discreta, num canto.
    const lx = W * 0.88;
    const ly = H * 0.13;
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.3;
    ctx.drawImage(brilho("#9fb8ff"), lx - 90, ly - 90, 180, 180);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#e9eefc";
    ctx.beginPath();
    ctx.arc(lx, ly, 22, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#06102a";
    ctx.beginPath();
    ctx.arc(lx + 9, ly - 5, 20, 0, TAU);
    ctx.fill();
    // O chão nevado.
    const neve = ctx.createLinearGradient(0, chao - 30, 0, H);
    neve.addColorStop(0, "#dfe9f5");
    neve.addColorStop(1, "#9fb4cf");
    ctx.fillStyle = neve;
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, chao + 6);
    for (let x = 0; x < W; x += W / 8) {
      ctx.quadraticCurveTo(x + W / 16, chao - 10 + 8 * Math.sin(x * 0.01), x + W / 8, chao + 4);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }

  desenharPrendas(ctx, cx, chao, larg) {
    // Mais prendas à medida que os pedidos sobem (uma por duplicação a partir de 50).
    const n = Math.min(this.prendas.length, Math.floor(Math.log2(1 + this.total / 50)));
    const ordem = this.prendas.slice(0, n).sort((a, b) => b.h - a.h);
    for (const p of ordem) {
      const w = p.w * larg;
      const h = p.h * larg;
      const x = cx + p.x * larg * 0.75 - w / 2;
      const y = chao + 4 - h;
      ctx.fillStyle = p.cor;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.fillRect(x + w * 0.65, y, w * 0.35, h);
      ctx.fillStyle = p.fita;
      ctx.fillRect(x + w * 0.45, y, w * 0.1, h);
      ctx.fillRect(x, y + h * 0.4, w, h * 0.12);
      ctx.beginPath();
      ctx.ellipse(x + w * 0.38, y - 2, w * 0.12, h * 0.12, -0.5, 0, TAU);
      ctx.ellipse(x + w * 0.62, y - 2, w * 0.12, h * 0.12, 0.5, 0, TAU);
      ctx.fill();
    }
  }

  desenharFestao(ctx, pod, f, p, pe, ctrl, pd, t, etiquetas) {
    const estado = f.cair != null ? "saindo" : p?.estado ?? "vivo";
    const cor = corDoPod(pod);
    let alfa = f.cair != null ? Math.max(0, 1 - f.cair / 2.2) : Math.min(1, (performance.now() - f.nasce) / 800);
    // O fio.
    ctx.globalAlpha = alfa * 0.7;
    ctx.strokeStyle = "#0d2a17";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pe[0], pe[1]);
    ctx.quadraticCurveTo(ctrl[0], ctrl[1], pd[0], pd[1]);
    ctx.stroke();
    // As luzes: uma onda que corre ao ritmo do pod.
    const n = Math.max(8, Math.round(Math.hypot(pd[0] - pe[0], pd[1] - pe[1]) / 20));
    if (estado === "a-drenar") alfa *= Math.sin(t * 9) > 0 ? 1 : 0.15;
    const apagado = estado === "perdido" || estado === "saindo";
    const lampadas = [];
    for (let i = 0; i <= n; i++) {
      const [x, y] = bezier(pe, ctrl, pd, i / n);
      const onda = 0.5 + 0.5 * Math.sin(f.fase - i * 0.9);
      const luz = apagado ? 0.12 : 0.3 + 0.7 * onda * (0.35 + 0.65 * Math.min(1, f.ritmo * 1.5 + 0.15));
      lampadas.push([x, y, luz]);
    }
    ctx.globalCompositeOperation = "lighter";
    const halo = brilho(apagado ? "#6b7280" : cor);
    for (const [x, y, luz] of lampadas) {
      const sz = 10 + 16 * luz;
      ctx.globalAlpha = alfa * luz;
      ctx.drawImage(halo, x - sz / 2, y - sz / 2 + 3, sz, sz);
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = alfa;
    ctx.fillStyle = apagado ? "#4b5563" : cor;
    for (const [x, y] of lampadas) {
      ctx.beginPath();
      ctx.ellipse(x, y + 4, 2.6, 3.6, 0, 0, TAU);
      ctx.fill();
    }
    // A etiqueta do pod, na ponta direita: fica para o fim (desenharEtiquetasPods).
    const texto = p ? `${nomeCurto(pod)} · ${fmtN(p.rps)}/s` : nomeCurto(pod);
    etiquetas.push({ x: pd[0] + 10, y: pd[1], texto, cor: apagado ? "#9ca3af" : cor, alfa });
    ctx.globalAlpha = 1;
  }

  /**
   * As etiquetas dos pods, por cima de tudo. Uma que pisaria um cartão de IP
   * passa para a esquerda dele, por cima da árvore, à mesma altura do festão.
   */
  desenharEtiquetasPods(ctx, etiquetas, cartoes) {
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (const e of etiquetas) {
      const w = ctx.measureText(e.texto).width + 22;
      let x0 = e.x - 4;
      for (let volta = 0; volta < 4; volta++) {
        const c = cartoes.find(([cx0, cy0, cx1, cy1]) => x0 < cx1 && x0 + w > cx0 && e.y - 10 < cy1 && e.y + 10 > cy0);
        if (!c) break;
        x0 = c[0] - 6 - w;
      }
      ctx.globalAlpha = e.alfa;
      ctx.fillStyle = "rgba(3,6,23,0.78)";
      ctx.beginPath();
      ctx.roundRect(x0, e.y - 10, w, 20, 10);
      ctx.fill();
      ctx.fillStyle = e.cor;
      ctx.beginPath();
      ctx.arc(x0 + 9, e.y, 4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#f1f5f9";
      ctx.fillText(e.texto, x0 + 17, e.y);
    }
    ctx.globalAlpha = 1;
  }

  desenharBola(ctx, o, t) {
    const { x, y, ancora } = o.geo;
    const r = Math.max(3, o.r);
    // O fio.
    ctx.strokeStyle = "rgba(242,193,78,0.7)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ancora[0], ancora[1]);
    ctx.lineTo(x, y - r);
    ctx.stroke();
    // O brilho de quem está a pedir agora.
    const ritmo = Math.min(1, Math.sqrt(o.calor) / 12);
    if (ritmo > 0.05) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.45 * ritmo;
      const s = r * 4;
      ctx.drawImage(brilho("#fff2b0"), x - s / 2, y - s / 2, s, s);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
    // As fatias: uma por pod que serviu este IP.
    const ramos = [...o.ramos.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    let a0 = -Math.PI / 2 + t * 0.15;
    for (const [pod, rr] of ramos) {
      const fatia = (rr.d / (o.d || 1)) * TAU;
      ctx.fillStyle = rr.saindo ? "#6b7280" : corDoPod(pod);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, r, a0, a0 + fatia + 0.01);
      ctx.closePath();
      ctx.fill();
      a0 += fatia;
    }
    // O volume: luz em cima à esquerda, sombra em baixo à direita.
    const vol = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
    vol.addColorStop(0, "rgba(255,255,255,0.75)");
    vol.addColorStop(0.25, "rgba(255,255,255,0.12)");
    vol.addColorStop(0.75, "rgba(0,0,0,0.05)");
    vol.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = vol;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    // A tampa dourada.
    ctx.fillStyle = "#f2c14e";
    ctx.fillRect(x - r * 0.22, y - r - r * 0.18, r * 0.44, r * 0.22);
  }

  desenharEstrela(ctx, x, y, alt, t) {
    const aceso = Math.min(1, this.rpsSuave / 300);
    const R = alt * (0.045 + 0.012 * aceso) * (1 + 0.04 * Math.sin(t * 3));
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.45 + 0.5 * aceso;
    const halo = R * (5 + 3 * aceso);
    ctx.drawImage(brilho("#ffd23f"), x - halo / 2, y - halo / 2, halo, halo);
    // Raios a rodar devagar.
    ctx.strokeStyle = "rgba(255,226,120,0.35)";
    ctx.lineWidth = 2;
    for (let k = 0; k < 12; k++) {
      const a = t * 0.3 + (k * TAU) / 12;
      const l = R * (2.2 + 1.5 * aceso + (k % 2) * 0.8);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * R * 1.1, y + Math.sin(a) * R * 1.1);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 ? R * 0.45 : R;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    const ouro = ctx.createRadialGradient(x - R * 0.2, y - R * 0.3, R * 0.1, x, y, R);
    ouro.addColorStop(0, "#fff8d6");
    ouro.addColorStop(0.5, "#ffd23f");
    ouro.addColorStop(1, "#e09b00");
    ctx.fillStyle = ouro;
    ctx.fill();
  }

  desenharFita(ctx, [x, y], larg, alt) {
    const w = Math.max(larg * 0.95, 340);
    const h = Math.max(46, alt * 0.085);
    const curva = h * 0.35;
    // As pontas dobradas, por trás.
    ctx.fillStyle = "#8b1010";
    for (const lado of [-1, 1]) {
      const bx = x + lado * (w / 2 - 6);
      const y0 = y + curva * 0.4;
      ctx.beginPath();
      ctx.moveTo(bx, y0 - h / 2);
      ctx.lineTo(bx + lado * h * 0.9, y0 - h / 2 + h * 0.15);
      ctx.lineTo(bx + lado * h * 0.6, y0 + h * 0.15);
      ctx.lineTo(bx + lado * h * 0.9, y0 + h / 2 + h * 0.15);
      ctx.lineTo(bx, y0 + h / 2);
      ctx.closePath();
      ctx.fill();
    }
    // A fita, arqueada.
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y - h / 2 + curva * 0.4);
    ctx.quadraticCurveTo(x, y - h / 2 - curva, x + w / 2, y - h / 2 + curva * 0.4);
    ctx.lineTo(x + w / 2, y + h / 2 + curva * 0.4);
    ctx.quadraticCurveTo(x, y + h / 2 - curva, x - w / 2, y + h / 2 + curva * 0.4);
    ctx.closePath();
    const vermelho = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    vermelho.addColorStop(0, "#e53935");
    vermelho.addColorStop(0.5, "#c62828");
    vermelho.addColorStop(1, "#9b1c1c");
    ctx.fillStyle = vermelho;
    ctx.fill();
    ctx.strokeStyle = "#f2c14e";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // O nome e o total.
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 4;
    ctx.fillStyle = "#fff7e0";
    ctx.font = `800 ${Math.round(h * 0.42)}px system-ui, sans-serif`;
    ctx.fillText("GDG-Luanda (Delonix)", x, y - h * 0.12 - curva * 0.15);
    ctx.fillStyle = "#ffd23f";
    ctx.font = `600 ${Math.round(h * 0.24)}px ui-monospace, monospace`;
    ctx.fillText(`${fmtN(this.totalSuave)} pedidos`, x, y + h * 0.27 - curva * 0.15);
    ctx.shadowBlur = 0;
  }

  /** O texto de uma origem: IP, quem (cliente, operadora) e os aparelhos. */
  rotulo(ip) {
    const p = this.plateia.get(ip);
    const quem = this.nomes.get(ip) ?? p?.operadora ?? "";
    let aparelhos = "";
    if (p) {
      const a = p.aparelhos;
      const partes = [];
      if (a.telemoveis) partes.push(`📱 ${a.telemoveis}`);
      if (a.tablets) partes.push(`📲 ${a.tablets}`);
      if (a.pcs) partes.push(`💻 ${a.pcs}`);
      aparelhos = partes.join("  ");
    }
    return { ip, quem, aparelhos, curto: quem ? `${ip} · ${quem}` : ip };
  }

  desenharNomes(ctx, bolas, cx, larg, W, H) {
    // Os 10 IPs que mais pedem, em duas colunas, com uma linha até à bola.
    const top = bolas
      .filter((o) => o.geo)
      .sort((a, b) => b.d - a.d)
      .slice(0, 10);
    const colunas = { esq: [], dir: [] };
    for (const o of top) (o.geo.x < cx ? colunas.esq : colunas.dir).push(o);
    const margem = Math.max(larg / 2 + 40, 230);
    const passo = 52;
    // Os rectângulos dos cartões [x0, y0, x1, y1], para as etiquetas dos pods.
    const cartoes = [];
    for (const [lado, lista] of Object.entries(colunas)) {
      lista.sort((a, b) => a.geo.y - b.geo.y);
      const direita = lado === "dir";
      const xs = direita ? Math.min(W - 180, cx + margem) : Math.max(180, cx - margem);
      let y = 40;
      const ys = lista.map((o) => {
        y = Math.max(y, Math.min(H - 60, o.geo.y));
        const v = y;
        y += passo;
        return v;
      });
      // Se transbordou em baixo, empurrar para cima.
      for (let i = ys.length - 1; i >= 0; i--) ys[i] = Math.min(ys[i], H - 60 - (ys.length - 1 - i) * passo);
      lista.forEach((o, i) => {
        const r = this.rotulo(o.nome);
        const yy = ys[i];
        const total = [...o.ramos.values()].reduce((s, x) => s + (x.saindo ? 0 : x.total), 0);
        ctx.strokeStyle = "rgba(242,193,78,0.45)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(o.geo.x + (direita ? o.r : -o.r), o.geo.y);
        ctx.lineTo(xs + (direita ? -8 : 8), yy);
        ctx.stroke();
        ctx.textAlign = direita ? "left" : "right";
        ctx.textBaseline = "middle";
        const linha2 = [r.quem, r.aparelhos].filter(Boolean).join("  ·  ");
        ctx.font = "600 12px system-ui, sans-serif";
        const lw = Math.max(ctx.measureText(linha2).width, 120) + 16;
        ctx.fillStyle = "rgba(3,6,23,0.62)";
        ctx.beginPath();
        const cx0 = direita ? xs - 8 : xs - lw + 8;
        ctx.roundRect(cx0, yy - 25, lw, 51, 8);
        ctx.fill();
        cartoes.push([cx0, yy - 25, cx0 + lw, yy + 26]);
        ctx.fillStyle = "#f8fafc";
        ctx.font = "700 14px system-ui, sans-serif";
        ctx.fillText(r.ip, xs, yy - 14);
        ctx.fillStyle = "#ffd23f";
        ctx.font = "600 12px system-ui, sans-serif";
        ctx.fillText(linha2, xs, yy + 2);
        ctx.fillStyle = "rgba(226,232,240,0.6)";
        ctx.font = "12px ui-monospace, monospace";
        ctx.fillText(`${fmtN(total)} pedidos`, xs, yy + 17);
      });
    }
    return cartoes;
  }

  desenharNeve(ctx, W, H, dt, t) {
    ctx.fillStyle = "#ffffff";
    for (const f of this.flocos) {
      f.y += f.v * dt * (0.6 + f.r / 3);
      f.x += Math.sin(t * 0.8 + f.f) * 0.0006;
      if (f.y > 1.02) {
        f.y = -0.02;
        f.x = Math.random();
      }
      ctx.globalAlpha = 0.3 + f.r / 4;
      ctx.beginPath();
      ctx.arc(f.x * W, f.y * H, f.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
