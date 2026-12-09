# Palestra GDG-Luanda: os comandos, validados e por ordem

Validado de **2026-12-09 para 2026-12-10**, a partir de um host limpo (sem o cluster
`gdg`, sem a imagem `gdg-arvore:dev`, sem a imagem da VM, sem túneis), contra o
`delonix 0.2.1 (9f97d5aea, build de 2026-12-09)` instalado em `/usr/local/bin`, com
este repositório (`gdg-arvore`) como demo.

**Cada comando vem seguido da saída real dessa corrida**, copiada do terminal. Onde
uma saída foi encurtada, há `…`. Só os comandos da secção 8 (arrumar) não foram
corridos, porque desligariam a demo.

A história: **o código → um contentor sem daemon → o mesmo em IaC → uma microVM →
o cluster → a Internet → escalar**.

| Passo | Em palco | Tempo medido |
|---|---|---|
| 0. Preparar (imagem, VM, cluster, metrics-server, deploy, túnel) | não, em casa | ~15 min |
| 1. `init` | sim | 13,5 s |
| 2. Contentor + `compose` | sim | < 1 s cada (`compose` com cache) |
| 3. Stack IaC | sim | 0,2 s |
| 4. microVM | sim | 9 s + ~10 s até ao ssh |
| 5. Cluster: load + deploy | sim | 1 s + 12 s até `Running` |
| 6. Gateway (URL público) | sim | 3 s (pinggy), 16 s (cloudflare) |
| 7. Escalar | sim | 1 s |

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

O README manda usar o `latest` e não diz o contexto. Fixar a versão e o contexto:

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

## 8. Arrumar (depois da palestra; não corrido)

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
