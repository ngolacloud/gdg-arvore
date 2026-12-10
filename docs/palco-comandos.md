# Palestra GDG-Luanda: os comandos, validados e por ordem

Validado de **2026-12-09 para 2026-12-10**, a partir de um host limpo (sem o cluster
`gdg`, sem a imagem `gdg-arvore:dev`, sem a imagem da VM, sem túneis), contra o
`delonix 0.2.1 (9f97d5aea, build de 2026-12-09)` instalado em `/usr/local/bin`, com
este repositório (`gdg-arvore`) como demo. A secção 8.3 (CVEs) foi corrida de novo a
2026-12-10 com o `4790c38b9`, que lê o feed vivo do Debian, e comparada com o trivy na
mesma hora: as contagens batem certo.

**Cada comando vem seguido da saída real dessa corrida**, copiada do terminal. Onde
uma saída foi encurtada, há `…`. Só os comandos da secção 11 (arrumar) não foram
corridos, porque desligariam a demo.

A história: **o código → um contentor sem daemon → o mesmo em IaC → uma microVM →
o cluster → a Internet → escalar**.

| Passo | Em palco | Tempo medido |
|---|---|---|
| 0. Preparar (imagem, VM, cluster, metrics-server, deploy, túnel) | não, em casa | ~15 min |
| 0.6 Depois de um reinício (cluster, painel, túnel) | não, antes de subir | ~2 min |
| 1. `init` | sim | 13,5 s |
| 2. Contentor + `compose` | sim | < 1 s cada (`compose` com cache) |
| 3. Stack IaC | sim | 0,2 s |
| 4. microVM | sim | 9 s + ~10 s até ao ssh |
| 4b. A nossa VM (VMfile, vm.yaml, manifest) | sim | build 16–23 s, VM 14 s, `apply` 15 s |
| 5. Cluster: load + deploy | sim | 1 s + 12 s até `Running` |
| 6. Gateway (URL público) | sim | 3 s (pinggy), 16 s (cloudflare) |
| 7. Escalar | sim | 1 s |
| 8. Supply chain (SBOM, CVEs, sign, verify, attestations) | sim | 0,1–1,3 s cada (build e feed em casa) |
| 9. Bash: shell, completação, script, dashboard | sim | < 1 s cada |
| 10. Métricas do motor + OpenTelemetry | sim | < 1 s cada (build da app em casa) |

---

## 0. Antes de subir ao palco (em casa, com boa rede)

```console
$ delonix version
delonix 0.2.1
daemonless, rootless-first container & microVM engine (kernel-native, Rust)
commit: 9f97d5aea (+259 commits since v0.2.1) · built: 2026-12-09 · Apache-2.0
```

