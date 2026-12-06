// plateia.js — a página do QR code, em dxjs. Um botão: ao carregar, sorteia um
// número entre 100 e 1500 e dispara esse número de toques reais
// (`POST /api/v1/toque`), oito de cada vez, como uma pequena rajada.
//
// O painel responde 202 assim que o toque entra na fila, por isso do lado do
// telemóvel tudo acaba depressa; os pods servem a fila ao ritmo deles, e a
// árvore no ecrã vai crescendo. Um 429 (acima do tecto da sala) ou um 503 (fila
// cheia) volta a tentar depois do Retry-After.
//
// De 2 em 2 s pergunta a fase do palco: com o Pai Natal aparece um presente, e
// no fim o obrigado.

import { signal, computed, effect, html, mount, component, onMount, onCleanup } from "./vendor/dxjs.js";

/** Os toques em voo ao mesmo tempo, por telemóvel. */
const EM_PARALELO = 8;
const MIN = 100;
const MAX = 1500;

/** Um id por aparelho, guardado: o painel conta aparelhos distintos atrás de cada IP. */
const aparelho = (() => {
  let v = localStorage.getItem("gdg-aparelho");
  if (!v) {
    const b = new Uint8Array(8);
    crypto.getRandomValues(b);
    v = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
    localStorage.setItem("gdg-aparelho", v);
  }
  return v;
})();
const tactil = navigator.maxTouchPoints > 1 ? "1" : "0";

const PRESENTES = [
  "Um pod só para ti",
  "Latência zero (durante cinco segundos)",
  "Um cluster sem uma linha de YAML",
  "Escalar sem dores de cabeça",
  "Um CrashLoopBackOff a menos",
  "Uma imagem FROM scratch, levezinha",
  "Deploy à sexta-feira sem medo",
  "Um café com a equipa do Delonix",
  "Um HPA que acorda bem-disposto",
];

const fmt = (n) => Math.round(n).toLocaleString("pt-PT");
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// ----------------------------------------------------------------- o estado

const eu = signal(null);
const estado = signal("pronto"); // pronto · a-sortear · a-disparar · feito
const sorteado = signal(0);
const rolo = signal(0);
const aceites = signal(0);
const repetidos = signal(0);
const falhados = signal(0);
const fase = signal("espera");
const presente = signal(PRESENTES[Math.floor(Math.random() * PRESENTES.length)]);
const total = signal(Number(localStorage.getItem("gdg-total") ?? 0));

const progresso = computed(() => (sorteado() ? (aceites() + falhados()) / sorteado() : 0));

// -------------------------------------------------------------- os toques

async function umToque() {
  for (let tentativa = 0; tentativa < 8; tentativa++) {
    try {
      const r = await fetch("/api/v1/toque", {
        method: "POST",
        headers: { "x-dispositivo": aparelho, "x-toque": tactil },
        cache: "no-store",
      });
      if (r.status === 202) {
        aceites.set(aceites() + 1);
        return;
      }
      if (r.status === 429 || r.status === 503) {
        repetidos.set(repetidos() + 1);
        const espera = (Number(r.headers.get("retry-after")) || 1) * 1000;
        await dormir(espera * (0.5 + Math.random()));
        continue;
      }
      break;
    } catch {
      repetidos.set(repetidos() + 1);
      await dormir(400 * (tentativa + 1));
    }
  }
  falhados.set(falhados() + 1);
}

async function disparar() {
  if (estado() === "a-sortear" || estado() === "a-disparar") return;
  navigator.vibrate?.(30);
  const n = MIN + Math.floor(Math.random() * (MAX - MIN + 1));
  aceites.set(0);
  repetidos.set(0);
  falhados.set(0);
  sorteado.set(0);
  // O sorteio: os números rodam antes de parar no sorteado.
  estado.set("a-sortear");
  const fim = performance.now() + 900;
  while (performance.now() < fim) {
    rolo.set(MIN + Math.floor(Math.random() * (MAX - MIN + 1)));
    await dormir(45);
  }
  rolo.set(n);
  sorteado.set(n);
  estado.set("a-disparar");
  let proximo = 0;
  const trabalhador = async () => {
    while (proximo < n) {
      proximo++;
      await umToque();
    }
  };
  await Promise.all(Array.from({ length: EM_PARALELO }, trabalhador));
  total.set(total() + aceites());
  localStorage.setItem("gdg-total", String(total()));
  navigator.vibrate?.([40, 60, 40]);
  estado.set("feito");
}

