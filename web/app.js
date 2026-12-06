// app.js — o painel, em dxjs: sinais para o estado, um template `html` por
// componente, e os dois desenhos (árvore e timeline) em <canvas>.
//
// Fluxo: um EventSource em /api/v1/eventos recebe um `inicio` (a árvore toda) e
// depois um `quadro` a cada 500 ms. Cada quadro vai para a árvore e para a
// timeline (que se desenham sozinhas, a 60 fps) e actualiza os sinais — o dxjs
// muda só os nós do DOM que dependem do que mudou.
//
// A plateia entra pelo QR code (/plateia): o cartão «Plateia» mostra a fila, os
// aparelhos e as operadoras; a fase do palco (árvore → Pai Natal → obrigado) vem
// no quadro e decide o que se vê por cima da árvore.
//
// Teclas: Espaço inicia/pausa · ↑/↓ taxa · R rajada · C limpa · F modo palco ·
// Q QR grande · A árvore · P Pai Natal · O obrigado · E recomeçar o espectáculo.

import { signal, computed, batch, html, list, mount, component, onMount, onCleanup } from "./vendor/dxjs.js";
import { Arvore, corDoPod, nomeCurto, fmtN } from "./arvore.js";
import { Timeline } from "./timeline.js";

// ----------------------------------------------------------------- o estado

const chave = new URLSearchParams(location.search).get("chave");
const ligado = signal(false);
const pods = signal([]);
const total = signal(0);
const gerador = signal(null);
const carga = signal(null);
const limites = signal({ taxa_max: 5000, custo_max: 2000, rajada_max: 10, origens_max: 12, embutido: true, protegido: false });
const aviso = signal("");
const palco = signal(false);
const plateia = signal(null);
const podsMax = signal(0);
const qrGrande = signal(false);
const urlEditado = signal(localStorage.getItem("gdg-url-publico") ?? "");

/** O endereço que o QR leva: o editado aqui, senão o URL_PUBLICO, senão este. */
const urlPlateia = computed(() => {
  const base = (urlEditado() || limites().url_publico || location.origin).replace(/\/+$/, "");
  return `${base}/plateia`;
});
const qrSrc = computed(() => `/api/v1/qr.svg?texto=${encodeURIComponent(urlPlateia())}`);
const urlLocal = computed(() => /\/\/(localhost|127\.|\[::1\])/.test(urlPlateia()));
const fase = computed(() => plateia()?.palco?.fase ?? "espera");

const TAXAS = [0, 5, 10, 20, 30, 40, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000];
const CUSTOS = [1, 2, 5, 10, 15, 20, 30, 40, 60, 80, 100, 150, 200, 300, 500, 1000, 2000];
const indice = (tabela, v) => {
  let melhor = 0;
  tabela.forEach((x, i) => {
    if (Math.abs(x - v) < Math.abs(tabela[melhor] - v)) melhor = i;
  });
  return melhor;
};

const rpsTotal = computed(() => pods().reduce((s, p) => s + p.rps, 0));
const podsVivos = computed(() => pods().filter((p) => p.estado === "vivo").length);
const p95 = computed(() => pods().reduce((m, p) => (p.cliente && p.cliente.n ? Math.max(m, p.cliente.p95) : m), 0));
const msServidor = computed(() => {
  let n = 0;
  let soma = 0;
  for (const p of pods()) {
    n += p.rps;
    soma += p.rps * p.ms_servidor;
  }
  return n > 0 ? soma / n : 0;
});
const errosPorSeg = computed(() => {
  const g = gerador();
  if (!g) return 0;
  return (g.erros.reduce((s, [, n]) => s + n, 0) + g.descartados) / 0.5;
});

const fmt = (v, casas = 0) =>
  v == null || Number.isNaN(v) ? "—" : Number(v).toLocaleString("pt-PT", { maximumFractionDigits: casas, minimumFractionDigits: casas });
