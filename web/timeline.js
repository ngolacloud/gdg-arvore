// timeline.js — os últimos minutos, num <canvas>: pedidos por segundo empilhados
// por pod (na cor do pod), a latência p95 que o gerador mediu (linha branca, eixo
// da direita), os erros (riscos vermelhos em baixo) e os acontecimentos (pods que
// entram e saem, mudanças de carga) como marcas verticais.
//
// É aqui que se lê a história da palestra: a carga sobe, a latência dispara com
// um pod só, entra o segundo pod, a latência cai.

import { corDoPod, nomeCurto } from "./arvore.js";

/** A janela visível, em segundos. */
const JANELA_S = 150;

export class Timeline {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    /** @type {{t:number, dt:number, pods:{pod:string, rps:number}[], p95:number, erros:number}[]} */
    this.colunas = [];
    /** @type {{t:number, texto:string, cor:string}[]} */
    this.marcas = [];
    this.maxRps = 50;
    this.maxMs = 100;
    this.maxFila = 100;
    this.largura = 0;
    this.altura = 0;
    this.desvio = 0; // relógio do painel − relógio do browser
    new ResizeObserver(() => this.medir()).observe(canvas);
    this.medir();
    const ciclo = () => {
      this.desenhar();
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
  }

  /** Um quadro do painel. */
  quadro(q) {
    this.desvio = q.t - Date.now();
    // A latência do quadro: o pior p95 entre os pods que responderam.
    let p95 = 0;
    for (const p of q.pods) if (p.cliente && p.cliente.n > 0) p95 = Math.max(p95, p.cliente.p95);
    const g = q.gerador;
    const erros = g ? g.erros.reduce((s, [, n]) => s + n, 0) + g.descartados : 0;
    this.colunas.push({
      t: q.t,
      dt: q.dt,
      pods: q.pods.filter((p) => p.rps > 0).map((p) => ({ pod: p.pod, rps: p.rps })),
      p95,
      erros,
      fila: q.plateia?.fila ?? 0,
    });
    for (const e of q.eventos) {
      const texto = {
        entrou: `+ ${nomeCurto(e.pod)}`,
        "a-drenar": `↓ ${nomeCurto(e.pod)} a drenar`,
        perdido: `× ${nomeCurto(e.pod)}`,
        voltou: `↺ ${nomeCurto(e.pod)}`,
        removido: null,
      }[e.tipo];
      if (texto) this.marcar(texto, e.tipo === "entrou" ? corDoPod(e.pod) : "#9aa0a6", e.t);
    }
    const limite = q.t - (JANELA_S + 10) * 1000;
    while (this.colunas.length && this.colunas[0].t < limite) this.colunas.shift();
    while (this.marcas.length && this.marcas[0].t < limite) this.marcas.shift();
  }

  /** Uma marca vertical (mudança de carga, rajada…). `t` em ms do painel. */
  marcar(texto, cor = "#fbbc04", t = Date.now() + this.desvio) {
    this.marcas.push({ t, texto, cor });
  }

  limpar() {
    this.colunas = [];
    this.marcas = [];
  }

