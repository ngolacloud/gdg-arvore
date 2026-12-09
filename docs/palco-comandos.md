# Palestra GDG-Luanda: os comandos, validados e por ordem

Validado a **2026-12-09**, contra o `delonix 0.2.1 (6f9eaff6e, +248, build de 2026-12-08)`
instalado em `/usr/local/bin`, com este repositório (`gdg-arvore`) como demo. Todas as
saídas abaixo foram copiadas da corrida real. Os comandos marcados **(não corrido
hoje)** mexeriam no cluster `gdg` que está a correr para a palestra. Esses comandos foram
provados antes, e a data dessa prova está indicada.

A história: **o código → um contentor sem daemon → o mesmo em IaC → uma microVM →
o cluster → a Internet → escalar**.

---

## 0. Antes de subir ao palco (em casa, com boa rede)

```sh
delonix version                       # tem de dizer 6f9eaff6e ou mais novo
delonix vm image pull ghcr.io/ngolacloud/delonix-vm-base:ubuntu-24.04 --name ubuntu
                                      # 2 min 31 s medidos: NUNCA em palco
delonix cluster start --name gdg      # 5 min antes: o apiserver serve ~1,5 min depois
delonix cluster health gdg            # termina em «gdg-control-plane (Ready)»
```

Portas: a `8000` está ocupada neste portátil (contentor `delonix-labs`), por isso a demo
usa a **8080**. A `9090` e a `18090` também estão livres para a demo, e a `18090` é a do painel.

---

## 1. O projecto nasce do `delonix init`

Numa pasta vazia, **nunca dentro do `gdg-arvore`**:

```sh
mkdir /tmp/arvore-nova && cd /tmp/arvore-nova
delonix init -t rust
```

```text
  created: ./src/main.rs
  …
  created: ./vm.yaml
  generated Cargo.lock
done. Project 'arvore-nova' (rust) in ..
  delonix compose up                # builds and starts the stack (compose.yaml)
  docker compose up -d --build      # …or the same file with Docker/Podman
  curl localhost:8000/api/v1/health/live
  delonix app deploy arvore-nova    # …or into a Kubernetes cluster, with a public URL
```

Gera `Dockerfile`, `Dockerfile.prod`, `compose.yaml`, `deploy/helm/<nome>/`,
`.github/workflows/{ci,publish}.yml` e o `vm.yaml`. O `gdg-arvore` começou assim.

> ⚠️ Dentro do `gdg-arvore`, o `delonix init` **sem `-t`** responde
> `detected VMfile → vm init` e não faz nada. Com `--force`, **reescreve o
> `delonix-manifest.yaml`** com um modelo de VM (Network + Volume + VirtualMachine com
> o disco `k8s-golden`). Aconteceu a 2026-12-09 às 21:57, e o ficheiro foi reposto a
> partir do git. Se voltar a acontecer: `git checkout -- delonix-manifest.yaml`.

---

## 2. Um contentor, sem daemon

```sh
cd ~/workspaces/ngolacloud/gdg-arvore
delonix run -d --name arvore -p 8080:8000 -e MODO=tudo -e PORT=8000 gdg-arvore:dev
```
```text
94ff103862089979
```
```sh
delonix ps
```
```text
CONTAINER ID   IMAGE            COMMAND                  CREATED         STATUS         PORTS                      RESTARTS   NAMES
94ff10386208   gdg-arvore:dev   "/usr/local/bin/gdg-a…   4 seconds ago   Up 4 seconds   127.0.0.1:8080->8000/tcp   0          arvore
```
```sh
curl -s localhost:8080 | grep -o '<title>.*</title>'
```
```text
<title>GDG-Luanda (Delonix) — a árvore de pedidos</title>
```

Uma porta nova **a quente**, sem recriar o contentor:

```sh
delonix container update arvore --publish-add 9090:8000
delonix port arvore
```
```text
arvore: port 9090->8000/tcp hot-published
8000/tcp -> 127.0.0.1:8080
8000/tcp -> 127.0.0.1:9090
```

Não há daemon. O pai do processo é o próprio `delonix run`, e o processo corre com um
uid sem privilégios:

```sh
pstree -s $(delonix top arvore | awk 'NR==2{print $1}')
ps -o user=,comm= -p $(delonix top arvore | awk 'NR==2{print $1}')
```
```text
systemd---systemd---delonix---gdg-arvore---22*[{gdg-arvore}]
165531   gdg-arvore
```