const fmtRps = (v) => fmt(v, v < 10 ? 1 : 0);
const fmtIdade = (s) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`);

let arvore = null;
let timeline = null;

// -------------------------------------------------------------- o servidor

function mostrar(texto) {
  aviso.set(texto);
  clearTimeout(mostrar.t);
  mostrar.t = setTimeout(() => aviso.set(""), 4000);
}

async function enviar(metodo, caminho, corpo) {
  const cabecalhos = { "content-type": "application/json" };
  if (chave) cabecalhos["x-chave"] = chave;
  const r = await fetch(caminho, {
    method: metodo,
    headers: cabecalhos,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  if (!r.ok) {
    let m = `HTTP ${r.status}`;
    try {
      m = (await r.json()).erro ?? m;
    } catch {
      /* corpo sem JSON */
    }
    mostrar(m);
    throw new Error(m);
  }
  return r.status === 204 ? null : r.json();
}

let editadoEm = 0;
let envioPendente = null;
/** Muda um campo da carga; o envio espera 150 ms para um slider não disparar 50 PUTs. */
function mudar(campo, valor, marca) {
  const c = carga();
  if (!c) return;
  carga.set({ ...c, [campo]: valor });
  editadoEm = Date.now();
  clearTimeout(envioPendente);
  envioPendente = setTimeout(async () => {
    try {
      const nova = await enviar("PUT", "/api/v1/carga", carga());
      carga.set(nova);
      if (marca) timeline?.marcar(marca(nova));
    } catch {
      /* já avisado */
    }
  }, 150);
}

const alternar = () => {
  const c = carga();
  if (c) mudar("ativo", !c.ativo, (n) => (n.ativo ? `▶ ${n.taxa}/s` : "■ pausa"));
};
const mudarTaxa = (passo) => {
  const c = carga();
  if (!c) return;
  const i = Math.max(0, Math.min(TAXAS.length - 1, indice(TAXAS, c.taxa) + passo));
  mudar("taxa", Math.min(TAXAS[i], limites().taxa_max), (n) => `${n.taxa}/s`);
};
async function rajada() {
  try {
    // 30 s, não 10: o HPA lê o CPU por janelas de ~15 s e só reage à segunda;
    // uma rajada curta acaba antes de ele a ver (medido no cluster kind).
    await enviar("POST", "/api/v1/carga/rajada", { fator: 4, segundos: 30 });
    timeline?.marcar("⚡ rajada ×4 · 30 s", "#ff9f1a");
    if (!carga()?.ativo) mudar("ativo", true);
  } catch {
    /* já avisado */
  }
}
async function mudarFase(f) {
  try {
    const p = await enviar("POST", "/api/v1/espectaculo", { fase: f });
    timeline?.marcar({ espera: "↺ espectáculo", arvore: "🎄 árvore", "pai-natal": "🎅 Pai Natal", obrigado: "🙏 obrigado" }[p.fase], "#ffd23f");
  } catch {
    /* já avisado */
  }
}
function editarUrl() {
  const novo = prompt("O endereço que a plateia abre (sem /plateia). Vazio = o do servidor.", urlEditado() || limites().url_publico || location.origin);
  if (novo === null) return;
  const limpo = novo.trim();
  urlEditado.set(limpo);
  if (limpo) localStorage.setItem("gdg-url-publico", limpo);
  else localStorage.removeItem("gdg-url-publico");
}
async function limpar() {
  try {
    await enviar("POST", "/api/v1/arvore/limpar");
    arvore?.limpar();
    timeline?.marcar("limpar", "#9aa0a6");
  } catch {
    /* já avisado */
  }
}

function ligar() {
  const fonte = new EventSource("/api/v1/eventos");
  fonte.addEventListener("open", () => ligado.set(true));
  fonte.addEventListener("error", () => ligado.set(false));
  fonte.addEventListener("inicio", (e) => {
    ligado.set(true);
    arvore?.inicio(JSON.parse(e.data).arvore);
  });
  fonte.addEventListener("quadro", (e) => {
    const q = JSON.parse(e.data);
    arvore?.quadro(q);
    timeline?.quadro(q);
    batch(() => {
      pods.set(q.pods);
      total.set(q.total);
      gerador.set(q.gerador);
      plateia.set(q.plateia);
      const vivos = q.pods.filter((p) => p.estado === "vivo").length;
      if (vivos > podsMax()) podsMax.set(vivos);
      // Outra janela pode ter mudado a carga; não pisar o que se está a editar.
      if (q.gerador && Date.now() - editadoEm > 1500) carga.set(q.gerador.carga);
    });
  });
  return () => fonte.close();
}

async function lerCarga() {
  try {
    const r = await fetch("/api/v1/carga");
    if (!r.ok) return;
    const j = await r.json();
    batch(() => {
      limites.set(j);
      carga.set(j.carga);
    });
  } catch {
    mostrar("o painel não respondeu a /api/v1/carga");
  }
}

function teclas(e) {
  if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
  const acoes = {
    " ": alternar,
    ArrowUp: () => mudarTaxa(1),
    ArrowDown: () => mudarTaxa(-1),
    r: rajada,
    c: limpar,
    f: () => palco.set(!palco()),
    q: () => qrGrande.set(!qrGrande()),
    a: () => mudarFase("arvore"),
    p: () => mudarFase("pai-natal"),
    o: () => mudarFase("obrigado"),
    e: () => mudarFase("espera"),
    Escape: () => qrGrande.set(false),
  };
  const acao = acoes[e.key] ?? acoes[e.key.toLowerCase()];
  if (acao) {
    e.preventDefault();
    acao();
  }
}

// ----------------------------------------------------------- os componentes

const rotuloEstado = { vivo: "vivo", "a-drenar": "a drenar", perdido: "perdido" };

/** Uma linha por pod. O `list` desenha-a uma vez por pod; os valores lêem o sinal. */
function linhaPod(nome) {
  const p = () => pods().find((x) => x.pod === nome);
  const limite = () => p()?.limite ?? null;
  return html`<li class="pod">
    <span class="ponto" ref=${(el) => (el.style.background = corDoPod(nome))}></span>
    <div class="pod-cabeca">
      <span class="pod-nome" title=${nome}>${nomeCurto(nome)}</span>
      <span class=${() => `estado ${p()?.estado ?? ""}`}>${() => rotuloEstado[p()?.estado] ?? ""}</span>
      <span class="idade">${() => fmtIdade(p()?.idade_s ?? 0)}</span>
    </div>
    <div class="pod-numeros">
      <span><b>${() => fmtRps(p()?.rps ?? 0)}</b> ped/s</span>
      <span><b>${() => (p()?.cliente ? fmt(p().cliente.p95) : "—")}</b> ms p95</span>
      <span><b>${() => fmt(p()?.em_curso ?? 0)}</b> em curso</span>
    </div>
    <div class="cpu">
      <meter min="0" .max=${() => limite() ?? 1} .high=${() => (limite() ?? 1) * 0.8} .optimum=${0} .value=${() => p()?.cpu ?? 0}></meter>
      <span>${() => (limite() ? `${fmt(p()?.cpu ?? 0, 2)} / ${fmt(limite(), 2)} núcleos` : `${fmt(p()?.cpu ?? 0, 2)} núcleos`)}</span>
      <span class=${() => ((p()?.throttle ?? 0) > 0.05 ? "travado sim" : "travado")}>${() => `travado ${fmt((p()?.throttle ?? 0) * 100)}%`}</span>
    </div>
  </li>`;
}

function controlos() {
  const c = () => carga() ?? { ativo: false, taxa: 0, custo: 0, origens: 1, assimetria: 0 };
  return html`<section class="cartao">
    <header class="cartao-cabeca">
      <h2>Gerador de carga</h2>
      <button class=${() => (c().ativo ? "botao parar" : "botao iniciar")} @click=${alternar}>
        ${() => (c().ativo ? "■ Pausar" : "▶ Iniciar")}
      </button>
    </header>
    <label class="campo">
      <span>Taxa <output>${() => `${fmt(c().taxa)} pedidos/s`}</output></span>
      <input type="range" min="0" .max=${TAXAS.length - 1} step="1" .value=${() => indice(TAXAS, c().taxa)}
        @input=${(e) => mudar("taxa", Math.min(TAXAS[+e.target.value], limites().taxa_max), (n) => `${n.taxa}/s`)} />
    </label>
    <label class="campo">
      <span>Custo por pedido <output>${() => `${fmt(c().custo)} mil SHA-256`}</output></span>
      <input type="range" min="0" .max=${CUSTOS.length - 1} step="1" .value=${() => indice(CUSTOS, c().custo)}
        @input=${(e) => mudar("custo", Math.min(CUSTOS[+e.target.value], limites().custo_max), (n) => `custo ${n.custo}`)} />
      <small>${() => (msServidor() > 0 ? `≈ ${fmt(msServidor(), 1)} ms dentro do pod (o trabalho e a espera pela vez)` : "")}</small>
    </label>
    ${() =>
      limites().embutido
        ? html`<label class="campo">
            <span>Origens (IPs 127.0.0.x) <output>${() => fmt(c().origens)}</output></span>
            <input type="range" min="1" .max=${() => limites().origens_max} step="1" .value=${() => c().origens}
              @input=${(e) => mudar("origens", +e.target.value)} />
          </label>`
        : html`<div class="campo">
            <span>Clientes (um IP cada) <output>${() => fmt(gerador()?.clientes.length ?? 0)}</output></span>
            <ul class="clientes">${list(
              () => gerador()?.clientes ?? [],
              (k) => k.nome,
              (k) => html`<li><b>${k.nome}</b> <code>${() => (gerador()?.clientes.find((x) => x.nome === k.nome) ?? k).ip}</code>
                <span>${() => `${fmtRps((gerador()?.clientes.find((x) => x.nome === k.nome) ?? k).taxa)}/s`}</span></li>`,
            )}</ul>
          </div>`}
    <label class="campo">
      <span>Assimetria <output>${() => fmt(c().assimetria, 1)}</output></span>
      <input type="range" min="0" max="3" step="0.1" .value=${() => c().assimetria}
        @input=${(e) => mudar("assimetria", +e.target.value)} />
      <small>0 = todos os IPs pedem igual · 2 = um IP domina</small>
    </label>
    <div class="botoes">
      <button class="botao" @click=${rajada}>${() => {
        const r = gerador()?.rajada_restante_s ?? 0;
        return r > 0 ? `⚡ rajada (${Math.ceil(r)} s)` : "⚡ Rajada ×4";
      }}</button>
      <button class="botao" @click=${limpar}>Limpar árvore</button>
      <button class="botao" @click=${() => palco.set(!palco())}>Modo palco</button>
    </div>
    <p class="estado-gerador">${() => {
      const g = gerador();
      if (!g) return "";
      return `${fmt(g.taxa_efectiva)} alvo · ${fmt(g.em_voo)} em voo · ${fmt(errosPorSeg())} erros/s`;
    }}</p>
  </section>`;
}

const fmtMinSeg = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Um aparelho por tipo, com o ícone. */
function aparelhos(a) {
  if (!a) return "";
  return [a.telemoveis && `📱 ${fmt(a.telemoveis)}`, a.tablets && `📲 ${fmt(a.tablets)}`, a.pcs && `💻 ${fmt(a.pcs)}`].filter(Boolean).join("  ") || "—";
}

function cartaoPlateia() {
  const pl = () => plateia();
  const pub = () => pl()?.publico;
  return html`<section class="cartao plateia">
    <header class="cartao-cabeca">
      <h2>Plateia</h2>
      <span class=${() => `fase fase-${fase()}`}>${() =>
        ({ espera: "à espera", arvore: "🎄 árvore", "pai-natal": "🎅 Pai Natal", obrigado: "🙏 obrigado" })[fase()]}</span>
    </header>
    <div class="qr-linha">
      <img class="qr-mini" alt="QR code da página da plateia" .src=${qrSrc} @click=${() => qrGrande.set(true)} title="Q: QR grande" />
      <div class="qr-texto">
        <code @click=${editarUrl} title="mudar o endereço">${urlPlateia}</code>
        ${() => (urlLocal() ? html`<small class="alerta">Este endereço só abre nesta máquina: muda-o (clica) para o do túnel ou o IP da rede.</small>` : "")}
        <small>${() => (pl()?.base_operadoras ? `operadoras: ${fmt(pl().base_operadoras)} intervalos` : "sem base de operadoras (make asn)")}</small>
      </div>
    </div>
    <div class="numeros">
      <div><b>${() => fmtRps(pub()?.aceites_s ?? 0)}</b><span>toques/s</span></div>
      <div class=${() => ((pub()?.recusados_s ?? 0) > 0 ? "mau" : "")}><b>${() => fmtRps(pub()?.recusados_s ?? 0)}</b><span>recusados/s</span></div>
      <div><b>${() => fmtRps(pl()?.despachados_s ?? 0)}</b><span>para os pods/s</span></div>
    </div>
    <div class="fila">
      <span>Fila <output>${() => `${fmt(pl()?.fila ?? 0)} / ${fmt(pl()?.fila_max ?? 0)}`}</output></span>
      <meter min="0" .max=${() => pl()?.fila_max ?? 1} .high=${() => (pl()?.fila_max ?? 1) * 0.7} .optimum=${0} .value=${() => pl()?.fila ?? 0}></meter>
      <small>${() => {
        const p = pl();
        if (!p) return "";
        const t = p.despachados_s > 0 ? p.fila / p.despachados_s : 0;
        return `tecto ${fmt(p.taxa_max)}/s · ${fmt(p.em_voo)}/${fmt(p.concorrencia)} nos pods${t > 1 ? ` · esvazia em ~${fmtMinSeg(t)}` : ""}`;
      }}</small>
    </div>
    <p class="aparelhos">${() => `${aparelhos(pub()?.aparelhos)}  ·  ${fmt(pub()?.ips ?? 0)} IPs  ·  ${fmt(pub()?.aceites ?? 0)} toques`}</p>
    <ul class="operadoras">${list(
      () => (pub()?.operadoras ?? []).map((o) => o.nome),
      (n) => n,
      (n) => {
        const o = () => pub()?.operadoras.find((x) => x.nome === n);
        return html`<li><span>${n}</span><b>${() => fmt(o()?.aceites ?? 0)}</b><small>${() => `${fmt(o()?.ips ?? 0)} IP`}</small></li>`;
      },
    )}</ul>
    <ol class="ranking">${list(
      () => (pub()?.origens ?? []).slice(0, 8).map((o) => o.ip),
      (ip) => ip,
      (ip) => {
        const o = () => pub()?.origens.find((x) => x.ip === ip);
        return html`<li><code>${ip}</code><span class="op">${() => o()?.operadora ?? ""}</span>
          <span class="ap">${() => aparelhos(o()?.aparelhos)}</span><b>${() => fmt(o()?.aceites ?? 0)}</b></li>`;
      },
    )}</ol>
    <div class="botoes">
      <button class="botao" @click=${() => mudarFase("arvore")} title="A">🎄 Árvore</button>
      <button class="botao" @click=${() => mudarFase("pai-natal")} title="P">🎅 Pai Natal</button>
      <button class="botao" @click=${() => mudarFase("obrigado")} title="O">🙏 Obrigado</button>
      <button class="botao" @click=${() => mudarFase("espera")} title="E">↺</button>
    </div>
  </section>`;
}

/** Por cima da árvore: a contagem até ao Pai Natal, o QR grande e o obrigado. */
function sobreposicoes() {
  const pl = () => plateia();
  return html`
    ${() => {
      const p = pl()?.palco;
      if (!p) return "";
      if (p.fase === "espera")
        return html`<div class="chip chip-espera">📱 Aponta a câmara ao QR e carrega no botão!</div>`;
      if (p.fase === "arvore" && p.proxima_em_s != null)
        return html`<div class="chip">🎅 O Pai Natal chega em <b>${fmtMinSeg(p.proxima_em_s)}</b></div>`;
      return "";
    }}
    <div class=${() => (palco() && fase() !== "obrigado" ? "qr-canto" : "qr-canto escondido")} @click=${() => qrGrande.set(true)}>
      <img alt="QR code" .src=${qrSrc} />
      <span>${() => urlPlateia().replace(/^https?:\/\//, "")}</span>
    </div>
    <div class=${() => (qrGrande() ? "qr-grande visivel" : "qr-grande")} @click=${() => qrGrande.set(false)}>
      <div class="qr-cartao">
        <h1>🎄 Entra na árvore!</h1>
        <img alt="QR code da página da plateia" .src=${qrSrc} />
        <p class="qr-url">${urlPlateia}</p>
        <p>Abre no telemóvel, carrega no botão e vê o teu IP crescer na árvore.</p>
      </div>
    </div>
    <div class=${() => (fase() === "obrigado" ? "obrigado visivel" : "obrigado")}>
      <div class="obrigado-caixa">
        <p class="ob-titulo">Obrigado!</p>
        <p class="ob-delonix">Delonix</p>
        <p class="ob-autor">by Walter Angolar</p>
        <div class="ob-numeros">
          <div><b>${() => fmtN(total())}</b><span>pedidos servidos</span></div>
          <div><b>${() => fmt(pl()?.publico?.aparelhos ? pl().publico.aparelhos.telemoveis + pl().publico.aparelhos.tablets + pl().publico.aparelhos.pcs : 0)}</b><span>aparelhos</span></div>
          <div><b>${() => fmt(pl()?.publico?.ips ?? 0)}</b><span>IPs</span></div>
          <div><b>${() => fmt(podsMax())}</b><span>pods no pico</span></div>
        </div>
        <p class="ob-rodape">${() => {
          const ops = (pl()?.publico?.operadoras ?? []).slice(0, 3).map((o) => o.nome);
          return ops.length ? `vieram de ${ops.join(", ")}` : "";
        }}</p>
        <p class="ob-gdg">GDG-Luanda · seiva + dxjs · Natal 2026</p>
      </div>
    </div>`;
}

const DICAS = [
  "kubectl -n gdg scale deploy/arvore --replicas=3",
  "kubectl -n gdg scale sts/cliente --replicas=8",
  "kubectl -n gdg apply -f deploy/k8s/hpa.yaml",
  "kubectl -n gdg get hpa,pods -w",
];

function dicas() {
  const copiar = (texto) => () => {
    navigator.clipboard?.writeText(texto).then(() => mostrar("copiado"), () => {});
  };
  return html`<section class="cartao dicas">
    <h2>No cluster</h2>
    ${DICAS.map((d) => html`<code @click=${copiar(d)} title="copiar">${d}</code>`)}
  </section>`;
}

const App = component(() => {
  let canvasArvore;
  let canvasTimeline;
  onMount(() => {
    arvore = new Arvore(canvasArvore);
    timeline = new Timeline(canvasTimeline);
    lerCarga();
    const desligar = ligar();
    window.addEventListener("keydown", teclas);
    onCleanup(() => {
      desligar();
      window.removeEventListener("keydown", teclas);
    });
  });
  return html`<div class=${() => (palco() ? "app palco" : "app")}>
    <header class="topo">
      <div class="marca"><b>GDG-Luanda</b> <span>· a árvore de Natal dos pedidos</span> <small>seiva + dxjs · Delonix</small></div>
      <div class="metricas">
        <div><b>${() => fmt(total())}</b><span>pedidos</span></div>
        <div><b>${() => fmtRps(rpsTotal())}</b><span>pedidos/s</span></div>
        <div><b>${() => fmt(p95())}</b><span>ms p95</span></div>
        <div><b>${() => fmt(podsVivos())}</b><span>pods</span></div>
      </div>
      <div class=${() => (ligado() ? "ligacao viva" : "ligacao")}>${() => (ligado() ? "ao vivo" : "a religar…")}</div>
    </header>
    <main class="centro">
      <div class="tela"><canvas ref=${(el) => (canvasArvore = el)}></canvas>${sobreposicoes()}</div>
      <aside class="lado">
        ${cartaoPlateia()}
        ${controlos()}
        <section class="cartao">
          <h2>Pods <small>${() => `${fmt(podsVivos())} vivos`}</small></h2>
          <ul class="pods">${list(() => pods().map((p) => p.pod), (n) => n, (n) => linhaPod(n))}</ul>
          ${() => (pods().length === 0 ? html`<p class="vazio">À espera do primeiro relato de um trabalhador…</p>` : "")}
        </section>
        ${dicas()}
      </aside>
    </main>
    <footer class="linha"><canvas ref=${(el) => (canvasTimeline = el)}></canvas></footer>
    <div class=${() => (aviso() ? "aviso visivel" : "aviso")}>${() => aviso()}</div>
  </div>`;
});

mount(App, document.getElementById("app"), {});