  desenhar() {
    const { ctx, largura: W, altura: H } = this;
    if (W < 10 || H < 10) return;
    const esq = 46;
    const dir = 52;
    const topo = 26;
    const base = H - 20;
    const larg = W - esq - dir;
    const agora = Date.now() + this.desvio;
    const x = (t) => esq + larg * (1 - (agora - t) / (JANELA_S * 1000));

    // Escalas que seguem os dados (sobem logo, descem devagar).
    let maxRps = 10;
    let maxMs = 20;
    let maxFila = 100;
    for (const c of this.colunas) {
      maxRps = Math.max(maxRps, c.pods.reduce((s, p) => s + p.rps, 0));
      maxMs = Math.max(maxMs, c.p95);
      maxFila = Math.max(maxFila, c.fila);
    }
    this.maxFila = maxFila > this.maxFila ? maxFila : this.maxFila * 0.995 + maxFila * 0.005;
    const yF = (v) => base - ((base - topo) * v) / (this.maxFila * 1.15);
    this.maxRps = maxRps > this.maxRps ? maxRps : this.maxRps * 0.995 + maxRps * 0.005;
    this.maxMs = maxMs > this.maxMs ? maxMs : this.maxMs * 0.995 + maxMs * 0.005;
    const topoRps = redondo(this.maxRps * 1.1);
    const topoMs = redondo(this.maxMs * 1.1);
    const yR = (v) => base - ((base - topo) * v) / topoRps;
    const yM = (v) => base - ((base - topo) * v) / topoMs;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#070b14";
    ctx.fillRect(0, 0, W, H);

    // Grelha e eixos.
    ctx.font = "11px ui-monospace, monospace";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 1;
    for (let k = 0; k <= 4; k++) {
      const v = (topoRps * k) / 4;
      const y = yR(v);
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.moveTo(esq, y);
      ctx.lineTo(W - dir, y);
      ctx.stroke();
      ctx.fillStyle = "rgba(232,234,237,0.55)";
      ctx.textAlign = "right";
      ctx.fillText(formatar(v), esq - 6, y);
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.fillText(`${formatar((topoMs * k) / 4)}`, W - dir + 6, y);
    }
    ctx.fillStyle = "rgba(232,234,237,0.4)";
    ctx.textAlign = "left";
    ctx.fillText("pedidos/s", esq + 4, 10);
    ctx.textAlign = "right";
    ctx.fillText("p95 ms", W - 4, 10);
    ctx.fillStyle = "rgba(255,200,60,0.7)";
    ctx.fillText("- - fila da plateia", W - dir - 6, 10);
    ctx.textAlign = "center";
    for (let s = 0; s <= JANELA_S; s += 30) {
      ctx.fillText(s === 0 ? "agora" : `-${s}s`, esq + larg * (1 - s / JANELA_S), H - 8);
    }

    // Barras empilhadas por pod.
    ctx.save();
    ctx.beginPath();
    ctx.rect(esq, 0, larg, H);
    ctx.clip();
    for (const c of this.colunas) {
      const x1 = x(c.t);
      const x0 = x(c.t - c.dt * 1000);
      if (x1 < esq) continue;
      let acc = 0;
      const ordenados = [...c.pods].sort((a, b) => (a.pod < b.pod ? -1 : 1));
      for (const p of ordenados) {
        ctx.fillStyle = corDoPod(p.pod);
        ctx.globalAlpha = 0.85;
        ctx.fillRect(x0, yR(acc + p.rps), Math.max(1, x1 - x0 - 0.5), yR(acc) - yR(acc + p.rps));
        acc += p.rps;
      }
      if (c.erros > 0) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#ff3b30";
        ctx.fillRect(x0, base + 2, Math.max(1, x1 - x0 - 0.5), 4);
      }
    }
    ctx.globalAlpha = 1;

    // A linha da latência.
    ctx.strokeStyle = "#f1f3f4";
    ctx.lineWidth = 2;
    ctx.beginPath();
    let comecou = false;
    for (const c of this.colunas) {
      if (c.p95 <= 0) {
        comecou = false;
        continue;
      }
      const px = x(c.t - (c.dt * 1000) / 2);
      if (comecou) ctx.lineTo(px, yM(c.p95));
      else ctx.moveTo(px, yM(c.p95));
      comecou = true;
    }
    ctx.stroke();