> ❌ **Tirado do slide:** `pgrep -c dockerd || echo 'zero daemons'`. Neste portátil o
> Docker está instalado e a correr (`/usr/bin/dockerd`, PID 27413), por isso o comando
> imprime **`1`** em palco. O `pstree` prova o mesmo e não depende da máquina.
> Ainda assim, **não usar `pgrep`/`pkill -x gdg-arvore`**, porque apanham também os pods do cluster.

```sh
delonix rm -f arvore            # imprime o ID, não o nome
```

---

## 3. O mesmo, declarado: plan antes do apply

`~/palco/stack.yaml`, numa pasta própria (`mkdir ~/palco && cd ~/palco`). **O nome do
stack vem da pasta**, e dentro de `deploy/delonix/` ficaria no mesmo stack do túnel aberto:

```yaml
apiVersion: networking.delonix.io/v1beta1
kind: Network
metadata: { name: arvore }
---
apiVersion: compute.delonix.io/v1beta1
kind: Pod
metadata: { name: arvore }
spec:
  network: arvore
  containers:
    - name: arvore
      image: gdg-arvore:dev
      env:
        - { name: MODO, value: tudo }
        - { name: PORT, value: "8000" }
      ports: [{ containerPort: 8000, hostPort: 8080 }]
```

```sh
delonix manifest validate -f stack.yaml
delonix plan  -f stack.yaml
delonix apply -f stack.yaml
curl -s localhost:8080 | grep -o '<title>.*</title>'
delonix plan  -f stack.yaml --detailed-exitcode; echo "exit=$?"
```
```text
stack validate: OK — 2 document(s), all references resolved

Plan for stack "palco"  (manifest: stack.yaml)
  +   Network/arvore
  +   Pod/arvore
Summary: 2 to create

network/arvore: created
pod/arvore: 1 container(s) sharing netns + IPC/UTS (ip 10.205.0.2)
2 layer(s) in 0.1s

<title>GDG-Luanda (Delonix) — a árvore de pedidos</title>

  =   Network/arvore
  =   Pod/arvore
Summary: 2 unchanged
exit=0
```

Para mostrar o **exit 2** (o CI falha), acrescentar um recurso ao ficheiro, por exemplo um
`kind: Volume` (`storage.delonix.io/v1beta1`), ou trocar a imagem:

```text
  +   Volume/arvore-dados
Summary: 1 to create · 2 unchanged
exit=2
```

> ⚠️ **Não demonstrar a deriva mudando o `hostPort` ou o `env`.** O `plan` de um Pod
> não compara esses campos: dá `2 unchanged` e `exit=0` (medido).

```sh
delonix stack destroy -f stack.yaml
```

---

## 4. Uma microVM em Cloud Hypervisor

A imagem foi puxada no passo 0. O nome **`dev` já existe** nesta máquina (uma VM parada),
e o `vm create` faz *create or auto-recover*. Por isso, usar outro nome:

```sh
delonix vm create palco --disk ubuntu --ssh-key @$HOME/.ssh/id_ed25519.pub --wait
```
```text
Creating VM 'palco'…
 ✓ preparing the overlay disk 💽 0.0s
 ✓ configuring the network 🌐 0.1s
 ✓ starting the VM ▶ 0.1s
✓ VM 'palco' started.
info vm 'palco' is up — ip 10.200.254.222
```
(5,8 s, medidos)

> ❌ **Corrigido no slide:** `--ssh-key @~/.ssh/id_ed25519.pub` falha com
> `error[DX-1000] … could not read the SSH key from '~/.ssh/id_ed25519.pub'`, porque o
> bash não expande o `~` depois do `@`. Usar `@$HOME/…`.

```sh
delonix vm ls
delonix vm ssh palco -- uname -sm
delonix vm destroy palco -f
```
```text
NAME    IMAGE    BACKEND            VCPUS   MEMORY   STATUS    IP               AGE             UPTIME
palco   ubuntu   cloud-hypervisor       1   1G       Running   10.200.254.222   9 seconds ago   Up 9 seconds

Linux x86_64

destroyed palco — 5 artifact(s), 17.9 MiB freed
```

> ⚠️ O `vm destroy` imprime um `WARN … the holder did not remove the firewall … nft`
> antes de terminar com rc=0. A VM é apagada na mesma, mas o aviso aparece no ecrã.

