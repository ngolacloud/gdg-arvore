# gdg-arvore — a árvore de Natal dos pedidos

> **Um caso de uso do Delonix, do `delonix init` à Internet.** Gerado com
> `delonix init -t rust`, construído pelo Delonix sem Docker, posto num cluster
> Kubernetes que o Delonix cria, e publicado na Internet com um túnel do
> Delonix. Cada passo é um **Kind** do manifesto, num ficheiro deste repositório.

| Documentação oficial | |
|---|---|
| **Delonix** | [ngolacloud.github.io/delonix](https://ngolacloud.github.io/delonix/) · [Kinds e templates](https://ngolacloud.github.io/delonix/kinds.html) · [código](https://github.com/ngolacloud/delonix) |
| **seiva** (o servidor, em Rust) | [docs.rs/seiva-server](https://docs.rs/seiva-server) · [docs.rs/seiva-http](https://docs.rs/seiva-http) · [código](https://github.com/ngolacloud/seiva) |
| **dxjs** (a interface, sem build) | [ngolacloud.github.io/dxjs](https://ngolacloud.github.io/dxjs/) · [guia](https://ngolacloud.github.io/dxjs/docs.html) · [componentes](https://ngolacloud.github.io/dxjs/components.html) · [código](https://github.com/ngolacloud/dxjs) |

Uma app para a palestra do GDG-Luanda (12 de Dezembro de 2026) sobre o **Delonix**. Recebe pedidos e
desenha-os, em tempo real, como uma **árvore de Natal**. Ao centro, numa fita,
está **GDG-Luanda (Delonix)** e o total de pedidos.

- Cada **IP** que faz pedidos é uma bola pendurada. O tamanho segue os pedidos,
  por isso o IP que mais pede cresce mais depressa.
- Cada **pod** que os serve é um festão de luzes na sua cor. As cores de cada
  bola são as dos pods que a serviram.
- O pinheiro cresce com o total e a estrela brilha com os pedidos por segundo.
- Por baixo, uma timeline mostra os pedidos por segundo de cada pod, a latência
  p95, a fila da plateia e os momentos em que entram e saem pods.

A **plateia** entra pelo QR code. A página `/plateia` tem um botão que sorteia
um número entre 100 e 1500 e dispara esse número de pedidos, como uma pequena
rajada. O painel aceita até 10 000 por segundo, guarda-os numa fila e
entrega-os aos pods ao ritmo que eles aguentam. O painel sabe se cada pedido
vem de um telemóvel ou de um PC, e de que operadora (Unitel, Movicel,
Africell…). Dois minutos depois do primeiro toque, o **Pai Natal** atravessa o
ecrã a largar presentes para a plateia, e cada telemóvel recebe o seu. No fim
aparece **Obrigado! Delonix, by Walter Angolar**.

Serve para explorar a carga de **um** contentor num cluster Kubernetes (com um
tecto de CPU baixo, a latência dispara e o cgroup começa a travar) e depois
escalá-lo **horizontalmente**. Cada pod novo acende um festão novo, a fila
esvazia mais depressa e a latência volta a descer.

- **Backend:** Rust sobre o [seiva](https://github.com/ngolacloud/seiva) 0.2.6.
  O seiva dá o ciclo de vida (pronto → SIGTERM → drain → fecho) e as camadas
  HTTP (request-id, cabeçalhos de segurança, limites).
- **Frontend:** [dxjs](https://github.com/ngolacloud/dxjs) v1.5.0, sem build,
  sob um CSP estrito (`script-src 'self'`, sem `unsafe-*`). A árvore e a
  timeline são Canvas 2D.
- **Projecto:** gerado com `delonix init -t rust` e adaptado.

## Do zero à Internet, passo a passo

O que é preciso no portátil: o **Delonix 0.2.1** (`delonix version`), o
`kubectl`, o `cloudflared` (para o túnel) e o `make`. O Rust só é preciso para
desenvolver: a imagem compila-se dentro do build do Delonix.

```text
 delonix init -t rust      o projecto (Delonixfile, manifest, CI, testes)
        │
 kind: Image               deploy/delonix/imagem.yaml     a imagem, sem Docker
        │
 kind: Container           delonix-manifest.yaml          (opcional) a app numa máquina
        │
 kind: KubernetesCluster   deploy/delonix/cluster.yaml    o cluster, em contentores
        │
 delonix cluster load      a imagem entra nos nós, sem registry
        │
 kubectl apply -k          deploy/k8s/                    painel, trabalhadores, clientes
        │
 kind: Gateway             deploy/delonix/publicar.yaml   o URL público https://…
```

### 0. O projecto nasce do `delonix init`

```sh
delonix init -t rust gdg-arvore     # já feito: é a origem deste repositório
```

O modelo `rust` trouxe o `Delonixfile` (build em várias fases até uma imagem
mínima), o `delonix-manifest.yaml`, o `Dockerfile`, a CI (GitHub e GitLab), os
testes e os ADR. A app foi depois escrita por cima: o backend em seiva, a
página em dxjs.

### 1. A base de operadoras

```sh
make asn       # iptoasn.com, domínio público, 11 MB para dados/ (a imagem leva-a)
```

### 2. A imagem: `kind: Image`

```sh
delonix stack apply -f deploy/delonix/imagem.yaml
delonix images | grep gdg-arvore
```

O Delonix lê o `Delonixfile`, compila o binário em release numa fase de build e
copia-o, com a página e a base de operadoras, para uma imagem de ~40 MB.

> **O `kind: Image` só cria a imagem se ela faltar** (o `plan` mostra-o com `!`,
> *ensure-present*), e nunca a reconstrói. Depois de mudar o código:
> `make image` (`delonix build -t gdg-arvore:dev .`).

### 3. Numa máquina, sem cluster: `kind: Container` (opcional)

```sh
delonix stack apply          # lê o delonix-manifest.yaml
# http://localhost:8000/
delonix stack destroy        # parar
```

O modo `tudo` junta o painel e o trabalhador num só contentor, com 1 CPU.
Serve para ver a app antes de haver cluster.

### 4. O cluster: `kind: KubernetesCluster`

```sh
make cluster          # delonix cluster apply -f deploy/delonix/cluster.yaml
delonix cluster health gdg
kubectl config get-contexts delonix-gdg
```

Um cluster Kubernetes **local, em contentores**, sem Docker e sem o binário
`kind`. O manifesto fixa a versão (`k8sVersion: "1.37.0"`, a mesma da imagem do
nó). Sem ela, o kubeadm vai à Internet buscar a última patch e descarrega o
control-plane outra vez, o que numa rede lenta passou dos 25 minutos. É o que
faz o `delonix cluster create --name gdg`, que cria o mesmo cluster sem
ficheiro. Com a versão fixada, medido neste portátil: o cluster ficou pronto em
**3 minutos**, e da rede só veio a imagem `pause`.

O `cluster apply` muda o contexto actual do `kubectl` para `delonix-gdg`. O
Makefile leva sempre `--context delonix-gdg`, para um manifesto nunca ir parar
a outro cluster da máquina. O roteiro, mais abaixo, escreve `kubectl -n gdg`
para caber no ecrã: confirmar antes com `kubectl config current-context`.

Se o cluster `gdg` já existe, o `apply` recusa («node already exists») e não
mexe em nada.

**Criar o cluster antes de ir para a sala.** Depois, `delonix cluster stop --name gdg`
e `delonix cluster start --name gdg` param-no e retomam-no sem o reconstruir. O
`start` só volta quando o nó está `Ready` e a API responde, e vai escrevendo os
estados pelo caminho (`starting` → `not-ready` → `ready`): o `kubectl` seguinte
já encontra o cluster a responder.

### 5. A imagem entra no cluster

```sh
delonix cluster load --name gdg gdg-arvore:dev
```

Copia a imagem do Delonix para os nós, sem registry. Os manifestos usam
`imagePullPolicy: IfNotPresent`: a imagem já está no nó, e o cluster nunca a
procura num registry.

### 6. O deploy

```sh
kubectl --context delonix-gdg apply -k deploy/k8s
kubectl --context delonix-gdg -n gdg rollout status deploy/arvore
kubectl --context delonix-gdg -n gdg get pods
```

O `make k8s` faz os passos 2 (sempre com `delonix build`), 5 e 6 de uma vez.

| Objecto | O quê |
|---|---|
| `deploy/painel` | 1 réplica: o painel, a página da plateia, a fila |
| `deploy/arvore` | os trabalhadores (250m de CPU cada); é este que se escala |
| `sts/cliente` | 6 clientes, um IP cada, para a carga do gerador |
| `deploy/k8s/hpa.yaml` | o HPA, à parte (`make hpa`) |

### 7. Abrir o painel

```sh
# o painel em http://127.0.0.1:18090/ (fica a correr; o resto noutro terminal)
systemd-inhibit --what=sleep:idle:handle-lid-switch --who=gdg-arvore --why=palestra \
  delonix cluster --name gdg port-forward -n gdg --address 127.0.0.1 svc/painel 18090:8000
```

O `delonix cluster --name gdg …` passa o resto ao `kubectl` do cluster `gdg`.
O `make painel` faz o mesmo com o `kubectl --context delonix-gdg`.

**Com o `systemd-inhibit` à frente, o portátil não suspende** enquanto o painel
corre, nem ao fechar a tampa (`systemd-inhibit --list` mostra-o como
`gdg-arvore`). Uma suspensão congela o etcd e o apiserver morre por timeout.
Aconteceu aqui: o portátil suspendeu 15 minutos, e o cluster demorou a voltar
sozinho, com o controller-manager e o scheduler reiniciados. Sem o
`systemd-inhibit`, a protecção desaparece.

O Delonix corre o kind **sem root**: do cluster, só a API é publicada no
portátil (`127.0.0.1:36443`), e o IP do nó não se alcança daqui. Por isso o
NodePort `30090` não serve, e o painel abre-se com `port-forward`. A porta é
`PORTA_PAINEL`, 18090 por omissão. O painel tem uma réplica, por isso o
`port-forward` não esconde nada. **Para os trabalhadores, não usar
`port-forward`**: liga-se a UM pod, e escalar não mudaria nada.

### 8. Publicar na Internet: `kind: Gateway`

```sh
delonix stack apply -f deploy/delonix/publicar.yaml   # abre o túnel (o `make publicar`)
delonix get gateways           # o URL público, https://<palavras>.trycloudflare.com
```

Um túnel de **saída** até à porta do passo 7: sem IP público, sem abrir portas
no router, sem certificado (o fornecedor serve HTTPS). Colar o URL no cartão
**Plateia** do painel (clicar no URL) e o QR code passa a apontar para lá. O
túnel traz o IP de cada telemóvel no `X-Forwarded-For`, e o painel confia nele
(`SEIVA_TRUST_FORWARDED_FOR=true`): cada pessoa aparece com o seu IP e a sua
operadora.

Provado neste portátil: o túnel abriu em 21 s, e pelo URL público a página da
plateia respondeu, o `/api/v1/eu` deu o IP público real e a operadora, e um
toque entrou na fila (202).

**Esperar ~30 s antes de abrir o URL.** O nome `….trycloudflare.com` acabado
de criar leva uns segundos a existir no DNS. Quem o abrir cedo demais recebe
«não encontrado», e o resolvedor guarda essa resposta durante minutos. Foi o
que aconteceu aqui: o DNS da Cloudflare já tinha o nome, e o deste portátil
ainda dizia que não. Por isso, abrir o túnel e esperar um pouco antes de
mostrar o QR.

O túnel rápido da Cloudflare não precisa de conta, mas o URL muda cada vez que
abre: abri-lo **antes** de mostrar o QR e não o fechar durante a palestra. O
`provider` troca-se por `pinggy` (só precisa do `ssh`) ou `ngrok` sem mudar mais
nada. No fim:

```sh
delonix delete gateways gdg-arvore-publico   # fecha o túnel (o `make despublicar`)
```

### 9. Escalar

```sh
kubectl --context delonix-gdg -n gdg scale deploy/arvore --replicas=6
```

Medido neste portátil, com a fila da plateia cheia: **1 pod serviu ~220
pedidos/s** (fila a 17 000, «esvazia em ~1:25»); **6 pods serviram ~800/s**, e
a fila desceu para 4 700 em segundos. Na árvore, cada pod novo acende um festão.

### 10. Arrumar

```sh
delonix delete gateways gdg-arvore-publico   # fecha o túnel
delonix cluster stop --name gdg        # pára o cluster, sem perder nada
delonix cluster destroy gdg            # ou apaga-o de vez
```

### Os Kinds deste repositório

| Kind | Ficheiro | Aplicar com |
|---|---|---|
| `Image` | [`deploy/delonix/imagem.yaml`](deploy/delonix/imagem.yaml) | `delonix stack apply -f …` |
| `Container` | [`delonix-manifest.yaml`](delonix-manifest.yaml) | `delonix stack apply` |
| `KubernetesCluster` | [`deploy/delonix/cluster.yaml`](deploy/delonix/cluster.yaml) | `delonix cluster apply -f …` |
| `Gateway` | [`deploy/delonix/publicar.yaml`](deploy/delonix/publicar.yaml) (cluster) · [`delonix-tunnel.yaml`](delonix-tunnel.yaml) (modo `tudo`, porta 8000) | `delonix stack apply -f …` |

Antes de aplicar: `delonix stack validate --strict -f <ficheiro>` valida sem
tocar em nada, e `delonix plan -f <ficheiro>` diz o que mudaria.

## Os quatro modos

O mesmo binário, escolhido por `MODO`:

| Modo | No cluster | Faz |
|---|---|---|
| `trabalhador` | Deployment `arvore`, N réplicas | Responde a `GET /api/v1/pedido` gastando CPU (SHA-256) e relata ao painel 4×/s: pedidos por IP, CPU, throttling, memória |
| `painel` | Deployment `painel`, 1 réplica | Junta os relatos, guarda a carga pedida, serve as páginas e o SSE, e é a entrada da plateia (tecto, fila, despacho) |
| `cliente` | StatefulSet `cliente`, um IP por pod | Dispara pedidos contra o Service `arvore`, à taxa que o painel lhe dá |
| `tudo` | — (a máquina) | Trabalhador e painel num processo; a carga sai de `127.0.0.2`, `.3`, … (um IP por origem) |

**A origem de um pedido é o IP do cliente**, ou seja, o par TCP. Atrás de um
ingress ou túnel de confiança, com `SEIVA_TRUST_FORWARDED_FOR=true`, passa a ser
o **último** salto de `X-Forwarded-For`, o que o proxy acrescentou. Os
anteriores vêm do cliente, que os pode forjar: provado pelo túnel, onde um
`X-Forwarded-For` inventado chegava à árvore como outra operadora. Sem essa
variável o cabeçalho é ignorado. Ver
[ADR 0002](docs/adr/0002-a-origem-e-o-ip.md).

## Na máquina, para desenvolver

```sh
make asn                              # uma vez: a base IP→operadora
make dev                              # PORT=8000, serve a página de web/ (editar e recarregar)
# ou, se a 8000 estiver ocupada:
PORT=8001 WEB_DIR=web cargo run
```

Abrir `http://localhost:8000/`, carregar em **▶ Iniciar**, e subir a taxa.

### O HPA

O `deploy/k8s/hpa.yaml` precisa do metrics-server, que um cluster kind não
traz. Para o instalar **antes** da palestra, porque a rede da sala pode falhar:

```sh
kubectl --context delonix-gdg apply -f https://github.com/kubernetes-sigs/metrics-server/releases/download/v0.9.1/components.yaml
kubectl --context delonix-gdg -n kube-system patch deploy metrics-server --type=json \
  -p '[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'
kubectl --context delonix-gdg -n kube-system rollout status deploy/metrics-server --timeout=180s
kubectl --context delonix-gdg top pods -n gdg
```

A versão fica fixada (`v0.9.1`, a validada com o k8s 1.37.0 deste cluster), em vez
do `latest`, para que a palestra não mude se sair uma versão nova. Sem o patch
`--kubelet-insecure-tls`, o metrics-server não fala com o kubelet do kind. O
rollout demora ~40 s, e o `top` responde uns segundos depois.

## A plateia

O cartão **Plateia** do painel tem o QR code. **Q** mostra-o em grande, por
cima da árvore, e no modo palco (**F**) fica um QR pequeno num canto. O QR leva
a `<endereço>/plateia`, onde `<endereço>` é, por esta ordem: o que se escreveu
no painel (clicar no URL do cartão), o `URL_PUBLICO`, ou o endereço do próprio
painel. Se for `localhost`, o cartão avisa, porque um telemóvel não o abre.

Cada toque passa por três portas ([ADR 0004](docs/adr/0004-a-entrada-da-plateia.md)):

1. **até 10 000 toques/s** (`PLATEIA_TAXA_MAX`). Acima disto: 429, e a página
   volta a tentar;
2. **uma fila de 200 000** (`PLATEIA_FILA_MAX`). O telemóvel recebe 202 logo,
   por isso para a plateia tudo acontece de uma vez. Com a fila cheia: 503, e a
   página volta a tentar;
3. **64 pedidos nos pods ao mesmo tempo** (`PLATEIA_CONCORRENCIA`). A fila
   esvazia ao ritmo dos pods. O cartão mostra a profundidade e quanto falta, e a
   timeline desenha-a a dourado. Escalar o Deployment esvazia-a mais depressa.

### Como os telemóveis chegam ao painel

| Caminho | Como | O que a árvore vê |
|---|---|---|
| **Túnel** (recomendado) | o painel do passo 7 e `delonix stack apply -f deploy/delonix/publicar.yaml` (o `kind: Gateway`, passo 8); o URL `https://….trycloudflare.com` vai para o QR | O IP público de cada telemóvel (vem no `X-Forwarded-For`; o painel tem `SEIVA_TRUST_FORWARDED_FOR=true`) e a **operadora** |
| **Rede da sala** | Telemóveis e portátil na mesma Wi-Fi, e a porta do painel aberta na rede (ver abaixo) | O IP privado de cada telemóvel (`192.168.…`): uma bola por pessoa, operadora «rede local» |

Duas coisas a saber antes de subir ao palco:

- **NAT e CGNAT juntam pessoas num IP.** Pelo túnel, quem está na Wi-Fi da sala
  aparece com o IP da sala, todos na mesma bola. Pelos dados móveis, o CGNAT da
  Unitel ou da Africell junta vários telemóveis em poucos IPs. O painel conta os
  aparelhos atrás de cada IP (📱 9 · 💻 2), e isso também é uma lição sobre
  redes. Para ver as operadoras, pedir à sala para **desligar a Wi-Fi** e usar
  os dados móveis.
- **A rede da sala e o cluster kind.** Nem o portátil alcança o nó kind do
  delonix, quanto mais os telemóveis. Com
  `kubectl port-forward --address 0.0.0.0 svc/painel 18090:8000` a Wi-Fi da
  sala chega ao painel, mas o `port-forward` não leva o IP de quem pede, e
  todos aparecem como `127.0.0.1`, «esta máquina». O túnel junta o
  `X-Forwarded-For` antes do `port-forward`, por isso é o caminho recomendado.
- **O `port-forward` cai** quando o pod do painel reinicia (um `make k8s`, por
  exemplo). Voltar a correr o `port-forward` do passo 7: o túnel continua a apontar para a
  mesma porta e o URL do QR não muda.

A base de operadoras é a do [iptoasn.com](https://iptoasn.com) (domínio
público), lida do disco no arranque: `make asn` descarrega-a para `dados/`, e a
imagem leva-a. Nenhum IP da plateia sai do portátil.

### As fases do palco

| Fase | Quando | No ecrã | No telemóvel |
|---|---|---|---|
| espera | até ao primeiro toque | «Aponta a câmara ao QR» | o botão |
| árvore | do primeiro toque até aos 120 s | a contagem até ao Pai Natal | o botão |
| Pai Natal | 30 s | o trenó a largar presentes com o IP e a operadora de cada um | 🎅 «O Pai Natal deixou-te um presente!» |
| obrigado | no fim | **Obrigado! Delonix, by Walter Angolar**, com os números da sessão | o mesmo |

Teclas: **A** árvore (e fica: o Pai Natal não volta sozinho) · **P** Pai Natal
agora · **O** obrigado · **E** recomeçar (volta à espera). Os tempos mudam com
`ESPECTACULO_ARVORE_S` e `ESPECTACULO_PAI_NATAL_S`.

## Roteiro da demonstração

1. **Um pod.** O painel abre com `arvore` a 1 réplica e 6 clientes. Carregar
   em ▶ Iniciar a 50 pedidos/s: a árvore cresce, e a bola do `cliente-0` (o IP
   com mais peso) incha mais depressa.
2. **A carga de um contentor.** Subir para 300/s (↑ no teclado). O pod tem
   250m de CPU e satura a ~100/s com o custo por omissão. No cartão do pod, o
   CPU bate no tecto e o «travado» (throttling do cgroup) fica vermelho. Na
   timeline, a linha branca da p95 dispara. Isto é malha aberta: os pedidos não
   esperam uns pelos outros, por isso a fila e a latência crescem como com
   utilizadores reais.
3. **Escalar à mão.** `kubectl -n gdg scale deploy/arvore --replicas=4`. Na
   timeline aparece uma marca (`+ 3 pods` quando entram juntos), cada pod novo
   acende um festão, as bolas ganham fatias de cores novas e a p95 volta a
   descer. Os clientes trocam de ligação de 2 em 2 s. Sem isso, as ligações
   keep-alive ficariam presas aos pods antigos, porque o Service reparte
   ligações, não pedidos.
4. **A plateia.** Pausar o gerador, voltar a 1 réplica, **C** para limpar e
   **Q** para o QR grande. Cada telemóvel dispara entre 100 e 1500 pedidos e
   acaba em segundos. A árvore enche-se de bolas (uma por IP, com a operadora e
   os aparelhos ao lado). A fila dourada sobe na timeline, porque um pod sozinho
   não dá conta.
5. **Escalar para esvaziar a fila.** `kubectl -n gdg scale deploy/arvore
   --replicas=6`. Acendem-se festões novos, as bolas ganham as cores dos pods
   novos, a fila desce mais depressa e o «esvazia em» encurta.
6. **O Pai Natal.** Dois minutos depois do primeiro toque, o trenó atravessa o
   ecrã e larga um presente para cada IP da sala. Nos telemóveis aparece o
   presente. (**P** para o chamar mais cedo.)
7. **O HPA decide.** `make hpa`, voltar a 1 réplica, pôr o gerador a
   **30 pedidos/s** e carregar em ⚡ Rajada (×4 durante 30 s).
   `kubectl -n gdg get hpa,pods -w` mostra a subida. Medido no cluster: o pod
   fica a ~50 % de CPU (o alvo é 70 %), a rajada leva-o aos 100 %, e o HPA sobe
   para 2 pods ~45 s depois de carregar no botão. Acabada a rajada, desce para
   1 cerca de 2 minutos depois: o pod que sai aparece «a drenar», o festão pisca
   e cai. O seiva tira a prontidão e espera 5 s antes de fechar, e a timeline
   fica sem erros vermelhos.

   **A taxa base conta.** A 40/s o pod fica a ~70 %, mesmo no alvo, e depois da
   rajada o HPA não volta a 1. A 60/s um pod sozinho já passa do alvo, e o HPA
   oscila entre 1 e 3. O HPA lê o CPU por janelas de ~15 s, por isso uma rajada
   de 10 s acabava antes de ele a ver.
8. **Obrigado.** **O** (ou espera-se pelo fim do Pai Natal).

Teclas no painel: **Espaço** inicia/pausa · **↑/↓** taxa · **R** rajada ·
**C** limpa a árvore · **F** modo palco (só a árvore e a timeline) · **Q** QR
grande · **A/P/O/E** fases do palco.

## A API

| Método | Caminho | Quem | Para quê |
|---|---|---|---|
| GET | `/api/v1/pedido?custo=20` | trabalhador | Gasta `custo` mil rondas de SHA-256 (~0,1 ms cada mil com SHA-NI) e devolve `{pod, origem, custo, ms, resumo}` |
| POST | `/api/v1/relato` | painel | Um trabalhador relata |
| POST | `/api/v1/cliente` | painel | Um cliente entrega a amostra e recebe o plano (taxa) |
| GET | `/api/v1/eventos` | painel | SSE: `inicio` (a árvore toda), depois `quadro` a cada 500 ms |
| GET/PUT | `/api/v1/carga` | painel | A carga pedida (taxa, custo, origens, assimetria) |
| POST | `/api/v1/carga/rajada` | painel | `{fator, segundos}` |
| POST | `/api/v1/arvore/limpar` | painel | Recomeçar a árvore (e o público) |
| POST | `/api/v1/toque` | painel | Um toque da plateia: 202 `{fila}`, 429 acima do tecto, 503 com a fila cheia (com `Retry-After`) |
| GET | `/api/v1/eu` | painel | `{ip, operadora, aparelho}` de quem pergunta |
| GET/POST | `/api/v1/espectaculo` | painel | A fase do palco; `POST {fase}` muda-a |
| GET | `/api/v1/qr.svg?texto=…` | painel | O QR code de um URL (até 256 caracteres) |
| GET | `/plateia` | painel | A página do QR code |
| GET | `/health/live`, `/health/ready` | todos | Do seiva; a prontidão vai a 503 durante o drain |

Com `CHAVE_PAINEL` definida, as rotas que **mudam** a carga, a árvore ou a fase pedem o
cabeçalho `X-Chave`. A página lê-a de `?chave=` no endereço. Sem chave, quem
chega ao painel manda na carga. Chega para um cluster local; para um painel
exposto na Internet, definir a chave.

## Configuração

Tudo por variáveis de ambiente: ver [`.env.example`](.env.example). O limitador
de taxa do seiva vem **desligado** de propósito, porque esconderia a saturação
que se quer mostrar. `SEIVA_RATE_LIMIT_MAX_REQUESTS` liga-o, e a árvore passa a
mostrar os 429.

## Na Internet sem cluster (modo `tudo`)

O [`delonix-tunnel.yaml`](delonix-tunnel.yaml) é o mesmo `kind: Gateway`, mas
para a app do passo 3, na porta 8000:

```sh
delonix stack apply -f delonix-tunnel.yaml
delonix get gateways                         # o URL público
delonix delete gateways gdg-arvore-tunnel    # fechar
```

Através do túnel, todos os pedidos chegam de `127.0.0.1` (o processo do
túnel). Para cada pessoa aparecer com o seu IP, arrancar a app com
`SEIVA_TRUST_FORWARDED_FOR=true`, e só neste caso, em que o único caminho até à
app é o túnel.

## Desenvolver

```sh
make check        # cargo fmt --check + clippy -D warnings + cargo test (o que a CI corre)
./scripts/smoke.sh http://localhost:8000
```

- `src/`: [ARCHITECTURE.md](ARCHITECTURE.md) explica os módulos e a direcção
  das dependências (verificada por `tests/arquitectura.rs`).
- `web/`: o painel (`index.html`, `app.js` em dxjs, `arvore.js` a árvore de
  Natal, `natal.js` o Pai Natal, `timeline.js`, `estilo.css`) e a página da
  plateia (`plateia.html`, `plateia.js` em dxjs, `plateia.css`). Ficam embutidos
  no binário (`include_bytes!`). `WEB_DIR=web` serve-os do disco.
- `web/vendor/dxjs.js` é o bundle de browser do dxjs **v1.5.0**: ver
  [web/vendor/LEIA-ME.md](web/vendor/LEIA-ME.md) para a origem e o sha256.