    // O rótulo da fila, para as marcas não lhe passarem por cima.
    let rotuloFila = null;
    // A fila da plateia: área dourada, com escala própria (o número fica na ponta).
    if (this.colunas.some((c) => c.fila > 0)) {
      ctx.beginPath();
      let primeiro = null;
      let ultimo = null;
      for (const c of this.colunas) {
        const px = x(c.t - (c.dt * 1000) / 2);
        if (!primeiro) {
          primeiro = px;
          ctx.moveTo(px, base);
        }
        ctx.lineTo(px, yF(c.fila));
        ultimo = [px, c.fila];
      }
      ctx.lineTo(ultimo[0], base);
      ctx.closePath();
      ctx.fillStyle = "rgba(255,200,60,0.12)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,200,60,0.9)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      this.colunas.forEach((c, i) => {
        const px = x(c.t - (c.dt * 1000) / 2);
        if (i === 0) ctx.moveTo(px, yF(c.fila));
        else ctx.lineTo(px, yF(c.fila));
      });
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#ffc83c";
      ctx.font = "600 11px system-ui, sans-serif";
      ctx.textAlign = "right";
      const textoFila = `fila ${formatar(ultimo[1])}`;
      const fy = Math.max(topo, yF(ultimo[1]) - 9);
      ctx.fillText(textoFila, ultimo[0] - 4, fy);
      const fw = ctx.measureText(textoFila).width;
      rotuloFila = [ultimo[0] - 4 - fw, fy - 7, ultimo[0] - 4, fy + 7];
    }

    // As marcas. Escalar põe vários pods no mesmo segundo: as marcas que caem a
    // menos de JUNTAR px umas das outras partilham um rótulo («+ 5 pods»), e cada
    // rótulo vai para a primeira das LINHAS onde não pisa outro.
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.textAlign = "left";
    const grupos = [];
    for (const m of this.marcas) {
      const px = x(m.t);
      if (px < esq) continue;
      ctx.strokeStyle = m.cor;
      ctx.globalAlpha = 0.8;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(px, topo);
      ctx.lineTo(px, base);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      const g = grupos.at(-1);
      if (g && px - g.px0 < JUNTAR) {
        g.marcas.push(m);
        g.px = px;
      } else grupos.push({ px0: px, px, marcas: [m] });
    }
    const ocupado = Array.from({ length: LINHAS }, () => []);
    for (const g of grupos) {
      const texto = rotuloDoGrupo(g.marcas);
      const largura = ctx.measureText(texto).width;
      // Junto à borda direita, o texto vai para a esquerda da linha.
      const tx = g.px + 4 + largura > W - dir ? g.px0 - 4 - largura : g.px + 4;
      const livre = (l, i) => {
        const ty = topo + 8 + i * 14;
        const pisaFila = rotuloFila && tx < rotuloFila[2] + 4 && tx + largura > rotuloFila[0] - 4 && ty - 7 < rotuloFila[3] && ty + 7 > rotuloFila[1];
        return !pisaFila && l.every(([a, b]) => tx + largura + 6 < a || tx > b + 6);
      };
      const linha = ocupado.findIndex(livre);
      if (linha < 0) continue;
      ocupado[linha].push([tx, tx + largura]);
      const ty = topo + 8 + linha * 14;
      ctx.fillStyle = "rgba(11,20,16,0.78)";
      ctx.fillRect(tx - 3, ty - 7, largura + 6, 14);
      ctx.fillStyle = g.marcas[0].cor;
      ctx.fillText(texto, tx, ty);
    }
    ctx.restore();
  }
}

/** Marcas a menos de tantos px partilham um rótulo; e há tantas linhas de rótulos. */
const JUNTAR = 28;
const LINHAS = 4;

/**
 * O rótulo de um grupo de marcas: a própria, se for uma; «+ 5 pods» se forem
 * todas do mesmo tipo de evento de pod; senão a primeira e quantas mais.
 */
export function rotuloDoGrupo(marcas) {
  if (marcas.length === 1) return marcas[0].texto;
  const sinal = marcas[0].texto.split(" ")[0];
  const doPod = ["+", "↓", "×", "↺"].includes(sinal);
  if (doPod && marcas.every((m) => m.texto.split(" ")[0] === sinal)) {
    const fim = sinal === "↓" ? " a drenar" : "";
    return `${sinal} ${marcas.length} pods${fim}`;
  }
  return `${marcas[0].texto} +${marcas.length - 1}`;
}

/** Um topo de escala redondo (1, 2, 2.5, 5 × 10ⁿ). */
function redondo(v) {
  const e = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1))));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * e >= v) return m * e;
  return 10 * e;
}

function formatar(v) {
  return v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : `${Math.round(v)}`;
}