> ⚠️ O commit tem de ser o **`9f97d5aea` ou mais novo**. Com o `6f9eaff6e` (de
> 2026-12-08), o build da imagem do `gdg-arvore` falha com `DX-9901 open ns` no segundo
> `RUN` (corrigido no delonix pelos PRs #1323/#1324).
>
> ⚠️ Para o scan da secção 8.3, o commit tem de ser o **`4790c38b9` ou mais novo**
> (`commit: 4790c38b9 (+265 commits since v0.2.1)`). Os anteriores ao `24d345286` davam
> CVEs falsos (PRs #1327/#1328), e os anteriores ao `4790c38b9` não leem o feed vivo e
> davam «0» numa imagem com 85 vulnerabilidades (PRs #1338/#1341).

### 0.1 A imagem da app (7 min, nunca em palco)

```console
$ cd ~/workspaces/ngolacloud/gdg-arvore
$ make image
delonix build -t gdg-arvore:dev .
 ✓ COPY Cargo.toml ./ 1.9s
 ✓ RUN mkdir src && echo "fn main() {}" > src/main.rs && echo "… 3m33s
 ✓ COPY . /src 1.1s
 ✓ RUN cargo build --release --locked --quiet || cargo build --… 3m25s
 ✓ RUN cp "target/release/gdg-arvore" /usr/local/bin/gdg-arvore 1.4s
 ✓ COPY --from=build /usr/local/bin/gdg-arvore /usr/local/bin/g… 0.1s
 ✓ COPY dados/ /usr/local/share/gdg-arvore/ 0.2s
 ✓ Packaging the image 📦 1.1s
e3705720a645
$ delonix images | grep gdg-arvore
gdg-arvore:dev                                 e3705720a645   4 seconds ago    41.5 MiB   yes
```
(rc=0, **430 s**.)

### 0.2 A imagem da VM (35 s)

```console
$ delonix vm image pull ghcr.io/ngolacloud/delonix-vm-base:ubuntu-24.04 --name ubuntu
ubuntu
```

### 0.3 O cluster `gdg` (3 min)

```console
$ delonix manifest validate -f deploy/delonix/cluster.yaml
stack validate: OK — 1 document(s), all references resolved
$ make cluster
delonix cluster apply -f deploy/delonix/cluster.yaml
info Creating cluster "gdg"
 • Ensuring node image (kindest/node:v1.37.0) 🖼
 ✓ Ensuring node image (kindest/node:v1.37.0) 🖼 0.0s
 • Preparing nodes (1) 📦
97928faaf3acc50a
warning node 'gdg-control-plane': containerd slow to come up (90s) but the node is alive — waiting longer (host under load?)
 ✓ Preparing nodes (1) 📦 1m35s
 • Writing configuration 📜
 ✓ Writing configuration 📜 0.0s
 • Starting control-plane 🕹️
 ✓ Starting control-plane 🕹️ 27.2s
 • Installing CNI (kindnet) 🔌
 ✓ Installing CNI (kindnet) 🔌 0.3s
 • Waiting for control-plane to be Ready ⏳
 ✓ Waiting for control-plane to be Ready ⏳ 46.2s
kubeconfig: /home/walter/.local/share/delonix/clusters/gdg-kubeconfig.yaml
 • Setting kubectl context to "delonix-gdg" 📇
 ✓ Setting kubectl context to "delonix-gdg" 📇 0.0s

You can now use your cluster:

  kubectl cluster-info --context delonix-gdg
```
(rc=0, **169 s**. O `warning` do containerd é só aviso: o portátil estava carregado.)

```console
$ delonix cluster ls
NAME   MODE   STATE   CONTROL-PLANES   WORKERS   API PORT   UPTIME   LAST RESTART   CRI SOCKET                               K8S VERSION
gdg    kind   ready   1                0         36443      2m       —              unix:///run/containerd/containerd.sock   v1.37.0
$ delonix cluster health gdg
Cluster:        gdg
Control-plane:  ready
Checks:
  ✓ ping ok
  ✓ log ok
  ✓ etcd ok
  …                                   (37 verificações, todas ok)
  ✓ shutdown ok
Nodes:
  gdg-control-plane (Ready)
```

> ⚠️ O `plan` não conhece o `kind: KubernetesCluster` (diz `the manifest declares
> nothing`). Para o cluster, usar o `manifest validate` + `cluster apply`.

### 0.4 O metrics-server (para o HPA; a rede da sala pode falhar)

A versão e o contexto vão fixados, como no README (secção «O HPA»):

```console
$ kubectl --context delonix-gdg apply -f https://github.com/kubernetes-sigs/metrics-server/releases/download/v0.9.1/components.yaml
serviceaccount/metrics-server created
clusterrole.rbac.authorization.k8s.io/system:aggregated-metrics-reader created
clusterrole.rbac.authorization.k8s.io/system:metrics-server created
rolebinding.rbac.authorization.k8s.io/metrics-server-auth-reader created
clusterrolebinding.rbac.authorization.k8s.io/metrics-server:system:auth-delegator created
clusterrolebinding.rbac.authorization.k8s.io/system:metrics-server created
service/metrics-server created
deployment.apps/metrics-server created
apiservice.apiregistration.k8s.io/v1beta1.metrics.k8s.io created
$ kubectl --context delonix-gdg -n kube-system patch deploy metrics-server --type=json -p '[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'
deployment.apps/metrics-server patched
$ kubectl --context delonix-gdg -n kube-system rollout status deploy/metrics-server --timeout=180s
Waiting for deployment "metrics-server" rollout to finish: 1 old replicas are pending termination...
deployment "metrics-server" successfully rolled out
```
(38 s até ao rollout. Sem o patch, o metrics-server não fala com o kubelet do kind.)

### 0.5 Deploy, HPA e túnel

São os passos 5 e 6 abaixo, corridos uma vez em casa, pela ordem **load → apply →
hpa → painel → publicar**. Em palco repetem-se os que forem mostrados.

### 0.6 Depois de um reinício do portátil (2 min, e o URL muda)

Um reinício pára o cluster e mata o port-forward do painel e o túnel, mas não apaga
nada: o cluster, as imagens e os deployments continuam lá. Medido a 2026-12-10, depois
de um reinício às 14:47:

```console
$ delonix cluster ls
(no cluster running — 1 stopped; `delonix cluster ls -A` shows them)
$ delonix get gateways
NAME                 PROVIDER     LOCAL PORT   PUBLIC URL                                                      STATUS    UPTIME
gdg-arvore-publico   cloudflare        18090   https://concentration-mechanisms-todd-limit.trycloudflare.com   Stopped   -
```

Arrancar o cluster (o `start` espera até todos os nós estarem `Ready`):

```console
$ delonix cluster start --name gdg
info   starting       nodes running, apiserver not answering yet (0s)
info   ready          every node Ready (99s)
info cluster "gdg": ready in 99s
$ kubectl --context delonix-gdg -n gdg get pods
NAME                      READY   STATUS    RESTARTS      AGE
arvore-6cf8578958-wmsdd   1/1     Running   1 (13s ago)   17h
cliente-0                 1/1     Running   1 (13s ago)   17h
…
painel-59549c4778-kzbqj   1/1     Running   1 (13s ago)   17h
```

Depois o painel, num terminal que fica aberto, e o túnel, noutro:

```console
$ make painel
$ make publicar
delonix stack apply -f deploy/delonix/publicar.yaml
 • Gateway (1) 🌍
tunnel/gdg-arvore-publico: running — https://honors-senator-thu-contribute.trycloudflare.com
 ✓ Gateway (1) 🌍 15.0s
1 layer(s) in 15.0s
$ curl -s -o /dev/null -w '%{http_code}\n' https://honors-senator-thu-contribute.trycloudflare.com/plateia
200
```

> ⚠️ **O URL público muda a cada `make publicar`**, por isso o QR code tem de ser
> refeito com o URL novo. Nos primeiros ~20 s o URL novo dá `000`, até o DNS do
> Cloudflare propagar.
>
> ⚠️ O `make publicar` precisa do `make painel` a correr: sem ele, o túnel abre mas o
> URL dá 502.

### Portas deste portátil

A `8000` está ocupada (contentor `delonix-labs`), por isso a demo usa a **8080**. A
`9090` está livre, e a `18090` é a do painel.

---

## 1. O projecto nasce do `delonix init`

Numa pasta vazia, **nunca dentro do `gdg-arvore`**:

```console
$ mkdir ~/arvore-nova && cd ~/arvore-nova
$ delonix init -t rust
using -t rust → stack init --template rust
warning HTTP port 8000 is already in use on this host — the project is generated with it anyway; port 8001 is free
  created: ./.delonixignore
  created: ./.dockerignore
  created: ./.env.example
  created: ./.github/dependabot.yml
  created: ./.github/workflows/ci.yml
  created: ./.github/workflows/publish.yml
  …                                   (69 ficheiros: Dockerfile, Dockerfile.prod,
  …                                    compose.yaml, deploy/helm/arvore-nova/, src/, tests/)
  created: ./vm.yaml
  generated Cargo.lock
done. Project 'arvore-nova' (rust) in ..
  delonix compose up                # builds and starts the stack (compose.yaml)
  docker compose up -d --build      # …or the same file with Docker/Podman
  curl localhost:8000/api/v1/health/live
  delonix app deploy arvore-nova   # …or into a Kubernetes cluster, with a public URL
$ ls
AGENTS.md  api  ARCHITECTURE.md  Cargo.lock  Cargo.toml  cloud-init  compose.dev.yaml
compose.yaml  CONTRIBUTING.md  deploy  Dockerfile  Dockerfile.prod  docs  gateway.yaml
Makefile  README.md  scripts  sonar-project.properties  src  tests  VMfile  vm.yaml
$ git log --oneline
f17cf4c chore: scaffold
```
(13,5 s.)

O `gdg-arvore` começou assim. Dentro dele, o `init` **sem `-t`** escolhe outra coisa:

```console
$ cd ~/workspaces/ngolacloud/gdg-arvore && delonix init
detected VMfile → vm init
  already exists, skipped: ./delonix-manifest.yaml  (use --force to overwrite)
nothing to do — all files already exist in /home/walter/workspaces/ngolacloud/gdg-arvore. To update them, use --force:
  delonix init --force
```

> ⚠️ **Nunca `delonix init --force` aqui.** Reescreve o `delonix-manifest.yaml` com um
> modelo de VM. Se acontecer: `git checkout -- delonix-manifest.yaml`.

---

## 2. Um contentor, sem daemon

```console
$ cd ~/workspaces/ngolacloud/gdg-arvore
$ delonix run -d --name arvore -p 8080:8000 -e MODO=tudo -e PORT=8000 gdg-arvore:dev
5d27797784498730
$ delonix ps
CONTAINER ID   IMAGE                            COMMAND                  CREATED         STATUS                    PORTS                        RESTARTS   NAMES
5d2779778449   gdg-arvore:dev                   "/usr/local/bin/gdg-a…   3 seconds ago   Up 3 seconds              127.0.0.1:8080->8000/tcp     0          arvore
8ea9ca71050a   delonix-labs:dev                 "/usr/bin/python3.11 …   6 days ago      Up 14 minutes             127.0.0.1:8000->8000/tcp     7          delonix-labs
…
$ curl -s localhost:8080 | grep -o '<title>.*</title>'
<title>GDG-Luanda (Delonix) — a árvore de pedidos</title>
```

Publicar mais uma porta **sem reiniciar** o contentor:

```console
$ delonix container update arvore --publish-add 9090:8000
arvore: port 9090->8000/tcp hot-published
$ delonix port arvore
8000/tcp -> 127.0.0.1:8080
8000/tcp -> 127.0.0.1:9090
$ curl -s localhost:9090 | grep -o '<title>.*</title>'
<title>GDG-Luanda (Delonix) — a árvore de pedidos</title>
```

Zero daemons: o processo da app é filho directo do `delonix`, e corre com um uid sem
privilégios (o root do contentor é o 165531 do host):

```console
$ pstree -s $(delonix top arvore | awk 'NR==2{print $1}')
systemd---systemd---delonix---gdg-arvore---23*[{gdg-arvore}]
$ ps -o user=,comm= -p $(delonix top arvore | awk 'NR==2{print $1}')
165531   gdg-arvore
$ delonix rm -f arvore
5d27797784498730
```

> ❌ **Tirado do slide:** `pgrep -c dockerd || echo 'zero daemons'`. Neste portátil o
> Docker está instalado e o comando imprime **`1`**. O `pstree` prova o mesmo sem
> depender da máquina. E não usar `pgrep`/`pkill -x gdg-arvore`, porque apanham também
> os pods do cluster.

### 2b. O mesmo com o `compose.yaml`

O `compose.yaml` publica a `8000:8000`, que está ocupada neste portátil. Antes da
palestra, trocar para `"8080:8000"` (ou correr numa cópia):

```console
$ delonix compose up -d
 • COPY Cargo.toml ./
 ✓ COPY Cargo.toml ./ 5.5s
 ✓ RUN mkdir src && echo "fn main() {}" > src/main.rs && echo "… 17.0s
 ✓ COPY . /src 1.3s
 ✓ RUN cargo build --release --locked --quiet || cargo build --… 3m18s
 ✓ RUN cp "target/release/gdg-arvore" /usr/local/bin/gdg-arvore 1.8s
 ✓ COPY --from=build /usr/local/bin/gdg-arvore /usr/local/bin/g… 4.4s
 ✓ COPY dados/ /usr/local/share/gdg-arvore/ 3.7s
 ✓ Packaging the image 📦 0.9s
image/gdg-arvore-image: built (f181c0bfda32)
network/compose-arvore_default: created
volume/compose-arvore_sonar-db-data: ensured
volume/compose-arvore_sonarqube-data: ensured
volume/compose-arvore_sonarqube-extensions: ensured
volume/compose-arvore_sonarqube-logs: ensured
warning: restart policy 'always' will NOT survive a host reboot until `delonix system boot enable` is run — this engine is daemonless, so nothing brings the container back on its own.
708bfdac1f438a48
compose: gdg-arvore (compose-arvore-gdg-arvore): created
$ delonix compose ps
SERVICE      NAME                        IMAGE            STATUS
gdg-arvore   compose-arvore-gdg-arvore   gdg-arvore:dev   Running
$ curl -s localhost:8080 | grep -o '<title>.*</title>'
<title>GDG-Luanda (Delonix) — a árvore de pedidos</title>
$ delonix compose down
708bfdac1f438a48
compose-arvore_default
compose: project 'compose-arvore' removed (1 container(s))
```
(A validação correu numa cópia, `compose-arvore`, e por isso recompilou: 4 min. **Correr
o `compose up -d` uma vez em casa, na própria pasta,** para que em palco venha da cache.
O `compose up` também reconstrói e substitui a `gdg-arvore:dev`.)

---

## 3. O mesmo, declarado: plan antes do apply

`~/palco/stack.yaml`, numa pasta própria (`mkdir ~/palco && cd ~/palco`). **O nome do
stack vem da pasta** (`palco`). Não pôr o ficheiro em `deploy/delonix/`, porque cairia
no stack `delonix`, o do túnel (ver 6b).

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

```console
$ delonix manifest validate -f stack.yaml
stack validate: OK — 2 document(s), all references resolved
$ delonix plan -f stack.yaml
Plan for stack "palco"  (manifest: stack.yaml)

  +   Network/arvore
  +   Pod/arvore

Summary: 2 to create
$ delonix apply -f stack.yaml
 • Network (1) 🌐
network/arvore: created
 ✓ Network (1) 🌐 0.0s
 • Pod (1) 🧩
 • pod network 🌐
 ✓ pod network 🌐 0.1s
 • arvore-arvore 📦
7ff4d25e2a371b36
 ✓ arvore-arvore 📦 0.0s
pod/arvore: 1 container(s) sharing netns + IPC/UTS (ip 10.205.0.2)
 ✓ Pod (1) 🧩 0.2s
2 layer(s) in 0.2s
$ curl -s localhost:8080 | grep -o '<title>.*</title>'
<title>GDG-Luanda (Delonix) — a árvore de pedidos</title>
```

Idempotente: o segundo `plan` não tem nada a fazer (exit 0):

```console
$ delonix plan -f stack.yaml --detailed-exitcode; echo "exit=$?"
Plan for stack "palco"  (manifest: stack.yaml)

  =   Network/arvore
  =   Pod/arvore

Summary: 2 unchanged
exit=0
```

Mudar a imagem para `nginx:alpine` no ficheiro, e o `plan` mostra a diferença (exit 2):

```console
$ delonix plan -f stack.yaml --detailed-exitcode; echo "exit=$?"
Plan for stack "palco"  (manifest: stack.yaml)

  =   Network/arvore
  -/+ Pod/arvore  — does not converge live: containers — does not converge hot: containers
        containers: arvore=gdg-arvore:dev → arvore=nginx:alpine

Summary: 1 to replace · 1 unchanged

a replace destroys and recreates the resource — `stack apply` refuses it unless you pass `--replace`
exit=2
```

Repor a imagem e arrumar:

```console
$ delonix stack destroy -f stack.yaml
Pod/arvore: removing
7ff4d25e2a371b36
pod/arvore: removed (1 container(s) + shared netns)
Network/arvore: removing
arvore
```

> ⚠️ Para mostrar o exit 2, mudar a **imagem**. O `plan` não compara o `hostPort` nem o
> `env`: mudá-los dá exit 0.

---

## 4. Uma microVM em Cloud Hypervisor

A imagem foi puxada no passo 0.2. O nome **`dev` já existe** nesta máquina (uma VM
parada), e o `vm create` faz *create or auto-recover*. Por isso, usar outro nome:

```console
$ delonix vm create palco --disk ubuntu --ssh-key @$HOME/.ssh/id_ed25519.pub --wait
Creating VM 'palco'…
 • preparing the overlay disk 💽
 ✓ preparing the overlay disk 💽 0.0s
 • configuring the network 🌐
 ✓ configuring the network 🌐 0.1s
 • starting the VM ▶
 ✓ starting the VM ▶ 0.1s
✓ VM 'palco' started.
palco
info vm 'palco' is up — ip 10.200.254.222

Next steps:
  delonix vm console palco       # open the serial console (back to host: Ctrl+D)
  delonix vm ssh palco           # log in with the key you injected
  ssh delonix@10.200.254.222     # or by IP, from a host that can reach the VM
  delonix vm ls                  # state, backend and IP
  delonix describe vm palco      # full details
  delonix vm stop palco          # stop it (keeps the disk)
$ delonix vm ls
NAME    IMAGE    BACKEND            VCPUS   MEMORY   STATUS    IP               AGE             UPTIME
palco   ubuntu   cloud-hypervisor       1   1G       Running   10.200.254.222   8 seconds ago   Up 8 seconds
```
(9,1 s.) O ssh fica pronto **~10 s depois**: se o primeiro `vm ssh` falhar, repetir.

```console
$ delonix vm ssh palco -- uname -sm
Linux x86_64
$ delonix vm destroy palco -f
Destroying VM 'palco'…
 • powering off and removing from cloud-hypervisor 🛑
WARN delonix_sdn::infra: the holder did not remove the firewall ip="10.200.254.222" error=system call `ingress control` failed: system call `nft -f` failed: /dev/stdin:1:26-35: Error: Could not process rule: No such file or directory
delete chain inet dlxing fw5da75c29
                         ^^^^^^^^^^
 ✓ powering off and removing from cloud-hypervisor 🛑 0.2s
 • deleting the overlay disk 💽
 ✓ deleting the overlay disk 💽 0.0s
 • deleting the cloud-init seed and snapshots 📸
 ✓ deleting the cloud-init seed and snapshots 📸 0.0s
 • deleting sockets, logs and domain XML 🧹
 ✓ deleting sockets, logs and domain XML 🧹 0.0s
 • removing the VM record 🗑
 ✓ removing the VM record 🗑 0.0s
destroyed palco — 5 artifact(s), 17.6 MiB freed
  - palco.qcow2
  - palco/
  - palco.sock.lock
  - palco.log
  - palco.pid
```

> ❌ **Corrigido no slide:** com `@~/…` o comando falha logo (`DX-1000 could not read
> the SSH key`), porque o bash não expande o `~` depois do `@`. Usar `@$HOME/…`.
>
> ⚠️ O `WARN` do nft aparece no ecrã, mas o comando termina com rc=0 e a VM é apagada.
> Repetiu-se nas duas corridas. Não o esconder: dizer que é um aviso de limpeza.

### 4b. A nossa própria VM, escrita como um Dockerfile: `VMfile`, `vm.yaml` e o manifest

A VM do passo 4 vem de uma imagem pública. Esta é **construída a partir do código da
árvore**, com uma receita que se lê como um Dockerfile: `FROM`, `USER`, `COPY`, `RUN`.
O resultado é um disco qcow2 que arranca e já serve a app, como um serviço systemd.

O `VMfile` do repositório (sem os comentários):

```dockerfile
FROM ubuntu:24.04
SIZE 10G
HOSTNAME gdg-arvore
USER app
COPY ./dist/gdg-arvore /usr/local/bin/gdg-arvore
COPY ./dist/dados /usr/local/share/gdg-arvore
COPY ./deploy/vm/gdg-arvore.service /etc/systemd/system/gdg-arvore.service
CLOUDINIT ./cloud-init/99-gdg-arvore.cfg
RUN chmod 0755 /usr/local/bin/gdg-arvore && install -d -o app -g app /home/app && systemctl enable gdg-arvore.service
VCPUS 2
MEMORY 2G
LABEL org.opencontainers.image.title=gdg-arvore
```

O motor confere os ficheiros **antes** de descarregar ou construir o que for:

```console
$ delonix vm image build -f VMfile -t gdg-arvore-vm:1 .
error[DX-4000] no such file to copy into the image:
  COPY ./dist/gdg-arvore (step 2 of stage-1) — ./dist/gdg-arvore
  COPY ./dist/dados (step 3 of stage-1) — ./dist/dados
Nothing was downloaded or built — these are paths on this machine, and they are checked before the base image is fetched. Produce them first (a build rule of the project, e.g. `make dist`) or correct the recipe.
```

O `make vmdist` tira o binário e os dados da imagem de contentor (6 s), e o build da VM
corre **sem rede** (23 s):

```console
$ make vmdist
rm -rf dist && mkdir -p dist
delonix rm -f gdg-arvore-vmdist >/dev/null 2>&1 || true
delonix create --name gdg-arvore-vmdist gdg-arvore:dev >/dev/null
delonix cp gdg-arvore-vmdist:/usr/local/bin/gdg-arvore dist/gdg-arvore
delonix cp gdg-arvore-vmdist:/usr/local/share/gdg-arvore dist/dados
delonix rm -f gdg-arvore-vmdist >/dev/null
ls -l dist dist/dados
dist:
total 7440
drwxrwxr-x 2 walter walter    4096 Dec 10 12:39 dados
-rwxrwxr-x 1 walter walter 7612608 Dec 10 12:39 gdg-arvore

dist/dados:
total 10700
-rw-rw-r-- 1 walter walter 10955454 Dec 10 12:39 ip2asn-combined.tsv.gz
$ delonix vm image build -f VMfile -t gdg-arvore-vm:1 .
[1/1] stage-1: FROM ubuntu:24.04
FROM ubuntu:24.04: official delonix base delonix-vm-base:ubuntu-24.04 (local)
 ✓ preparing the disk 📦 5.1s
 ✓ 18 steps inside the guest 🔧 5.0s
footprint: root filesystem 393.9 MiB, 228 packages — largest: linux-modules-6.8.0-155-generic 37.9 MiB, linux-image-6.8.0-155-generic 14.5 MiB, libc6:amd64 13.1 MiB, grub-common 12.2 MiB, systemd 11.5 MiB
kernel 6.8.0-155-generic, initrd 8.9 MiB
 ✓ compacting the image 🗜 9.1s
gdg-arvore-vm:1
$ delonix vm image ls | grep -E "NAME|gdg-arvore"
NAME                                      DISTRO             TYPE         KERNEL              K8S    DEFAULTS   CREATED                 SIZE
gdg-arvore-vm:1                           ubuntu:24.04       cloud-init   6.8.0-155-generic   -      2cpu/2G    2026-12-10 12:37   185.0 MiB
```

Arrancar uma VM a partir dela (14 s), e a app já está a correr como o utilizador `app`:

```console
$ delonix vm create arvore --disk gdg-arvore-vm:1 --ssh-key @$HOME/.ssh/id_ed25519.pub --wait
Creating VM 'arvore'…
 ✓ preparing the overlay disk 💽 0.1s
 ✓ configuring the network 🌐 0.2s
 ✓ starting the VM ▶ 0.1s
✓ VM 'arvore' started.
arvore
info vm 'arvore' is up — ip 10.200.254.211
…
$ delonix vm ls | grep -E "NAME|arvore"
NAME     IMAGE             BACKEND            VCPUS   MEMORY   STATUS    IP               AGE              UPTIME
arvore   gdg-arvore-vm_1   cloud-hypervisor       2   2G       Running   10.200.254.211   34 seconds ago   Up 34 seconds
$ delonix vm ssh arvore -- 'systemctl is-active gdg-arvore; ps -o user=,comm= -C gdg-arvore; ss -ltn | grep 8000'
active
app      gdg-arvore
LISTEN 0      128          0.0.0.0:8000      0.0.0.0:*
$ delonix vm destroy arvore -f
…
destroyed arvore — 5 artifact(s), 19.7 MiB freed
```

**O mesmo, em YAML.** O `vm.yaml` descreve a mesma VM no estilo de um `compose.yaml`
(contas, ficheiros e serviços por nome), e o `vm image build .` usa-o sem mais nada
(16 s). Sem os comentários:

```yaml
version: 1
images:
  gdg-arvore:
    distro: ubuntu
    release: "24.04"
    tag: gdg-arvore-vm:yaml
    size: 10G
    hostname: gdg-arvore
    vcpus: 2
    memory: 2G
    network: false
    users:
      - name: app
    files:
      - { src: dist/gdg-arvore,              dst: /usr/local/bin/gdg-arvore,                 mode: "0755" }
      - { src: dist/dados,                   dst: /usr/local/share/gdg-arvore }
      - { src: deploy/vm/gdg-arvore.service, dst: /etc/systemd/system/gdg-arvore.service,   mode: "0644" }
      - { src: cloud-init/99-gdg-arvore.cfg,         dst: /etc/cloud/cloud.cfg.d/99-gdg-arvore.cfg, mode: "0644" }
    services:
      enable: [gdg-arvore]
```

```console
$ delonix vm image build .
info building from ./vm.yaml (a VMfile is also here — `-f ./VMfile` builds it instead)
building 'gdg-arvore' as gdg-arvore-vm:yaml
[1/1] stage-1: FROM ubuntu:24.04
FROM ubuntu:24.04: official delonix base delonix-vm-base:ubuntu-24.04 (local)
 ✓ preparing the disk 📦 2.5s
 ✓ 31 steps inside the guest 🔧 6.0s
…
 ✓ compacting the image 🗜 5.5s
gdg-arvore-vm:yaml
```

**E declarado, com plan antes do apply.** O `deploy/vm/arvore-vm.yaml` junta um
`kind: VirtualMachine` com `spec.build` (o VMfile) e uma `kind: HTTPRoute` na porta
8180. Um só `apply` constrói a imagem, cria a VM e publica a app (15 s):

```yaml
apiVersion: compute.delonix.io/v1beta1
kind: VirtualMachine
metadata: { name: arvore-vm }
spec:
  build: { context: ../.., file: VMfile, tag: "gdg-arvore-vm:1" }
  vcpus: 2
  memory: 2G
---
apiVersion: networking.delonix.io/v1beta1
kind: HTTPRoute
metadata: { name: arvore-vm }
spec:
  entrypoints: [{ port: 8180 }]
  rules:
    - host: arvore.localhost
      paths: [{ path: /, backend: { service: arvore-vm, port: 8000 } }]
```

```console
$ delonix plan -f deploy/vm/arvore-vm.yaml
Plan for stack "vm"  (manifest: deploy/vm/arvore-vm.yaml)

  +   VirtualMachine/arvore-vm
  +   HTTPRoute/arvore-vm

Summary: 2 to create
$ delonix apply -f deploy/vm/arvore-vm.yaml
[1/1] stage-1: FROM ubuntu:24.04
FROM ubuntu:24.04: official delonix base delonix-vm-base:ubuntu-24.04 (local)
 ✓ preparing the disk 📦 3.5s
 ✓ 18 steps inside the guest 🔧 4.1s
…
gdg-arvore-vm:1
 ✓ building gdg-arvore-vm:1 🔨 13.8s
vm/arvore-vm: ensured
 ✓ VirtualMachine (1) 🖥 14.2s
httproute: proxy started (#787103) in the holder's netns
httproute: 1 route(s) on 1 listener(s) — proxy serving
 ✓ HTTPRoute (1) 🔀 0.4s
2 layer(s) in 14.6s
$ curl -s http://arvore.localhost:8180/api/v1/eu
delonix: backend 10.200.254.64:8000 unreachable: client error (Connect)
$ curl -s http://arvore.localhost:8180/ | grep -o '<title>.*</title>'      # ~10 s depois
<title>GDG-Luanda (Delonix) — a árvore de pedidos</title>
$ delonix get httproutes
httproute: proxy SERVING (holder) — 1 listener(s), 1 route(s)
  listener :8180
  arvore.localhost / → 10.200.254.64:8000
$ delonix plan -f deploy/vm/arvore-vm.yaml --detailed-exitcode; echo "exit=$?"
Plan for stack "vm"  (manifest: deploy/vm/arvore-vm.yaml)

  =   VirtualMachine/arvore-vm
  =   HTTPRoute/arvore-vm

Summary: 2 unchanged
exit=0
$ delonix stack destroy -f deploy/vm/arvore-vm.yaml
HTTPRoute/arvore-vm: removing
VirtualMachine/arvore-vm: removing
```

O mesmo pelo Makefile: `make vm-image` (vmdist + VMfile), `make vm` (vmdist + apply) e `make vm-completo` (vmdist + VMfile.completo).

**Um VMfile completo.** O `VMfile.completo` usa quase todas as instruções: `SLIM` (sem
docs, recomendados nem outras línguas), `INSTALL` e `REMOVE` de pacotes, `SSHKEY`,
`CLOUDINIT`, `AUTOSTART --only` (só arranca a app e o ssh), `BUDGET` (o build falha acima
de 1 GiB), `HYPERVISOR` e `BOOT direct` (o kernel arranca sem bootloader):

```dockerfile
FROM ubuntu:24.04

# ── propriedades do disco (aplicadas antes de qualquer passo) ───────────────
SIZE 10G
HOSTNAME gdg-arvore
# o gestor de pacotes nunca instala docs, recomendados nem outras línguas
SLIM --docs=off --recommends=off --locales=pt,en

# ── pacotes ──────────────────────────────────────────────────────────────────
INSTALL curl jq
REMOVE --packages=nano

# ── a conta do serviço e o acesso ────────────────────────────────────────────
USER app
# a chave fica em todas as cópias da imagem: para uma imagem pública, usar a seed do `vm create`
SSHKEY app ~/.ssh/id_ed25519.pub

# ── a app ────────────────────────────────────────────────────────────────────
COPY ./dist/gdg-arvore /usr/local/bin/gdg-arvore
COPY ./dist/dados /usr/local/share/gdg-arvore
COPY ./deploy/vm/gdg-arvore.service /etc/systemd/system/gdg-arvore.service
RUN chmod 0755 /usr/local/bin/gdg-arvore && install -d -o app -g app /home/app
ENV APP_ENV=production

# ── primeiro arranque: só valores simples (as listas são da seed do `vm create`)
CLOUDINIT ./cloud-init/99-gdg-arvore.cfg

# ── o que arranca: a app e o ssh; o resto é desligado (menos a canalização do motor)
AUTOSTART --only gdg-arvore ssh

# ── o que a VM é por omissão, e quanto pode pesar ────────────────────────────
VCPUS 2
MEMORY 2G
HYPERVISOR cloud-hypervisor
BUDGET 1G
BOOT direct --cmdline=console=ttyS0
LABEL org.opencontainers.image.title=gdg-arvore
```

O `INSTALL` precisa de rede, por isso este build leva `--network` e **faz-se em casa**:
demorou 46 s numa corrida e 5 min 28 s noutra, conforme o espelho do Ubuntu.

```console
$ delonix vm image build -f VMfile.completo --network -t gdg-arvore-vm:completo .
[1/1] stage-1: FROM ubuntu:24.04
FROM ubuntu:24.04: official delonix base delonix-vm-base:ubuntu-24.04 (local)
 ✓ preparing the disk 📦 5.1s
 ✓ 27 steps inside the guest 🔧 4m41s
footprint: root filesystem 401.1 MiB, 240 packages — largest: linux-modules-6.8.0-155-generic 37.9 MiB, linux-image-6.8.0-155-generic 14.5 MiB, libc6:amd64 13.1 MiB, grub-common 12.2 MiB, systemd 11.5 MiB
kernel 6.8.0-155-generic, initrd 8.9 MiB
AUTOSTART --only disabled 11: e2scrub_reap.service, grub-common.service, grub-initrd-fallback.service, systemd-pstore.service, systemd-timesyncd.service, apt-daily-upgrade.timer, apt-daily.timer, dpkg-db-backup.timer, e2scrub_all.timer, fstrim.timer, motd-news.timer
 ✓ extracting the kernel and initrd 🐧 17.4s
 ✓ compacting the image 🗜 8.4s
gdg-arvore-vm:completo
$ delonix vm image describe gdg-arvore-vm:completo | grep -E "^(Name|Size|Boot|Default)"
Name:           gdg-arvore-vm:completo
Size:           186.9 MiB
Boot:           direct (kernel 6.8.0-155-generic)
Default vCPUs:  2
Default memory: 2G
Default backend:cloud-hypervisor
```

Em palco, só o arranque e a prova (a chave do `SSHKEY` entra como `app`):

```console
$ delonix vm create arvore-completo --disk gdg-arvore-vm:completo --wait
Creating VM 'arvore-completo'…
 ✓ preparing the overlay disk 💽 0.1s
 ✓ configuring the network 🌐 0.2s
 ✓ starting the VM ▶ 0.2s
✓ VM 'arvore-completo' started.
arvore-completo
info vm 'arvore-completo' is up — ip 10.200.254.64
…
$ delonix vm ssh -l app arvore-completo -- 'systemctl is-active gdg-arvore; ps -o user=,comm= -C gdg-arvore; jq --version; dpkg -l nano 2>&1 | tail -1; cat /proc/cmdline; grep APP_ENV /etc/environment'
active
app      gdg-arvore
jq-1.7
dpkg-query: no packages found matching nano
root=UUID=71f794f9-f857-4a41-9e11-08daceb8f507 ro console=ttyS0
APP_ENV=production
$ delonix vm destroy arvore-completo -f
…
```

> ⚠️ **O `AUTOSTART --only` desliga também o ssh**, se não estiver na lista: com
> `AUTOSTART --only gdg-arvore`, o `ssh.socket` foi desligado e o `vm ssh` deu
> `Connection refused`. Por isso a linha é `AUTOSTART --only gdg-arvore ssh`.
>
> ⚠️ O `vm ssh` entra por omissão como `delonix`, com a chave do `--ssh-key` do `vm create`.
> Aqui não se passa nenhuma, e a chave vem do `SSHKEY` da imagem: daí o `-l app`.


> ⚠️ **Não repetir o `apply` com a VM de pé.** O `plan` diz `2 unchanged`, mas o `apply`
> volta a construir a imagem e recusa substituí-la debaixo da VM:
> `error[DX-5000] conflict: VM image 'gdg-arvore-vm:1' is the base disk of 1 VM(s):
> arvore-vm`. Para mudar a VM: `stack destroy` e `apply` de novo.
>
> ⚠️ **Os primeiros ~10 s depois do `apply` dão `backend … unreachable`**: a VM está de
> pé, mas a app ainda está a arrancar. Esperar, ou mostrar primeiro o `get httproutes`.
>
> ⚠️ O `expose:` do `VirtualMachine` publicaria a app com uma linha, mas usa sempre a
> porta 80, que neste portátil está ocupada (`cannot publish :80`). Por isso o manifest
> usa uma `HTTPRoute` explícita na 8180. O manifest não leva chave SSH, por isso aqui o
> `vm ssh` dá `Permission denied`; para entrar, usar o caminho do `vm create`.
>
> ⚠️ O cloud-init de uma imagem só pode ter valores simples. As listas (`write_files`,
> `runcmd`, `users`) são substituídas pela seed de cada `vm create`, e o build avisa. Por
> isso a unidade systemd e a conta `app` vêm do VMfile, e não do cloud-init.

---

## 5. O cluster Kubernetes: imagem e deploy

O cluster foi criado no passo 0.3. A imagem está no store local do host, **não** no
containerd do nó. O `cluster load` passa-a para lá, sem registry:

```console
$ delonix cluster load --name gdg gdg-arvore:dev
info Loading images into cluster "gdg"
 • Packing docker.io/library/gdg-arvore:dev 📦
 ✓ Packing docker.io/library/gdg-arvore:dev 📦 0.0s
 • docker.io/library/gdg-arvore:dev → 1 node(s) 🚚
 ✓ docker.io/library/gdg-arvore:dev → 1 node(s) 🚚 0.3s
images available to the kubelet — use `imagePullPolicy: IfNotPresent`
$ kubectl --context delonix-gdg apply -k deploy/k8s
namespace/gdg created
service/arvore created
service/cliente created
service/painel created
deployment.apps/arvore created
deployment.apps/painel created
statefulset.apps/cliente created
$ delonix cluster --name gdg get pods -n gdg
NAME                      READY   STATUS    RESTARTS   AGE
arvore-85f59c7fb7-xj45c   1/1     Running   0          64s
cliente-0                 1/1     Running   0          64s
cliente-1                 1/1     Running   0          64s
cliente-2                 1/1     Running   0          64s
cliente-3                 1/1     Running   0          64s
cliente-4                 1/1     Running   0          64s
cliente-5                 1/1     Running   0          64s
painel-76c8758985-4m95t   1/1     Running   0          64s
```
(`delonix cluster --name gdg <args>` passa os argumentos ao `kubectl` com o contexto
certo.)

### O erro de «docker registry» do `cluster load`: a ordem

**O `cluster load` funciona; o erro vem da ordem.** Se o `apply -k` correr antes do
`cluster load`, ou se o cluster tiver sido recriado (a imagem vive no containerd do nó
e desaparece com ele), o kubelet não encontra a imagem e vai procurá-la ao Docker Hub:

```console
$ kubectl --context delonix-gdg apply -k deploy/k8s          # ANTES do cluster load
…
$ kubectl --context delonix-gdg -n gdg get pods
NAME                      READY   STATUS             RESTARTS   AGE
arvore-85f59c7fb7-xj45c   0/1     ImagePullBackOff   0          25s
cliente-0                 0/1     ImagePullBackOff   0          25s
…
painel-76c8758985-4m95t   0/1     ImagePullBackOff   0          25s
$ kubectl --context delonix-gdg -n gdg describe pod -l app=painel | grep -A12 '^Events'
…
  Normal   Pulling    9s (x2 over 24s)  kubelet            spec.containers{painel}: Pulling image "gdg-arvore:dev"
  Warning  Failed     8s (x2 over 22s)  kubelet            spec.containers{painel}: Failed to pull image "gdg-arvore:dev": failed to pull and unpack image "docker.io/library/gdg-arvore:dev": failed to resolve reference "docker.io/library/gdg-arvore:dev": pull access denied, repository does not exist or may require authorization: server message: insufficient_scope: authorization failed
  Warning  Failed     8s (x2 over 22s)  kubelet            spec.containers{painel}: Error: ErrImagePull
```

**A correcção é só correr o `cluster load`.** Os pods recuperam sozinhos, sem
`rollout restart`: medidos **12 s** até estarem todos `Running`.

Os outros erros possíveis do mesmo comando:

```console
$ delonix cluster load --name gdg gdg-arvore:nao-existe       # imagem que não existe no host
info Loading images into cluster "gdg"
error[DX-4401] no such image gdg-arvore:nao-existe
$ delonix cluster load --name gdg docker-image gdg-arvore:dev # a sintaxe do kind
info Loading images into cluster "gdg"
error[DX-4401] no such image docker-image
```
O primeiro acontece depois de um `delonix rmi` (ou de uma limpeza do host): voltar a
correr o `make image`. O segundo é o `kind load docker-image`: no delonix não há a
palavra `docker-image`.

### 5a. Tudo de uma vez: `make k8s` (build + load + apply + restart)

Depois de mudar o código, o `make k8s` faz a sequência certa por si (e evita o erro
acima):

```console
$ make k8s
delonix build -t gdg-arvore:dev .
 ✓ RUN mkdir src && echo "fn main() {}" > src/main.rs && echo "… 27.0s
 ✓ COPY . /src 13.4s
 ✓ RUN cargo build --release --locked --quiet || cargo build --… 19.3s
 ✓ RUN cp "target/release/gdg-arvore" /usr/local/bin/gdg-arvore 31.6s
 ✓ COPY --from=build /usr/local/bin/gdg-arvore /usr/local/bin/g… 0.2s
 ✓ COPY dados/ /usr/local/share/gdg-arvore/ 0.2s
 ✓ Packaging the image 📦 0.3s
f8ffb9153878
delonix cluster load --name gdg gdg-arvore:dev
info Loading images into cluster "gdg"
 • Packing docker.io/library/gdg-arvore:dev 📦
 ✓ Packing docker.io/library/gdg-arvore:dev 📦 0.0s
 • docker.io/library/gdg-arvore:dev → 1 node(s) 🚚
 ✓ docker.io/library/gdg-arvore:dev → 1 node(s) 🚚 1.4s
images available to the kubelet — use `imagePullPolicy: IfNotPresent`
kubectl --context delonix-gdg apply -k deploy/k8s
namespace/gdg unchanged
…
statefulset.apps/cliente unchanged
kubectl --context delonix-gdg -n gdg rollout restart deploy/painel deploy/arvore sts/cliente
deployment.apps/painel restarted
deployment.apps/arvore restarted
statefulset.apps/cliente restarted
kubectl --context delonix-gdg -n gdg rollout status deploy/arvore
Waiting for deployment "arvore" rollout to finish: 1 old replicas are pending termination...
deployment "arvore" successfully rolled out
```
(rc=0, **105 s**.)

> ⚠️ **O `make k8s` derruba o `make painel`** (e com ele o URL público do 6b), porque o
> `rollout restart` troca o pod do painel:
> ```console
> E1210 00:07:33.157584 2785114 portforward.go:522] "Unhandled Error" err="an error occurred forwarding 18090 -> 8000: … network namespace for sandbox \"882f6002…\" is closed"
> error: lost connection to pod
> make: *** [Makefile:85: painel] Error 1
> ```
> O túnel continua `Running` mas responde **502**. Voltar a correr o `make painel`
> basta: o mesmo URL volta a dar **200** (medido). O Gateway do 6a não tem este
> problema, porque o motor gere o port-forward.

### 5b. O HPA

```console
$ kubectl --context delonix-gdg top pods -n gdg
NAME                      CPU(cores)   MEMORY(bytes)
arvore-85f59c7fb7-xj45c   3m           9Mi
cliente-0                 3m           8Mi
cliente-2                 3m           8Mi
cliente-3                 3m           8Mi
cliente-5                 3m           8Mi
painel-76c8758985-4m95t   4m           30Mi
$ make hpa
kubectl --context delonix-gdg apply -f deploy/k8s/hpa.yaml
horizontalpodautoscaler.autoscaling/arvore created
$ kubectl --context delonix-gdg -n gdg get hpa
NAME     REFERENCE           TARGETS       MINPODS   MAXPODS   REPLICAS   AGE
arvore   Deployment/arvore   cpu: 1%/70%   1         8         1          20s
```
(O `top` responde ~5 s depois do rollout do metrics-server.)

> ❌ **Tirado do slide para esta demo:** `kind: Environment` + `delonix app deploy -e …`.
> Só serve projectos com `deploy/helm/` e `Dockerfile.prod`, e o `gdg-arvore` não tem
> nenhum dos dois (`app deploy: … has no deploy/helm/`). No `arvore-nova` do passo 1 já
> serviria.

---

## 6. A Internet: `kind: Gateway`

### 6a. O painel do cluster, sem port-forward à mão (recomendado)

O Gateway aponta ao **Service**, e o motor gere ele próprio o `port-forward`. Em
`~/palco/gateway.yaml` (pasta própria, como no passo 3):

```yaml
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

```console
$ delonix manifest validate -f gateway.yaml
stack validate: OK — 1 document(s), all references resolved
$ delonix plan -f gateway.yaml
Plan for stack "palco"  (manifest: gateway.yaml)

  +   Gateway/arvore-palco

Summary: 1 to create
$ delonix apply -f gateway.yaml
 • Gateway (1) 🌍
tunnel/arvore-palco: running (origin ready) — https://wjcfl-197-148-40-67.free.pinggy.net
  note: the backend now receives `Host: wjcfl-197-148-40-67.free.pinggy.net`. A framework that validates it must be told the name — …
 ✓ Gateway (1) 🌍 3.1s
1 layer(s) in 3.1s
$ delonix get gateways
NAME           PROVIDER   LOCAL PORT   PUBLIC URL                                    STATUS    UPTIME
arvore-palco   pinggy          43739   https://wjcfl-197-148-40-67.free.pinggy.net   Running   Up 6 seconds
$ curl -s https://wjcfl-197-148-40-67.free.pinggy.net/api/v1/eu
{"aparelho":"pc","ip":"197.148.40.67","operadora":"TV Cabo"}
$ curl -s https://wjcfl-197-148-40-67.free.pinggy.net/ | grep -o '<title>.*</title>'
<title>GDG-Luanda (Delonix) — a árvore de pedidos</title>
$ delonix plan -f gateway.yaml --detailed-exitcode; echo "exit=$?"
Plan for stack "palco"  (manifest: gateway.yaml)

  =   Gateway/arvore-palco

Summary: 1 unchanged
exit=0
$ delonix delete gateway arvore-palco
tunnel/arvore-palco: removed
```

### 6b. O caminho do README: `make painel` + `publicar.yaml` (fica aberto para a palestra)

O painel por port-forward, num terminal próprio (fica a correr e impede a suspensão):

```console
$ make painel
systemd-inhibit --what=sleep:idle:handle-lid-switch --who=gdg-arvore --why=palestra kubectl --context delonix-gdg -n gdg port-forward --address 127.0.0.1 svc/painel 18090:8000
Forwarding from 127.0.0.1:18090 -> 8000
Handling connection for 18090
```

Noutro terminal, o túnel cloudflare para a 18090:

```console
$ delonix plan -f deploy/delonix/publicar.yaml --detailed-exitcode; echo "exit=$?"
Plan for stack "delonix"  (manifest: deploy/delonix/publicar.yaml)

  +   Gateway/gdg-arvore-publico

Summary: 1 to create
exit=2
$ delonix stack apply -f deploy/delonix/publicar.yaml
 • Gateway (1) 🌍
tunnel/gdg-arvore-publico: running — https://concentration-mechanisms-todd-limit.trycloudflare.com
  note: the backend now receives `Host: concentration-mechanisms-todd-limit.trycloudflare.com`. …
 ✓ Gateway (1) 🌍 15.6s
1 layer(s) in 15.6s
$ delonix get gateways
NAME                 PROVIDER     LOCAL PORT   PUBLIC URL                                                      STATUS    UPTIME
gdg-arvore-publico   cloudflare        18090   https://concentration-mechanisms-todd-limit.trycloudflare.com   Running   Up About a minute
$ curl -s -o /dev/null -w '%{http_code} %{time_total}s\n' https://concentration-mechanisms-todd-limit.trycloudflare.com/
200 0.238255s
$ curl -s https://concentration-mechanisms-todd-limit.trycloudflare.com/plateia | grep -o '<title>.*</title>'
<title>GDG-Luanda (Delonix) — entra na árvore</title>
$ delonix plan -f deploy/delonix/publicar.yaml --detailed-exitcode; echo "exit=$?"
Plan for stack "delonix"  (manifest: deploy/delonix/publicar.yaml)

  =   Gateway/gdg-arvore-publico

Summary: 1 unchanged
exit=0
```

> ⚠️ **O `stack apply` deixa um processo vivo, pai do `cloudflared`.** Fechar o terminal
> (ou correr o comando dentro de algo que mata os filhos, como uma unidade systemd
> normal) mata o túnel: o `get gateways` passa a `Stopped`. Medido nesta validação. Se
> acontecer: `delonix delete gateways gdg-arvore-publico` e repetir o `stack apply`
> (o URL muda).
>
> ⚠️ **O port-forward do `make painel` morre sozinho ao fim de umas horas**, com os pods
> sãos: `error: lost connection to pod`, e o URL público passa a dar **502**. Aconteceu
> duas vezes nesta preparação (2026-12-08 e 2026-12-10, às 02:32). O túnel não precisa
> de ser refeito: basta voltar a correr o `make painel`, e o mesmo URL volta a 200.
> Abrir o painel pouco antes da palestra, e não na véspera.
>
> ⚠️ **Com o túnel aberto, o `stack apply` de qualquer ficheiro de `deploy/delonix/`
> dá `DX-9003`** (o lock do stack `delonix` está seguro por esse processo). Construir e
> aplicar tudo **antes** de abrir o túnel, ou usar o Gateway do 6a, que fica noutra
> pasta e portanto noutro stack.

### 6c. Só um contentor, num comando (sem manifest)

```console
$ delonix run -d --name arvore -p 8080:8000 -e MODO=tudo -e PORT=8000 -e SEIVA_TRUST_FORWARDED_FOR=true gdg-arvore:dev
6208d50da3402420
$ delonix net tunnel expose 8080 --name arvore-tunel
tunnel/arvore-tunel: running (origin ready) — https://kcnua-197-148-40-67.free.pinggy.net
  note: the backend now receives `Host: kcnua-197-148-40-67.free.pinggy.net`. …
$ delonix get gateways
NAME           PROVIDER   LOCAL PORT   PUBLIC URL                                    STATUS    UPTIME
arvore-tunel   pinggy           8080   https://kcnua-197-148-40-67.free.pinggy.net   Running   Up 3 seconds
$ curl -s https://kcnua-197-148-40-67.free.pinggy.net/api/v1/eu
{"aparelho":"pc","ip":"197.148.40.67","operadora":"TV Cabo"}
$ delonix delete gateway arvore-tunel
tunnel/arvore-tunel: removed
$ delonix rm -f arvore
6208d50da3402420
```

> ⚠️ **Sem `-e SEIVA_TRUST_FORWARDED_FOR=true`**, todos chegam pelo túnel como a mesma
> origem (`{"ip":"10.0.2.2","operadora":"rede local"}`). Ligar isto só quando o único
> caminho até à app é o túnel.
>
> ⚠️ **O URL grátis do pinggy traz o IP público do portátil** (`kcnua-197-148-40-67…`),
> e esse URL vai para o QR. O `cloudflare` (6b) não traz.

---

## 7. Escalar

```console
$ kubectl --context delonix-gdg -n gdg scale deploy/arvore --replicas=4
deployment.apps/arvore scaled
$ kubectl --context delonix-gdg -n gdg get hpa,pods
NAME                                         REFERENCE           TARGETS       MINPODS   MAXPODS   REPLICAS   AGE
horizontalpodautoscaler.autoscaling/arvore   Deployment/arvore   cpu: 1%/70%   1         8         1          2m58s

NAME                          READY   STATUS    RESTARTS   AGE
pod/arvore-85f59c7fb7-djbgv   1/1     Running   0          1s
pod/arvore-85f59c7fb7-hn96g   1/1     Running   0          1s
pod/arvore-85f59c7fb7-tnt52   1/1     Running   0          1s
pod/arvore-85f59c7fb7-xj45c   1/1     Running   0          4m46s
pod/cliente-0                 1/1     Running   0          4m46s
…
pod/painel-76c8758985-4m95t   1/1     Running   0          4m46s
$ kubectl --context delonix-gdg -n gdg get hpa,pods -w
```
(O `-w` fica a correr e acrescenta uma linha por mudança. Alvo do HPA: 70% de 250m,
com o gerador a 30/s mais a ⚡ Rajada.)

> ⚠️ **Com o HPA ligado, o `scale` à mão dura pouco**: sem carga, o HPA devolve o
> `arvore` a 1 réplica ao fim de ~5 min. Para mostrar o `scale`, fazê-lo antes do
> `make hpa`; com o HPA, mostrar a ⚡ Rajada a subir as réplicas.

---

## 8. Supply chain: SBOM, CVEs, assinatura e attestations

Corrido de ponta a ponta com um **registry local** (`registry:2` na porta 5000). O `sign`,
o `--attach` e o `attestations` precisam de um registry, mas assim nada sai para um
registry público.

### 8.1 Build com provenance (em casa: 3 min)

```console
$ cd ~/workspaces/ngolacloud/gdg-arvore
$ delonix build --provenance=min -t gdg-arvore:dev .
 ✓ COPY Cargo.toml ./ 19.6s
 ✓ RUN mkdir src && echo "fn main() {}" > src/main.rs && echo "… 35.5s
 ✓ COPY . /src 17.7s
 ✓ RUN cargo build --release --locked --quiet || cargo build --… 22.7s
 ✓ RUN cp "target/release/gdg-arvore" /usr/local/bin/gdg-arvore 58.4s
 ✓ COPY --from=build /usr/local/bin/gdg-arvore /usr/local/bin/g… 7.5s
 ✓ COPY dados/ /usr/local/share/gdg-arvore/ 1.2s
 ✓ Packaging the image 📦 0.2s
7117119779ac
```
(rc=0, 172 s. O `--provenance=min` não regista os valores dos build-args, por isso é
seguro em qualquer build.)

### 8.2 Ler a imagem sem a correr

```console
$ delonix image provenance gdg-arvore:dev | head -24
{
  "buildDefinition": {
    "buildType": "https://github.com/ngolacloud/delonix/build@v1",
    "externalParameters": {
      "buildArgs": {},
      "dockerfile": "./Delonixfile",
      "platform": "amd64",
      "target": "gdg-arvore:dev"
    },
    "internalParameters": {},
    "resolvedDependencies": [
      {
        "digest": {
          "sha256": "311bdcc0a31d987b7fe9e3ea5fb941b7c0fb849e985724105e19c226bca2976c"
        },
        "uri": "gcr.io/distroless/cc-debian12:nonroot"
      },
      {
        "digest": {
          "sha256": "bd87f1b314f1f2fdc33693c2d57a945f5597602f63261311dbfe7debabf73393"
        },
        "uri": "rust:1.90-slim-bookworm"
      }
    ]
$ delonix image scan --sbom gdg-arvore:dev
SBOM of 7117119779ac — 11 package(s):
PACKAGE           VERSION             ECOSYSTEM
base-files        12.4+deb12u15       Dpkg
ca-certificates   20250419~deb12u1    Dpkg
gcc-12-base       12.2.0-14+deb12u1   Dpkg
libc6             2.36-9+deb12u14     Dpkg
libgcc-s1         12.2.0-14+deb12u1   Dpkg
libgomp1          12.2.0-14+deb12u1   Dpkg
libssl3           3.0.20-1~deb12u2    Dpkg
libstdc++6        12.2.0-14+deb12u1   Dpkg
media-types       10.0.0              Dpkg
netbase           6.4                 Dpkg
tzdata            2026b-0+deb12u1     Dpkg
$ delonix image sbom gdg-arvore:dev | head -12
{
  "SPDXID": "SPDXRef-DOCUMENT",
  "creationInfo": {
    "comment": "Generated by reading the image's own layers (apk/dpkg package databases), without mounting or running it. Covers installed OS packages only — does not cover application-level dependencies (pip/npm/…) …",
    "created": "1970-01-01T00:00:00Z",
    "creators": [
      "Tool: delonix-scanner",
      "Organization: angolardevops"
    ]
  },
  "dataLicense": "CC0-1.0",
  "documentNamespace": "https://github.com/ngolacloud/delonix/image-sbom/7117119779ac",
```
(A provenance diz de que imagens base, fixadas por digest, saiu a build. O SBOM é um
documento SPDX 2.3 com os 11 pacotes do sistema da distroless.)

### 8.3 CVEs: o scan com o feed vivo do Debian

> Precisa do delonix **`4790c38b9` ou mais novo** (PR #1338). Os mais antigos não leem o
> feed vivo (`DX-1419 zip64 is not supported`), e o único feed que liam, o
> `Debian:12/all.zip`, está congelado desde 2024-10-04: davam «0» numa imagem com 85
> vulnerabilidades.

Sem nenhum feed, o scan usa uma base de exemplo de 5 entradas e diz que o resultado não
vale:

```console
$ delonix image scan gdg-arvore:dev
Vulnerability Scan · 7117119779ac
  SBOM: 11 package(s) · Debian:12   advisories: 5   vulnerabilities: 0   with a fix: 0
  CRITICAL 0   HIGH 0   MEDIUM 0   LOW 0
  database source: EMBEDDED database (placeholder) (5 advisories)
warning EMBEDDED CVE database (placeholder, 5 entries) — NOT a real feed; a "no vulnerabilities" is not to be trusted. Sync: `delonix image scan --update --feed https://osv-vulnerabilities.storage.googleapis.com/Debian/all.zip`
  no matches in the placeholder database (not conclusive)
```

Sincronizar o feed vivo (em casa: 92 MB, ~27 s):

```console
$ time delonix image scan --update --feed https://osv-vulnerabilities.storage.googleapis.com/Debian/all.zip
syncing the CVE feed from https://osv-vulnerabilities.storage.googleapis.com/Debian/all.zip…
→ OSV zip export detected: 214670 advisories converted (Alpine/Debian/Ubuntu)
  newest record 2026-12-10 · 1981 withdrawn record(s) skipped
advisories database synced: 214675 entries (214670 new) from https://osv-vulnerabilities.storage.googleapis.com/Debian/all.zip

real	0m26.645s
user	0m11.028s
sys	0m0.979s
```

O scan da imagem da demo (0,6 s):

```console
$ delonix image scan gdg-arvore:dev
Vulnerability Scan · 7117119779ac
  SBOM: 11 package(s) · Debian:12   advisories: 214675   vulnerabilities: 85   with a fix: 20
  CRITICAL 0   HIGH 0   MEDIUM 73   LOW 12
  database source: synced from https://osv-vulnerabilities.storage.googleapis.com/Debian/all.zip (214675 advisories)
  coverage: 67272 advisories for Debian:12 · newest record 2026-12-10
SEVERITY   PACKAGE           VERSION             FIXED              CVE
Medium     ca-certificates   20250419~deb12u1    20250419~deb12u2   DLA-4845-1
Medium     libc6             2.36-9+deb12u14     2.36-9+deb12u15    CVE-2026-115819
Medium     libc6             2.36-9+deb12u14     2.36-9+deb12u15    CVE-2026-121758
Medium     libc6             2.36-9+deb12u14     2.36-9+deb12u15    CVE-2026-126765
Medium     libc6             2.36-9+deb12u14     2.36-9+deb12u15    CVE-2026-136270
…
Low        libc6             2.36-9+deb12u14     (no fix yet)       CVE-2019-1010023
Low        libc6             2.36-9+deb12u14     (no fix yet)       CVE-2019-1010024
Low        libc6             2.36-9+deb12u14     (no fix yet)       CVE-2019-1010025
Low        libc6             2.36-9+deb12u14     (no fix yet)       CVE-2019-9192
Low        libgcc-s1         12.2.0-14+deb12u1   (no fix yet)       CVE-2022-27943
Low        libgomp1          12.2.0-14+deb12u1   (no fix yet)       CVE-2022-27943
Low        libssl3           3.0.20-1~deb12u2    (no fix yet)       CVE-2025-27587
Low        libstdc++6        12.2.0-14+deb12u1   (no fix yet)       CVE-2022-27943
$ delonix image scan --fail-on medium gdg-arvore:dev >/dev/null; echo "exit=$?"
exit=1
```

São **85 vulnerabilidades, 20 com correcção**, todas no `libc6`, `libssl3`, nas
bibliotecas do `gcc-12`, `ca-certificates` e `tzdata`. A causa é a **base da imagem estar
desactualizada**: a `python:3.12-slim-bookworm` já traz o `libssl3 3.0.22`. É uma boa
história para o palco: o scan aponta, e um rebuild com a base actual corrige.

As outras duas imagens:

```console
$ delonix image scan python:3.12-slim-bookworm | head -5
Vulnerability Scan · f4a31709c79e
  SBOM: 105 package(s) · Debian:12   advisories: 214675   vulnerabilities: 383   with a fix: 51
  CRITICAL 0   HIGH 0   MEDIUM 293   LOW 90
  database source: synced from https://osv-vulnerabilities.storage.googleapis.com/Debian/all.zip (214675 advisories)
  coverage: 67272 advisories for Debian:12 · newest record 2026-12-10
$ delonix image scan debian:12.0 | head -5
Vulnerability Scan · 3676c78a12ad
  SBOM: 88 package(s) · Debian:12   advisories: 214675   vulnerabilities: 382   with a fix: 188
  CRITICAL 0   HIGH 0   MEDIUM 313   LOW 69
  database source: synced from https://osv-vulnerabilities.storage.googleapis.com/Debian/all.zip (214675 advisories)
  coverage: 67272 advisories for Debian:12 · newest record 2026-12-10
```

Comparado com o trivy 0.76.2, na mesma hora e nas mesmas imagens:

| imagem | delonix: total | delonix: com correcção | trivy: total | trivy: com correcção |
|---|---|---|---|---|
| `gdg-arvore:dev` | 85 | 20 | 85 | 20 |
| `python:3.12-slim-bookworm` | 383 | 51 | 398 | 57 |
| `debian:12.0` | 382 | 188 | 393 | 189 |

> ⚠️ **Não comparar as severidades.** O delonix ainda não lê a pontuação CVSS: usa só a
> urgência do Debian, que quase nunca vem preenchida, e por isso tudo sai `Medium` ou
> `Low`. O trivy dá 2 `HIGH` na `gdg-arvore:dev`, e os dois estão na lista do delonix
> como `Medium`:
>
> ```
> Medium     libc6             2.36-9+deb12u14     2.36-9+deb12u15    CVE-2026-136270
> Medium     libssl3           3.0.20-1~deb12u2    3.0.22-1~deb12u2   CVE-2026-84782
> ```
>
> As contagens e as correcções batem certo; a severidade é o que falta («Fase 2» no
> delonix). Nas imagens maiores, o trivy encontra mais uns 3-4%.

A `debian:12.0` (de Junho de 2023; o pull em casa, `delonix pull debian:12.0`) serve
para mostrar uma imagem velha: 188 das 382 já têm correcção.

### 8.4 Publicar, assinar, verificar e anexar (no registry local)

```console
$ delonix run -d --name registo -p 5000:5000 registry:2
pulling registry:2…
1cf609c8c653b7e7
$ delonix tag gdg-arvore:dev localhost:5000/gdg-arvore:dev
gdg-arvore:dev -> localhost:5000/gdg-arvore:dev
$ delonix push localhost:5000/gdg-arvore:dev
… INFO delonix_oci::registry: pushing gdg-arvore:dev to localhost:5000 repo=gdg-arvore reference=dev host=localhost:5000
… INFO delonix_oci::registry: pushed: localhost:5000/gdg-arvore:dev host=localhost:5000 repo=gdg-arvore reference=dev digest=sha256:ba8c8c4d…
localhost:5000/gdg-arvore:dev  sha256:ba8c8c4dc73ddbd30286bd928e1cb8fc58e172c95c34b671b232d84532b20a4b
$ delonix image sign localhost:5000/gdg-arvore:dev
… INFO delonix_oci::registry: pushing signature artifact gdg-arvore:sha256-ba8c8c4d….sig to localhost:5000 …
… INFO delonix_oci::registry: pushed: localhost:5000/gdg-arvore:sha256-ba8c8c4d….sig …
signed localhost:5000/gdg-arvore:dev (sha256:ba8c8c4dc73ddbd30286bd928e1cb8fc58e172c95c34b671b232d84532b20a4b)
public key: /home/walter/.local/share/delonix/keys/image-signing.pub — share this with anyone who needs to `image verify`
$ delonix image verify localhost:5000/gdg-arvore:dev ~/.local/share/delonix/keys/image-signing.pub
OK: valid signature for localhost:5000/gdg-arvore:dev (sha256:ba8c8c4dc73ddbd30286bd928e1cb8fc58e172c95c34b671b232d84532b20a4b)
```

Com uma chave que não é a do assinante, o `verify` recusa (exit 1):

```console
$ openssl ecparam -genkey -name prime256v1 | openssl ec -pubout -out outra.pub
$ delonix image verify localhost:5000/gdg-arvore:dev outra.pub
error[DX-1414] invalid argument: invalid signature: no signature for localhost:5000/gdg-arvore:dev matches the given key
```

O SBOM e a provenance vão para o registry como attestations in-toto (OCI 1.1 referrers):

```console
$ delonix image sbom localhost:5000/gdg-arvore:dev --attach
… INFO delonix_oci::registry: attached in-toto attestation subject=sha256:ba8c8c4d… predicate=https://spdx.dev/Document …
attached SBOM attestation sha256:2ed28c5503e86c291cb9698665fb0165cbd7763b3163cc9662bbb58183748251 to localhost:5000/gdg-arvore:dev (subject sha256:ba8c8c4dc73ddbd30286bd928e1cb8fc58e172c95c34b671b232d84532b20a4b)
$ delonix image provenance localhost:5000/gdg-arvore:dev --attach
… INFO delonix_oci::registry: attached in-toto attestation subject=sha256:ba8c8c4d… predicate=https://slsa.dev/provenance/v1 …
attached provenance attestation sha256:5e3785045bca37fca8c9fc645a82ba9875706cca27b92a8551a5036c5cebbdd2 to localhost:5000/gdg-arvore:dev (subject sha256:ba8c8c4dc73ddbd30286bd928e1cb8fc58e172c95c34b671b232d84532b20a4b)
$ delonix image attestations localhost:5000/gdg-arvore:dev
sha256:2ed28c5503e86c291cb9698665fb0165cbd7763b3163cc9662bbb58183748251  application/vnd.docker.attestation.manifest.v1+json  https://spdx.dev/Document
sha256:5e3785045bca37fca8c9fc645a82ba9875706cca27b92a8551a5036c5cebbdd2  application/vnd.docker.attestation.manifest.v1+json  https://slsa.dev/provenance/v1
$ delonix rm -f registo
1cf609c8c653b7e7
```
(Cada passo demora 0,1 a 1,3 s. A chave privada é gerada no primeiro `sign`, em
`~/.local/share/delonix/keys/image-signing.key`, e nunca é impressa.)

> ⚠️ O `push`, o `sign` e o `--attach` imprimem linhas `INFO delonix_oci::registry` com
> timestamps antes do resultado (encurtadas acima com `…`). São esperadas.
>
> ⚠️ **O `delonix build` desta secção substitui a `gdg-arvore:dev` local.** O cluster não
> muda enquanto não se correr o `cluster load` (ou o `make k8s`).

---

## 9. Bash: shell no contentor, completação, scripts e dashboard

### 9.1 Um shell dentro do contentor

A `gdg-arvore:dev` é **distroless e não tem shell**, e o delonix diz isso:

```console
$ delonix exec arvore
delonix: exec /bin/sh: ENOENT: No such file or directory
```

Num contentor com shell (um alpine), o `exec` sem comando abre o `sh`:

```console
$ delonix run -d --name caixa alpine:3.20 sleep infinity
dd955a6d0fa45e57
$ delonix exec caixa sh -c "id; cat /etc/os-release | head -2; ps"
uid=0(root) gid=0(root)
NAME="Alpine Linux"
ID=alpine
PID   USER     TIME  COMMAND
    1 root      0:00 sleep infinity
    2 root      0:00 ps
$ delonix exec -it caixa
/ # echo dentro: $(hostname) $(id -u); exit
dentro: caixa 0
$ delonix rm -f caixa
dd955a6d0fa45e57
```
(O `uid=0` é o root **do contentor**: no host, esse processo é um uid sem privilégios,
como no passo 2.)

> ⚠️ O `-it` precisa de um terminal a sério. Corrido sem tty (por exemplo, dentro de um
> script com o stdin redireccionado), fica à espera para sempre. Em palco é o terminal
> normal, por isso não há problema.

### 9.2 Completação no bash (o Tab conhece os teus contentores)

```console
$ source <(delonix completion shell bash)          # já está no ~/.bashrc deste portátil
$ delonix vm cr<Tab>
create
$ delonix image s<Tab>
sign	scan	sbom	save	search
$ delonix exec <Tab>
caixa			gdg-control-plane	ekuikui-camacupa-17	--detach
arvore			mandume-luanda-31	django-app-redis	--interactive
registo			delonix-labs		django-app-rabbitmq	--tty
$ delonix cluster load --name <Tab>
gdg
```
A completação é **dinâmica**: os nomes dos contentores e dos clusters vêm do estado do
motor naquele momento. Para a instalar de vez:
`delonix completion shell bash > ~/.local/share/bash-completion/completions/delonix`.

### 9.3 Um script bash que conduz o delonix

`palco.sh` sobe a árvore, espera que fique pronta, corre o smoke test do repositório e
lê o estado em JSON:

```bash
#!/usr/bin/env bash
set -euo pipefail
cd ~/workspaces/ngolacloud/gdg-arvore

delonix rm -f arvore >/dev/null 2>&1 || true
id=$(delonix run -d --name arvore -p 8080:8000 -e MODO=tudo -e PORT=8000 gdg-arvore:dev)
echo "contentor: ${id:0:12}"

for i in $(seq 1 20); do
  curl -sf localhost:8080/health/ready >/dev/null && break
  sleep 0.5
done

./scripts/smoke.sh http://localhost:8080

delonix ps -o json | jq -r '.[] | select(.name | test("arvore")) | "\(.name)  \(.image)  \(.status)"'
```

```console
$ ./palco.sh
contentor: 7fe9aeade5c0
smoke: OK (http://localhost:8080)
arvore  gdg-arvore:dev  Up 1 second
```
(0,3 s do `run` ao fim do smoke test, que verifica 12 coisas: saúde, pedidos, validação,
CSP, plateia, toque e QR.)

### 9.4 O dashboard

Num terminal, `delonix dashboard` abre a TUI (estilo htop), com os separadores All,
Containers, VMs, Networks, Storage e Images. Para um script ou um ecrã fixo:

```console
$ delonix dashboard --once
DELONIX — SUMMARY

  CONTAINERS        8/9 running / total
  VMs               0/1 running / total
  NETWORKS            5 defined
  VOLUMES            19 + network storage
  IMAGES             33 cached
  SECRETS             0 in vault
  MEMORY       393.4 MiB of 26.28 GiB slice limit
  TRAFFIC      49.0 MiB / 28.9 MiB rx / tx (cumulative) — 5 container(s) not measured (host/none network)
  STORAGE      31.69 GiB images+volumes+VMs+containers

KIND             NAME                                  STATUS    UP                   CPU    MEM         I/O R/W   NET DOWN/UP           INFO
Container        arvore                                running   9 seconds            n/a*   23.3 MiB    -         -                     gdg-arvore:dev
Container        gdg-control-plane                     running   33 minutes           n/a*   21.2 MiB    -         ↓48.9 MiB/↑28.9 MiB   kindest/node:v1.37.
Container        mandume-luanda-31                     crashed   Less than a second   -      -           -         -                     nginx
…
* CPU%: interactive TUI only (needs two samples to compute a rate)

⚠ PROBLEMS IDENTIFIED (1)
  container/mandume-luanda-31 — killed by signal (crash)
$ delonix dashboard --scope container --once
DELONIX — CONTAINERS

  RUNNING             8 Running
  TOTAL               9 all states
  STOPPED             1 not Running
…
$ delonix dashboard --json | jq keys
[
  "activity",
  "containers_total",
  "cpu_usage_usec",
  "mem_bytes",
  "mem_bytes_limit",
  "problems",
  "rows",
  "scope",
  "tiles",
  "vm_mem_bytes",
  "vm_mem_configured_bytes",
  "vms_running",
  "vms_total"
]
```

> ⚠️ **O dashboard mostra tudo o que este portátil tem**, incluindo contentores de outros
> projectos e o `mandume-luanda-31` em crash, que aparece em «PROBLEMS IDENTIFIED».
> Antes da palestra, parar ou apagar o que não é da demo, ou usar
> `--scope container`. O CPU% só aparece na TUI, que precisa de duas amostras.

---

## 10. Métricas e OpenTelemetry

### 10.1 As métricas do próprio motor (sem agente, sem daemon)

```console
$ delonix system metrics
Containers:     8/9 running
VMs:            0/1 running
Networks:       5
Volumes:        19
Images:         33
Secrets:        0
Memory:         390.3 MiB / 26.28 GiB
Network:        rx 49.6 MiB / tx 29.6 MiB
Unmeasured:     5 container(s) (host/none networking)
Disk:
  images:       9.32 GiB
  volumes:      412.0 KiB
  vm images:    7.20 GiB
  containers:   15.17 GiB
$ delonix stats arvore caixa registo
NAME                    CPU%           MEM    PIDS
arvore                   0.3      23.1 MiB      23
caixa                    0.0       1.7 MiB       1
registo                  0.0      59.7 MiB      22
```

O mesmo em formato Prometheus, pela API de gestão (num socket unix, noutro terminal):

```console
$ delonix serve api --addr unix:///tmp/delonix-mgmt.sock        # fica a correr
$ curl -s --unix-socket /tmp/delonix-mgmt.sock http://localhost/metrics | grep -v '^#' | head -20
delonix_build_info{version="0.2.1"} 1
delonix_cri_pod_sandboxes_created_total 0
delonix_cri_containers_created_total 0
delonix_cri_images_pulled_total 0
delonix_containers_running 8
delonix_containers_total 9
delonix_vms_running 0
delonix_vms_total 1
delonix_memory_bytes_used 409210880
delonix_memory_bytes_limit 28217012224
delonix_network_rx_bytes 51984497
delonix_network_tx_bytes 31012640
delonix_network_unmeasured_containers 5
delonix_storage_bytes_images 10004586496
delonix_storage_bytes_volumes 421888
delonix_storage_bytes_vm_images 7733903360
delonix_storage_bytes_containers 16292782080
delonix_workload_cpu_usage_seconds_total{kind="container",id="7fe9aeade5c02526",name="arvore"} 0.68062
delonix_workload_cpu_usage_seconds_total{kind="container",id="dd955a6d0fa45e57",name="caixa"} 0.025961
delonix_workload_cpu_usage_seconds_total{kind="container",id="1cf609c8c653b7e7",name="registo"} 0.511284
$ curl -s --unix-socket /tmp/delonix-mgmt.sock http://localhost/metrics | grep -c '^delonix_'
175
```
(175 séries, com CPU e memória por contentor. É o que um Prometheus leria.)

### 10.2 OpenTelemetry na app: traces e métricas até um collector

A `gdg-arvore` não exporta OpenTelemetry. **O template `fastapi` do `delonix init`
exporta traces e métricas por OTLP/HTTP** assim que o `OTEL_EXPORTER_OTLP_ENDPOINT` está
definido, e traz o `deploy/otel-collector.yaml`, um collector que imprime o que recebe.
(O template `rust` não exporta: só gera os ids W3C.)

Em casa (o build demora 2,5 min):

```console
$ mkdir ~/arvore-otel && cd ~/arvore-otel
$ delonix init -t fastapi
…
done. Project 'arvore-otel' (fastapi) in ..
$ delonix pull otel/opentelemetry-collector-contrib:0.161.0
0fd3483345a3
$ delonix build -t arvore-otel:dev -f Dockerfile.prod .
 ✓ RUN pip install --no-cache-dir --disable-pip-version-check u… 37.3s
 ✓ COPY . /app 1m06s
 ✓ RUN if [ -f uv.lock ]; then uv sync --locked --no-dev --no-e… 22.9s
 ✓ COPY --from=build /app/.venv /app/.venv 0.9s
 ✓ Packaging the image 📦 2.3s
416605e2c339
```

Em palco: uma rede, o collector e a app, que encontra o collector pelo nome:

```console
$ delonix network create otel
otel
$ delonix run -d --name collector --network otel -p 4318:4318 \
    -v $PWD/deploy/otel-collector.yaml:/etc/otelcol-contrib/config.yaml:ro \
    otel/opentelemetry-collector-contrib:0.161.0
 • unpacking the image 📦
 ✓ unpacking the image 📦 1.1s
9e5494b1619706ef
$ delonix logs collector 2>&1 | tail -1
2026-12-10T01:00:12.607Z	info	service@v0.161.0/service.go:256	Everything is ready. Begin running and processing data.	…
$ delonix run -d --name arvore-otel --network otel -p 8081:8000 \
    -e OTEL_EXPORTER_OTLP_ENDPOINT=http://collector:4318 \
    -e OTEL_METRIC_EXPORT_INTERVAL=5000 arvore-otel:dev
71010d8869422000
$ curl -s -X POST localhost:8081/api/v1/notes -H 'Content-Type: application/json' \
    -d '{"title":"GDG Luanda","body":"ola OpenTelemetry"}'
{"id":"74ff57d4e59bc0246c9361d60726c6a9","title":"GDG Luanda","body":"ola OpenTelemetry","created_at":"2026-12-10T01:00:31.246499Z"}
$ curl -s localhost:8081/api/v1/notes
{"items":[{"id":"74ff57d4e59bc0246c9361d60726c6a9","title":"GDG Luanda","body":"ola OpenTelemetry","created_at":"2026-12-10T01:00:31.246499Z"}],"total":1,"offset":0,"limit":20}
```
(O `OTEL_METRIC_EXPORT_INTERVAL=5000` envia as métricas de 5 em 5 s. O valor por
omissão é 60 s, demasiado lento para o palco.)

**O mesmo trace id no log da app e no collector:**

```console
$ delonix logs arvore-otel 2>&1 | grep '"path": "/api/v1/notes"' | tail -1
{… "msg": "request", … "trace_id": "2deb659f776b70e4cf1d2fb713bfde1a", … "method": "GET", "path": "/api/v1/notes", "status": 200, …}
$ delonix logs collector 2>&1 | grep -A6 'Trace ID *: 2deb659f776b70e4cf1d2fb713bfde1a'
    Trace ID       : 2deb659f776b70e4cf1d2fb713bfde1a
    Parent ID      :
    ID             : 5b5bc196d72bf6b3
    Name           : GET /api/v1/notes
    Kind           : Server
    Start time     : 2026-12-10 01:00:31.263871354 +0000 UTC
    End time       : 2026-12-10 01:00:31.26540249 +0000 UTC
--
    Trace ID       : 2deb659f776b70e4cf1d2fb713bfde1a
    Parent ID      : 5b5bc196d72bf6b3
    ID             : b59230fccab47550
    Name           : notes.list
    Kind           : Internal
    Start time     : 2026-12-10 01:00:31.265154183 +0000 UTC
    End time       : 2026-12-10 01:00:31.265185347 +0000 UTC
```
(O span HTTP, `GET /api/v1/notes`, tem como filho o caso de uso, `notes.list`.)

**As métricas OTLP:**

```console
$ delonix logs collector 2>&1 | grep -E '^ *-> Name: ' | sort | uniq -c
      3      -> Name: http.server.active_requests
      3      -> Name: http.server.duration
      3      -> Name: http.server.request.size
      3      -> Name: http.server.response.size
$ delonix logs collector 2>&1 | grep -E 'service.name: Str|deployment.environment' | sort | uniq -c
      5      -> deployment.environment.name: Str(development)
      5      -> service.name: Str(arvore-otel)
```

**Com o collector em baixo, a app continua a servir**, e só regista avisos:

```console
$ delonix stop collector
9e5494b1619706ef
$ curl -s -o /dev/null -w '%{http_code}\n' localhost:8081/api/v1/notes
200
$ delonix logs arvore-otel 2>&1 | grep -i warn | tail -1
{… "level": "warning", "msg": "Transient error HTTPConnectionPool(host='collector', port=4318): Max retries exceeded with url: /v1/metrics (Caused by NameResolutionError(…
$ delonix start collector
9e5494b1619706ef
```
Depois do `start`, os traces voltam a chegar ao collector (medido: ~20 s, o tempo do
recuo do exportador).

Arrumar:

```console
$ delonix rm -f arvore-otel collector
71010d8869422000
9e5494b1619706ef
$ delonix network rm otel
otel
```

---

## 11. Arrumar (depois da palestra; não corrido)

```console
$ delonix delete gateways gdg-arvore-publico     # fecha o túnel do 6b
$ delonix cluster stop --name gdg                # pára sem perder nada (só aceita --name)
$ delonix cluster destroy gdg                    # ou apaga de vez
```

---

## Anexo: o que estava errado em cada slide

| Slide | No slide | Na realidade |
|---|---|---|
| contentores | `run` imprime `✓ container/web: running (rootless…)` | imprime só o ID |
| contentores | `rm -f web` imprime `web` | imprime o ID |
| contentores | `pgrep -c dockerd \|\| echo 'zero daemons'` | dá `1` neste portátil (há Docker); usar o `pstree` |
| microVMs | `--ssh-key @~/.ssh/…` | `DX-1000 could not read the SSH key`; usar `@$HOME/.ssh/…` |
| microVMs | VM `dev` | já existe; usar `palco` |
| microVMs | IP `192.168.122.x`, colunas `DISK PROVIDER` | IP `10.200.254.x`, colunas `IMAGE BACKEND VCPUS MEMORY STATUS IP AGE UPTIME` |
| microVMs | `destroy` limpo | sai um `WARN` do nft (rc=0) |
| VMfile | o `VMfile` e o `vm.yaml` do repositório | não construíam: faltava o `dist/`, o `RUN apt-get` e os `packages` pediam rede, a conta `app` só existia no primeiro arranque e a unidade systemd vinha numa lista do cloud-init que a seed substitui |
| IaC | as apiVersions | **certas** |
| IaC | mudar o `hostPort` dá exit 2 | o plan não compara `hostPort`/`env`: exit 0; mudar a imagem dá exit 2 |
| Kinds | `devfest`, `k8sVersion: "1.34"`, 1 worker | `gdg`, `1.37.0`, 0 workers, `deploy/delonix/cluster.yaml` |
| Kinds/deploy | `Environment` + `app deploy -e devfest` | recusado: o `gdg-arvore` não tem `deploy/helm/` |
| deploy | `plan` do cluster | `the manifest declares nothing` |
| deploy | `cluster load` dá erro de registry | o erro é do kubelet quando o `apply` vem **antes** do `load` (secção 5) |
| Gateway | `service: {name, namespace, cluster}` | funciona; falta o `port: 8000` |
| Gateway | `stack apply` a qualquer altura | com o túnel aberto, o stack `deploy/delonix/` está trancado (`DX-9003`) |
| init | `delonix init` detecta o projecto | no `gdg-arvore` detecta o `VMfile` e escolhe o `vm init`; usar `init -t rust` numa pasta vazia |
| compose | `delonix compose up -d` → `healthy em localhost:8080` | funciona com o delonix `9f97d5aea`; a porta do ficheiro é a 8000 (ocupada aqui), e o `compose ps` mostra `Running`, sem `healthy` |
| túnel | `run … delonix-temp:1 -p 8080:80` | `gdg-arvore:dev -p 8080:8000 -e MODO=tudo -e PORT=8000 -e SEIVA_TRUST_FORWARDED_FOR=true` |
| túnel | URL `lfdhz-devfest.free.pinggy.net` | o URL grátis leva o IP público: `xxxxx-197-148-40-67.free.pinggy.net` |