async function lerEu() {
  try {
    const r = await fetch("/api/v1/eu", { headers: { "x-toque": tactil }, cache: "no-store" });
    if (r.ok) eu.set(await r.json());
  } catch {
    /* sem rede: tenta-se com o próximo toque */
  }
}

async function lerFase() {
  try {
    const r = await fetch("/api/v1/espectaculo", { cache: "no-store" });
    if (!r.ok) return;
    const p = await r.json();
    if (p.fase === "pai-natal" && fase() !== "pai-natal") {
      presente.set(PRESENTES[Math.floor(Math.random() * PRESENTES.length)]);
      navigator.vibrate?.([80, 40, 80, 40, 160]);
    }
    fase.set(p.fase);
  } catch {
    /* tenta-se daqui a 2 s */
  }
}

// ----------------------------------------------------------- a página

const ICONE = { telemovel: "📱 Telemóvel", tablet: "📲 Tablet", pc: "💻 Computador" };

let barra = null;
// Sem atributos style inline (o CSP não os deixa): a largura da barra vai pelo CSSOM.
effect(() => {
  const p = progresso();
  if (barra) barra.style.width = `${Math.round(p * 100)}%`;
});

const Plateia = component(() => {
  onMount(() => {
    lerEu();
    lerFase();
    const id = setInterval(lerFase, 2000);
    onCleanup(() => clearInterval(id));
  });
  const ocupado = () => estado() === "a-sortear" || estado() === "a-disparar";
  return html`<main class="pagina">
    <header>
      <p class="marca">🎄 GDG-Luanda · <b>Delonix</b></p>
      <p class="eu">${() => {
        const e = eu();
        if (!e) return "a ver quem és…";
        return [ICONE[e.aparelho] ?? e.aparelho, e.operadora, e.ip].filter(Boolean).join(" · ");
      }}</p>
    </header>

    <section class="centro">
      <button class=${() => (ocupado() ? "disparar ocupado" : "disparar")} ?disabled=${ocupado} @click=${disparar}>
        <span class="icone">${() => (estado() === "feito" ? "🔁" : "🎁")}</span>
        <span>${() => ({ pronto: "Disparar!", "a-sortear": "A sortear…", "a-disparar": "A disparar…", feito: "Outra vez!" })[estado()]}</span>
      </button>

      <div class=${() => (estado() === "pronto" ? "resultado escondido" : "resultado")}>
        <p class="numero">${() => fmt(rolo())}</p>
        <p class="legenda">${() => (estado() === "a-sortear" ? "a sortear quantos pedidos vais disparar…" : "pedidos sorteados para ti")}</p>
        <div class="barra"><div ref=${(el) => (barra = el)}></div></div>
        <p class="contas">${() => `${fmt(aceites())} na fila do cluster` + (repetidos() ? ` · ${fmt(repetidos())} repetidos` : "") + (falhados() ? ` · ${fmt(falhados())} falharam` : "")}</p>
        <p class=${() => (estado() === "feito" ? "feito" : "feito escondido")}>Feito! Olha para o ecrã 👀 a tua bola está na árvore.</p>
      </div>
    </section>

    <footer>
      <p>${() => (total() ? `Já disparaste ${fmt(total())} pedidos.` : "Carrega no botão e vê o teu IP crescer na árvore de Natal.")}</p>
      <p class="pequeno">seiva + dxjs · a correr num cluster Kubernetes com o Delonix</p>
    </footer>

    <div class=${() => (fase() === "pai-natal" ? "cortina visivel" : "cortina")}>
      <div class="cartao-presente">
        <p class="pai-natal">🎅</p>
        <p class="titulo">O Pai Natal deixou-te um presente!</p>
        <p class="caixa">🎁</p>
        <p class="oferta">${presente}</p>
        <p class="pequeno">${() => (total() ? `pelos teus ${fmt(total())} pedidos` : "por estares aqui")}</p>
      </div>
    </div>

    <div class=${() => (fase() === "obrigado" ? "cortina fim visivel" : "cortina fim")}>
      <div class="cartao-presente">
        <p class="titulo grande">Obrigado!</p>
        <p class="delonix">Delonix</p>
        <p class="autor">by Walter Angolar</p>
        <p class="pequeno">GDG-Luanda · Natal 2026</p>
      </div>
    </div>
  </main>`;
});

mount(Plateia, document.getElementById("app"), {});