---

## 5. O cluster Kubernetes: `kind: KubernetesCluster`

O cluster da palestra é o `gdg`, **k8s 1.37.0, 1 control-plane e 0 workers**, e não o
`devfest` 1.34 com 1 worker do slide. O ficheiro é o
[`deploy/delonix/cluster.yaml`](../deploy/delonix/cluster.yaml) (e não `deploy/cluster.yaml`):

```sh
delonix manifest validate -f deploy/delonix/cluster.yaml   # OK — 1 document(s)
delonix cluster apply -f deploy/delonix/cluster.yaml       # (não corrido hoje: o gdg existe; criado em 175 s a 2026-12-06)
delonix cluster ls
delonix cluster health gdg
```
```text
NAME   MODE   STATE   CONTROL-PLANES   WORKERS   API PORT   UPTIME   …   K8S VERSION
gdg    kind   ready   1                0         36443      2d2h     …   v1.37.0
…
Nodes:
  gdg-control-plane (Ready)
```

> ⚠️ O `delonix plan -f deploy/delonix/cluster.yaml` responde `the manifest declares
> nothing`: o `plan` não conhece o `kind: KubernetesCluster`. Não o mostrar.

A imagem entra no nó **sem registry**, e o deploy é o `deploy/k8s` (Kustomize):

```sh
delonix cluster load --name gdg gdg-arvore:dev          # (não corrido hoje)
kubectl --context delonix-gdg apply -k deploy/k8s       # (não corrido hoje)
delonix cluster --name gdg get pods -n gdg              # o kubectl do cluster, sem contexto
```
```text
NAME                      READY   STATUS    RESTARTS      AGE
arvore-857cdfb76b-nmm5d   1/1     Running   6 (23h ago)   3d2h
cliente-0                 1/1     Running   5 (23h ago)   3d2h
…
painel-676d5c5454-qt7f9   1/1     Running   5 (23h ago)   3d2h
```

(O `make k8s` faz os três passos e reinicia os pods, o que **derruba o port-forward do
painel**. Não o correr com o QR já no ecrã.)

> ❌ **Tirado do slide para esta demo:** `kind: Environment` + `delonix app deploy -e …`.
> O `app deploy` só serve projectos com `deploy/helm/` e `Dockerfile.prod`, e o `gdg-arvore`
> não tem nenhum dos dois. Medido:
> `error[DX-1000] … has no deploy/helm/ — this command deploys a project delonix init generated…`.
> Num projecto acabado de sair do `delonix init -t rust` (passo 1) já serviria.

---

## 6. A Internet: `kind: Gateway`

### 6a. O painel do cluster, sem port-forward à mão (validado hoje, recomendado)

O Gateway aponta ao **Service** e o motor gere ele próprio o `port-forward`:

```yaml
# gateway.yaml
apiVersion: networking.delonix.io/v1beta1
kind: Gateway
metadata:
  name: arvore-palco
spec:
  provider: pinggy          # ou cloudflare (URL sem o IP do portátil)
  service:
    cluster: gdg
    namespace: gdg
    name: painel
    port: 8000              # obrigatório aqui: o default é 80 e o painel serve na 8000
```
```sh
delonix plan  -f gateway.yaml
delonix apply -f gateway.yaml
delonix get gateways
curl -s https://<url>/api/v1/eu
```
```text
  +   Gateway/arvore-palco
Summary: 1 to create

tunnel/arvore-palco: running (origin ready) — https://jieqk-197-148-40-67.free.pinggy.net
 ✓ Gateway (1) 🌍 4.1s

NAME           PROVIDER   LOCAL PORT   PUBLIC URL                                    STATUS    UPTIME
arvore-palco   pinggy          44381   https://jieqk-197-148-40-67.free.pinggy.net   Running   Up 4 seconds

{"aparelho":"pc","ip":"197.148.40.67","operadora":"TV Cabo"}
```

O painel vê o IP público real e a operadora. Depois, `plan --detailed-exitcode` dá
`exit=0`. Para fechar: `delonix delete gateway arvore-palco` (o port-forward fecha com o túnel).

### 6b. O caminho do README (é o que está aberto agora)

```sh
make painel                                            # port-forward 127.0.0.1:18090 + systemd-inhibit
delonix stack apply -f deploy/delonix/publicar.yaml    # cloudflare, https://<palavras>.trycloudflare.com
delonix get gateways
delonix delete gateways gdg-arvore-publico             # no fim
```

