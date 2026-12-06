// natal.js — o Pai Natal: um trenó puxado por quatro renas atravessa o céu e
// larga presentes, que caem para a plateia (para fora do ecrã, por baixo). Cada
// presente leva o nome de um IP da sala, com a operadora. Desenhado à mão em
// Canvas 2D, sem imagens.

const TAU = Math.PI * 2;
/** Segundos de cada passagem do trenó. */
const PASSAGEM_S = 9;

const CORES = ["#d62828", "#1d4ed8", "#f2c14e", "#7b2cbf", "#2a9d8f", "#e76f51", "#ff8af0"];

export class PaiNatal {
  constructor() {
    this.reiniciar();
  }

  reiniciar() {
    this.presentes = [];
    this.faiscas = [];
    this.largados = 0;
    this.proximo = 0;
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} t segundos desde que a fase começou
   * @param {number} dur segundos da fase
   * @param {string[]} destinos os nomes a escrever nos presentes
   */
  desenhar(ctx, W, H, t, dur, dt, destinos) {
    const e = Math.max(0.6, Math.min(1.4, H / 700));
    const passagem = Math.floor(t / PASSAGEM_S);
    const p = (t % PASSAGEM_S) / PASSAGEM_S;
    const dir = passagem % 2 === 0 ? -1 : 1; // -1: da direita para a esquerda
    const percurso = W + 900 * e;
    const x = dir < 0 ? W + 300 * e - p * percurso : -600 * e + p * percurso;
    const y = H * (0.26 + 0.05 * (passagem % 3)) + Math.sin(p * TAU * 1.5) * H * 0.03;
    const ativo = t < dur;

    if (ativo) {
      // O rasto de pó de estrelas.
      for (let k = 0; k < 3; k++) {
        this.faiscas.push({
          x: x - dir * 50 * e + (Math.random() - 0.5) * 20 * e,
          y: y + 10 * e + (Math.random() - 0.5) * 16 * e,
          vida: 1,
          r: 1 + Math.random() * 2.5,
        });
      }
      // Um presente a cada ~0,4 s, com o trenó dentro do ecrã.
      if (t >= this.proximo && x > 40 && x < W - 40) {
        this.proximo = t + 0.3 + Math.random() * 0.25;
        const nome = destinos.length ? destinos[this.largados % destinos.length] : "para a plateia";
        this.largados++;
        this.presentes.push({
          x,
          y: y + 14 * e,
          vx: dir * 60 * e + (Math.random() - 0.5) * 40,
          vy: -40 * e,
          rot: Math.random() * TAU,
          vr: (Math.random() - 0.5) * 3,
          cor: CORES[this.largados % CORES.length],
          fita: this.largados % 2 ? "#f2c14e" : "#ffffff",
          tam: (16 + Math.random() * 10) * e,
          nome,
          f: Math.random() * TAU,
        });
      }
    }

    // As faíscas do rasto.
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "#ffe9a8";
    this.faiscas = this.faiscas.filter((f) => (f.vida -= dt * 0.9) > 0);
    for (const f of this.faiscas) {
      f.y += 8 * dt;
      ctx.globalAlpha = f.vida * 0.8;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * f.vida, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    // Os presentes: caem a balançar, para fora do ecrã por baixo.
    const g = 160 * e;
    this.presentes = this.presentes.filter((pr) => pr.y < H + 60);
    for (const pr of this.presentes) {
      pr.vy = Math.min(pr.vy + g * dt, 190 * e);
      pr.vx *= Math.exp(-dt * 0.8);
      pr.x += (pr.vx + Math.sin(t * 2.2 + pr.f) * 30 * e) * dt;
      pr.y += pr.vy * dt;
      pr.rot += pr.vr * dt;
      desenharPresente(ctx, pr, e);
    }

    if (ativo) desenharTreno(ctx, x, y, dir, t, e);

    // O letreiro.
    if (t < dur) {
      const a = Math.min(1, t / 1.2, (dur - t) / 1.2);
      ctx.globalAlpha = Math.max(0, a);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `800 ${Math.round(30 * e)}px system-ui, sans-serif`;
      ctx.shadowColor = "#ffd23f";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#fff7e0";
      ctx.fillText("🎅  O Pai Natal está a distribuir presentes à plateia!", W / 2, H * 0.055);
      ctx.shadowBlur = 0;
      ctx.font = `600 ${Math.round(15 * e)}px system-ui, sans-serif`;
      ctx.fillStyle = "#ffd23f";
      ctx.fillText(`${this.largados} presentes largados · olha para o teu telemóvel 🎁`, W / 2, H * 0.055 + 30 * e);
      ctx.globalAlpha = 1;
    }
  }
}

function desenharPresente(ctx, pr, e) {
  const s = pr.tam;
  ctx.save();
  ctx.translate(pr.x, pr.y);
  ctx.rotate(Math.sin(pr.rot) * 0.4);
  ctx.fillStyle = pr.cor;
  ctx.fillRect(-s / 2, -s / 2, s, s * 0.85);
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.fillRect(s * 0.15, -s / 2, s * 0.35, s * 0.85);
  ctx.fillStyle = pr.fita;
  ctx.fillRect(-s * 0.08, -s / 2, s * 0.16, s * 0.85);
  ctx.fillRect(-s / 2, -s * 0.15, s, s * 0.14);
  ctx.beginPath();
  ctx.ellipse(-s * 0.16, -s / 2 - 3, s * 0.18, s * 0.11, -0.5, 0, TAU);
  ctx.ellipse(s * 0.16, -s / 2 - 3, s * 0.18, s * 0.11, 0.5, 0, TAU);
  ctx.fill();
  ctx.restore();
  // O destinatário.
  ctx.font = `600 ${Math.round(11 * e)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(3,6,23,0.85)";
  ctx.strokeText(pr.nome, pr.x, pr.y + s * 0.55);
  ctx.fillStyle = "#fff7e0";
  ctx.fillText(pr.nome, pr.x, pr.y + s * 0.55);
}

/** O trenó em (x, y), virado para `dir` (-1 esquerda, 1 direita), à escala `e`. */
function desenharTreno(ctx, x, y, dir, t, e) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * e, e);
  // Daqui em diante, o trenó anda para +x.

  // As renas, à frente, em fila.
  for (let i = 3; i >= 0; i--) {
    const rx = 120 + i * 78;
    const ry = -18 + Math.sin(t * 9 + i * 0.9) * 5;
    // As rédeas.
    ctx.strokeStyle = "#f2c14e";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(48, -6);
    ctx.quadraticCurveTo((48 + rx) / 2, ry + 10, rx - 16, ry + 2);
    ctx.stroke();
    desenharRena(ctx, rx, ry, t + i * 0.37, i === 3);
  }

  // O saco, atrás.
  ctx.fillStyle = "#8b5a2b";
  ctx.beginPath();
  ctx.ellipse(-30, -26, 24, 26, -0.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#d62828";
  ctx.fillRect(-42, -58, 14, 12);
  ctx.fillStyle = "#1d4ed8";
  ctx.fillRect(-26, -56, 12, 10);
  ctx.fillStyle = "#f2c14e";
  ctx.fillRect(-36, -50, 22, 4);

  // O Pai Natal.
  ctx.fillStyle = "#c62828";
  ctx.beginPath();
  ctx.ellipse(8, -28, 20, 24, 0, 0, TAU);
  ctx.fill();
  // O braço a acenar.
  const aceno = Math.sin(t * 6) * 0.5;
  ctx.save();
  ctx.translate(18, -38);
  ctx.rotate(-1.2 + aceno);
  ctx.fillStyle = "#c62828";
  ctx.fillRect(0, -5, 26, 10);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(22, -6, 5, 12);
  ctx.fillStyle = "#1f2937";
  ctx.beginPath();
  ctx.arc(31, 0, 6, 0, TAU);
  ctx.fill();
  ctx.restore();
  // A cara, a barba, o chapéu.
  ctx.fillStyle = "#f6c7a1";
  ctx.beginPath();
  ctx.arc(10, -58, 11, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(-2, -58);
  ctx.quadraticCurveTo(10, -26, 22, -58);
  ctx.quadraticCurveTo(10, -50, -2, -58);
  ctx.fill();
  ctx.fillStyle = "#1f2937";
  ctx.beginPath();
  ctx.arc(14, -61, 1.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#e57373";
  ctx.beginPath();
  ctx.arc(19, -57, 2.4, 0, TAU);
  ctx.fill();
  const pompom = -80 + Math.sin(t * 5) * 2;
  ctx.fillStyle = "#c62828";
  ctx.beginPath();
  ctx.moveTo(-2, -64);
  ctx.quadraticCurveTo(4, -86, -18, pompom);
  ctx.lineTo(22, -64);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-4, -68, 28, 6);
  ctx.beginPath();
  ctx.arc(-18, pompom, 4.5, 0, TAU);
  ctx.fill();

  // O trenó: caixa vermelha com a frente enrolada e o patim dourado.
  ctx.fillStyle = "#b71c1c";
  ctx.beginPath();
  ctx.moveTo(-58, -30);
  ctx.lineTo(30, -30);
  ctx.quadraticCurveTo(52, -30, 54, -48);
  ctx.quadraticCurveTo(64, -46, 60, -26);
  ctx.quadraticCurveTo(56, -2, 30, 0);
  ctx.lineTo(-50, 0);
  ctx.quadraticCurveTo(-62, -4, -58, -30);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#f2c14e";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-60, 12);
  ctx.lineTo(48, 12);
  ctx.quadraticCurveTo(72, 12, 70, -6);
  ctx.moveTo(-36, 0);
  ctx.lineTo(-36, 12);
  ctx.moveTo(22, 0);
  ctx.lineTo(22, 12);
  ctx.stroke();
  ctx.restore();
}

function desenharRena(ctx, x, y, t, rudolfo) {
  const galope = Math.sin(t * 9);
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = "#5d3a1f";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  // As patas, em galope.
  for (const [px, fase] of [[-14, 0], [-8, 1.6], [12, 0.8], [18, 2.4]]) {
    const a = Math.sin(t * 9 + fase) * 0.7;
    ctx.beginPath();
    ctx.moveTo(px, 6);
    ctx.lineTo(px + Math.sin(a) * 14, 6 + Math.cos(a) * 14);
    ctx.stroke();
  }
  // O corpo e o pescoço.
  ctx.fillStyle = "#8d5a3b";
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 11, -0.08 + galope * 0.05, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(18, -4);
  ctx.lineTo(30, -20);
  ctx.lineTo(36, -16);
  ctx.lineTo(26, 2);
  ctx.closePath();
  ctx.fill();
  // A cabeça.
  ctx.beginPath();
  ctx.ellipse(37, -22, 9, 6, 0.3, 0, TAU);
  ctx.fill();
  // As hastes.
  ctx.strokeStyle = "#d7b48a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(33, -27);
  ctx.lineTo(28, -40);
  ctx.moveTo(30, -34);
  ctx.lineTo(23, -37);
  ctx.moveTo(37, -28);
  ctx.lineTo(38, -42);
  ctx.moveTo(38, -36);
  ctx.lineTo(44, -40);
  ctx.stroke();
  // A cauda branca e o olho.
  ctx.fillStyle = "#f5f5f5";
  ctx.beginPath();
  ctx.arc(-26, -4, 3.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#111827";
  ctx.beginPath();
  ctx.arc(38, -24, 1.4, 0, TAU);
  ctx.fill();
  // O nariz (o da frente é vermelho e brilha).
  if (rudolfo) {
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(46, -20, 0, 46, -20, 14);
    g.addColorStop(0, "rgba(255,80,80,0.9)");
    g.addColorStop(1, "rgba(255,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(46, -20, 14, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.fillStyle = rudolfo ? "#ff2a2a" : "#3b2416";
  ctx.beginPath();
  ctx.arc(46, -20, rudolfo ? 3.5 : 2.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}