Neste momento o `gdg-arvore-publico` está **Running há 26 h** e responde 200 em 1,3 s.

### 6c. Só um contentor, num comando (sem manifest)

```sh
delonix run -d --name arvore -p 8080:8000 -e MODO=tudo -e PORT=8000 \
  -e SEIVA_TRUST_FORWARDED_FOR=true gdg-arvore:dev
delonix net tunnel expose 8080 --name arvore-tunel
delonix get gateways
curl -s https://<url>/api/v1/eu
delonix delete gateway arvore-tunel
delonix rm -f arvore
```
```text
tunnel/arvore-tunel: running (origin ready) — https://syzag-197-148-40-67.free.pinggy.net
{"aparelho":"pc","ip":"197.148.40.67","operadora":"TV Cabo"}
tunnel/arvore-tunel: removed
```

> ⚠️ **Sem `-e SEIVA_TRUST_FORWARDED_FOR=true`**, todos chegam como
> `"ip":"10.0.2.2","operadora":"rede local"` (medido). Ligar isto só quando o único
> caminho até à app é o túnel.
>
> ⚠️ **O URL grátis do pinggy traz o IP público do portátil**
> (`syzag-197-148-40-67…`), e vai para o QR. O `cloudflare` não traz.
>
> `delete gateway` (singular) e `delete gateways` funcionam os dois.

---

## 7. Escalar (roteiro do README)

```sh
kubectl --context delonix-gdg -n gdg scale deploy/arvore --replicas=4
kubectl --context delonix-gdg -n gdg scale deploy/arvore --replicas=6
make hpa                                   # alvo 70 % de 250m; gerador a 30/s + ⚡ Rajada
kubectl --context delonix-gdg -n gdg get hpa,pods -w
```
(Não corrido hoje, porque mexe no cluster vivo. O HPA está ligado: `cpu: 0%/70%`, 1–8 réplicas.)

---

## 8. Arrumar

```sh
delonix delete gateway arvore-palco          # ou: delonix delete gateways gdg-arvore-publico
delonix cluster stop --name gdg              # pára sem perder nada (só aceita --name)
delonix cluster destroy gdg                  # ou apaga de vez
```

---

## Anexo: o que estava errado em cada slide

| Slide | No slide | Na realidade |
|---|---|---|
| contentores | `run` imprime `✓ container/web: running (rootless…)` | imprime só o ID |
| contentores | `rm -f web` imprime `web` | imprime o ID |
| contentores | `pgrep -c dockerd \|\| echo 'zero daemons'` | dá `1` neste portátil (há Docker); usar o `pstree` |
| microVMs | `--ssh-key @~/.ssh/…` | falha; `@$HOME/.ssh/…` |
| microVMs | VM `dev` | já existe; usar `palco` |
| microVMs | IP `192.168.122.x`, colunas `DISK PROVIDER` | IP `10.200.254.x`, colunas `IMAGE BACKEND VCPUS MEMORY STATUS IP AGE UPTIME` |
| microVMs | `destroy` limpo | sai um `WARN` do nft (rc=0) |
| IaC | as apiVersions | **certas** |
| IaC | mudar o `hostPort` dá exit 2 | o plan não compara `hostPort`/`env`: exit 0 |
| Kinds | `devfest`, `k8sVersion: "1.34"`, 1 worker | `gdg`, `1.37.0`, 0 workers, `deploy/delonix/cluster.yaml` |
| Kinds/deploy | `Environment` + `app deploy -e devfest` | recusado: o `gdg-arvore` não tem `deploy/helm/` |
| deploy | `plan` do cluster | `the manifest declares nothing` |
| Gateway | `service: {name, namespace, cluster}` | funciona; falta o `port: 8000` |
| init | `delonix init` detecta o projecto | no `gdg-arvore` detecta o `VMfile` e escolhe o `vm init`; usar `init -t rust` numa pasta vazia |
| túnel | `run … delonix-temp:1 -p 8080:80` | `gdg-arvore:dev -p 8080:8000 -e MODO=tudo -e PORT=8000 -e SEIVA_TRUST_FORWARDED_FOR=true` |
| túnel | URL `lfdhz-devfest.free.pinggy.net` | o URL grátis leva o IP público: `xxxxx-197-148-40-67.free.pinggy.net` |
