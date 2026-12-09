# Palestra GDG-Luanda: os comandos, validados e por ordem

Validado a **2026-12-09**, contra o `delonix 0.2.1 (6f9eaff6e, build de 2026-12-08)`
instalado em `/usr/local/bin`, com este repositório (`gdg-arvore`) como demo.

**Cada comando vem seguido da saída real dessa corrida**, copiada do terminal. Onde
uma saída foi encurtada, há `…`. Os três comandos que parariam o cluster `gdg` ou
fechariam o túnel aberto não foram corridos. Estão marcados **(não capturado)** e
mostram a forma da saída a partir de um comando irmão que foi corrido.

A história: **o código → um contentor sem daemon → o mesmo em IaC → uma microVM →
o cluster → a Internet → escalar**.

---

## 0. Antes de subir ao palco (em casa, com boa rede)

```console
$ delonix version
delonix 0.2.1
daemonless, rootless-first container & microVM engine (kernel-native, Rust)
commit: 6f9eaff6e (+248 commits since v0.2.1) · built: 2026-12-08 · Apache-2.0
```

A imagem da VM (**2 min 31 s** medidos, nunca em palco):

```console
$ delonix vm image pull ghcr.io/ngolacloud/delonix-vm-base:ubuntu-24.04 --name ubuntu
ubuntu
$ delonix vm image ls
NAME     DISTRO         TYPE         KERNEL              K8S    DEFAULTS   CREATED            SIZE
ubuntu   ubuntu/24.04   cloud-init   6.8.0-155-generic   -      -          2026-12-09 22:06   171.1 MiB
…
```

O cluster, 5 minutos antes (o apiserver só serve ~1,5 min depois de o nó subir):

```console
$ delonix cluster start --name gdg
```
**(não capturado:** o `gdg` está a correr para a palestra**.)** Pela ajuda do comando,
espera até todos os nós estarem `Ready` e mostra os estados pelo caminho:
`starting` → `not-ready` → `ready`.

```console
$ delonix cluster health gdg
  ✓ poststarthook/bootstrap-controller ok
  …
  ✓ autoregister-completion ok
  ✓ shutdown ok
Nodes:
  gdg-control-plane (Ready)
```

Portas: a `8000` está ocupada neste portátil (contentor `delonix-labs`), por isso a demo
usa a **8080**. A `9090` também está livre, e a `18090` é a do painel.

---

## 1. O projecto nasce do `delonix init`

Numa pasta vazia, **nunca dentro do `gdg-arvore`**:

```console
$ mkdir /tmp/arvore-nova && cd /tmp/arvore-nova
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
  created: ./tests/webhook.rs
  created: ./vm.yaml
  generated Cargo.lock
done. Project 'arvore-nova' (rust) in ..
  delonix compose up                # builds and starts the stack (compose.yaml)
  docker compose up -d --build      # …or the same file with Docker/Podman
  curl localhost:8000/api/v1/health/live
  delonix app deploy arvore-nova   # …or into a Kubernetes cluster, with a public URL
$ git log --oneline
1793367 chore: scaffold
```

O `gdg-arvore` começou assim. Dentro dele, o `init` **sem `-t`** escolhe outra coisa:

```console
$ cd ~/workspaces/ngolacloud/gdg-arvore && delonix init
detected VMfile → vm init
  already exists, skipped: ./delonix-manifest.yaml  (use --force to overwrite)
nothing to do — all files already exist in …/gdg-arvore. To update them, use --force:
  delonix init --force
```

> ⚠️ **Nunca `delonix init --force` aqui.** Reescreve o `delonix-manifest.yaml` com um
> modelo de VM (Network + Volume + VirtualMachine com o disco `k8s-golden`). Aconteceu a
> 2026-12-09 às 21:57, e o ficheiro foi reposto a partir do git. Se voltar a acontecer:
> `git checkout -- delonix-manifest.yaml`.

---

## 2. Um contentor, sem daemon

```console
$ cd ~/workspaces/ngolacloud/gdg-arvore
$ delonix run -d --name arvore -p 8080:8000 -e MODO=tudo -e PORT=8000 gdg-arvore:dev
94ff103862089979
$ delonix ps
CONTAINER ID   IMAGE            COMMAND                  CREATED         STATUS         PORTS                      RESTARTS   NAMES
94ff10386208   gdg-arvore:dev   "/usr/local/bin/gdg-a…   4 seconds ago   Up 4 seconds   127.0.0.1:8080->8000/tcp   0          arvore
…
$ curl -s localhost:8080 | grep -o '<title>.*</title>'
<title>GDG-Luanda (Delonix) — a árvore de pedidos</title>
```

Uma porta nova **a quente**, sem recriar o contentor (o PID não muda):

```console
$ delonix container update arvore --publish-add 9090:8000
arvore: port 9090->8000/tcp hot-published
$ delonix port arvore
8000/tcp -> 127.0.0.1:8080
8000/tcp -> 127.0.0.1:9090
$ curl -s localhost:9090 | grep -o '<title>.*</title>'
<title>GDG-Luanda (Delonix) — a árvore de pedidos</title>
```

Não há daemon. O pai do processo é o próprio `delonix run`, e o processo corre com um
uid sem privilégios:

```console
$ pstree -s $(delonix top arvore | awk 'NR==2{print $1}')
systemd---systemd---delonix---gdg-arvore---22*[{gdg-arvore}]
$ ps -o user=,comm= -p $(delonix top arvore | awk 'NR==2{print $1}')
165531   gdg-arvore
$ delonix rm -f arvore
94ff103862089979
```

> ❌ **Tirado do slide:** `pgrep -c dockerd || echo 'zero daemons'`. Neste portátil o
> Docker está instalado e a correr, e o comando imprime **`1`**:
> ```console
> $ pgrep -c dockerd || echo 'zero daemons'
> 1
> ```
> O `pstree` prova o mesmo e não depende da máquina. E não usar `pgrep`/`pkill -x
> gdg-arvore`, porque apanham também os pods do cluster.

### 2b. O mesmo com o `compose.yaml`

> ❌ **Não mostrar em palco, e não reconstruir a imagem antes da palestra.** Com o
> `delonix` instalado (`6f9eaff6e`), o build da imagem do `gdg-arvore` falha **4 em 4
> vezes** (corridas a 2026-12-09), sempre no mesmo passo, logo a seguir ao `cargo build`.
> Falha da mesma maneira pelo `compose`, pelo `Dockerfile` e pelo `Delonixfile` do
> `delonix build`:

```console
$ delonix compose up -d                 # com a porta trocada para 8080:8000
…
 • RUN cargo build --release --locked --quiet || cargo build --…
 ✓ RUN cargo build --release --locked --quiet || cargo build --… 2m25s
 • RUN cp "target/release/gdg-arvore" /usr/local/bin/gdg-arvore
 ✗ RUN cp "target/release/gdg-arvore" /usr/local/bin/gdg-arvore 0.1s
error[DX-9901] system call `open ns` failed: ENOENT: No such file or directory
$ delonix compose ps
SERVICE   NAME   IMAGE   STATUS
```
```console
$ delonix build -t gdg-arvore:val .     # o Delonixfile; o mesmo que o `make image`
…
 ✓ RUN cargo build --release --locked --quiet || cargo build --… 4m07s
 • RUN cp "target/release/gdg-arvore" /usr/local/bin/gdg-arvore
 ✗ RUN cp "target/release/gdg-arvore" /usr/local/bin/gdg-arvore 0.9s
error[DX-9901] system call `open ns` failed: ENOENT: No such file or directory
```

O binário não mudou durante as corridas (`/usr/local/bin/delonix` é de 2026-12-08 18:16).
A causa também não é a duração do passo: um `Dockerfile` mínimo com `RUN sleep 150`
seguido de outro `RUN` constrói bem (rc=0). O defeito é do motor e fica por
investigar no repo `delonix`.

**O que serve para a palestra:** a `gdg-arvore:dev` de 2026-12-06 (`772d355cec61`,
41.5 MiB) está no disco e no nó do `gdg`. Os passos 2, 3, 5 e 6 usam-na sem
reconstruir. **Não correr `make image` nem `make k8s`** (que chama o `make image`)
até o defeito estar corrigido.

---

## 3. O mesmo, declarado: plan antes do apply

`~/palco/stack.yaml`, numa pasta própria (`mkdir ~/palco && cd ~/palco`). **O nome do
stack vem da pasta.** Na corrida de validação, a pasta chamava-se `val`, e é isso que
aparece abaixo. Não pôr o ficheiro em `deploy/delonix/`, porque cairia no stack do túnel
aberto (ver 6b).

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
Plan for stack "val"  (manifest: stack.yaml)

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
be043785a6589fec
 ✓ arvore-arvore 📦 0.0s
pod/arvore: 1 container(s) sharing netns + IPC/UTS (ip 10.205.0.2)
 ✓ Pod (1) 🧩 0.1s
2 layer(s) in 0.1s
$ curl -s localhost:8080 | grep -o '<title>.*</title>'
<title>GDG-Luanda (Delonix) — a árvore de pedidos</title>
$ delonix plan -f stack.yaml --detailed-exitcode; echo "exit=$?"
Plan for stack "val"  (manifest: stack.yaml)

  =   Network/arvore
  =   Pod/arvore

Summary: 2 unchanged
exit=0
```

Para mostrar o **exit 2** (o CI falha), acrescentar um recurso ao ficheiro, por exemplo:

```yaml
---
apiVersion: storage.delonix.io/v1beta1
kind: Volume
metadata: { name: arvore-dados }
```
```console
$ delonix plan -f stack.yaml --detailed-exitcode; echo "exit=$?"
Plan for stack "val"  (manifest: stack-vol.yaml)

  =   Network/arvore
  +   Volume/arvore-dados
  =   Pod/arvore

Summary: 1 to create · 2 unchanged
exit=2
```

Ou trocar a imagem, o que mostra também a recusa de destruir sem autorização:

```console
$ delonix plan -f stack.yaml --detailed-exitcode; echo "exit=$?"     # image: nginx:alpine
  =   Network/arvore
  -/+ Pod/arvore  — does not converge live: containers — does not converge hot: containers
        containers: arvore=gdg-arvore:dev → arvore=nginx:alpine

Summary: 1 to replace · 1 unchanged

a replace destroys and recreates the resource — `stack apply` refuses it unless you pass `--replace`
exit=2
```

> ⚠️ **Não demonstrar a deriva mudando o `hostPort` ou o `env`.** O `plan` de um Pod
> não compara esses campos. Medido com `hostPort: 8081`: `Summary: 2 unchanged`, `exit=0`.

```console
$ delonix stack destroy -f stack.yaml
Pod/arvore: removing
be043785a6589fec
pod/arvore: removed (1 container(s) + shared netns)
Network/arvore: removing
arvore
```

---

## 4. Uma microVM em Cloud Hypervisor

A imagem foi puxada no passo 0. O nome **`dev` já existe** nesta máquina (uma VM parada),
e o `vm create` faz *create or auto-recover*. Por isso, usar outro nome:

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
```
(5,8 s, medidos)

> ❌ **Corrigido no slide:** com `@~/…` o comando falha logo, porque o bash não expande o
> `~` depois do `@`:
> ```console
> $ delonix vm create palco --disk ubuntu --ssh-key @~/.ssh/id_ed25519.pub --wait
> error[DX-1000] invalid argument: could not read the SSH key from '~/.ssh/id_ed25519.pub': No such file or directory (os error 2)
> ```

```console
$ delonix vm ls
NAME    IMAGE    BACKEND            VCPUS   MEMORY   STATUS    IP               AGE             UPTIME
palco   ubuntu   cloud-hypervisor       1   1G       Running   10.200.254.222   9 seconds ago   Up 9 seconds
…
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
destroyed palco — 5 artifact(s), 17.9 MiB freed
  - palco.qcow2
  - palco/
  - palco.sock.lock
  - palco.log
  - palco.pid
```

> ⚠️ O `WARN` do nft aparece no ecrã, mas o comando termina com rc=0 e a VM é
> apagada. É um aviso cosmético do motor (a VM não tinha portas publicadas).

---

## 5. O cluster Kubernetes: `kind: KubernetesCluster`

O cluster da palestra é o `gdg`, **k8s 1.37.0, 1 control-plane e 0 workers**, e não o
`devfest` 1.34 com 1 worker do slide. O ficheiro é o
[`deploy/delonix/cluster.yaml`](../deploy/delonix/cluster.yaml) (e não `deploy/cluster.yaml`).

```console
$ delonix manifest validate -f deploy/delonix/cluster.yaml
stack validate: OK — 1 document(s), all references resolved
$ delonix cluster apply -f deploy/delonix/cluster.yaml
error[DX-1000] invalid argument: node 'gdg-control-plane' already exists — use `delonix delete clusters gdg` or another name
```

Esta é a resposta com o `gdg` já criado: a recusa vem antes de qualquer efeito, e o
cluster continua `ready`. Numa máquina sem o cluster, o mesmo comando criou-o em 175 s
(medido a 2026-12-06).

```console
$ delonix cluster ls
NAME   MODE   STATE   CONTROL-PLANES   WORKERS   API PORT   UPTIME   LAST RESTART          CRI SOCKET                               K8S VERSION
gdg    kind   ready   1                0         36443      2d2h     2026-12-07 19:15:33   unix:///run/containerd/containerd.sock   v1.37.0
```

> ⚠️ O `plan` não conhece o `kind: KubernetesCluster`. Não o mostrar:
> ```console
> $ delonix plan -f deploy/delonix/cluster.yaml
> Plan for stack "delonix"  (manifest: deploy/delonix/cluster.yaml)
>
>   the manifest declares nothing
> ```

A imagem entra no nó **sem registry**:

```console
$ delonix cluster load --name gdg gdg-arvore:dev
info Loading images into cluster "gdg"
 • Packing docker.io/library/gdg-arvore:dev 📦
 ✓ Packing docker.io/library/gdg-arvore:dev 📦 0.1s
 • docker.io/library/gdg-arvore:dev → 1 node(s) 🚚
 ✓ docker.io/library/gdg-arvore:dev → 1 node(s) 🚚 0.4s
images available to the kubelet — use `imagePullPolicy: IfNotPresent`
```

O deploy é o `deploy/k8s` (Kustomize). Com o cluster já aplicado, tudo sai `unchanged`.
Num cluster novo, as mesmas linhas dizem `created`:

```console
$ kubectl --context delonix-gdg apply -k deploy/k8s
namespace/gdg unchanged
service/arvore unchanged
service/cliente unchanged
service/painel unchanged
deployment.apps/arvore unchanged
deployment.apps/painel unchanged
statefulset.apps/cliente unchanged
$ delonix cluster --name gdg get pods -n gdg
NAME                      READY   STATUS    RESTARTS      AGE
arvore-857cdfb76b-nmm5d   1/1     Running   6 (23h ago)   3d2h
cliente-0                 1/1     Running   5 (23h ago)   3d2h
cliente-1                 1/1     Running   5 (23h ago)   3d2h
cliente-2                 1/1     Running   5 (23h ago)   3d2h
cliente-3                 1/1     Running   5 (23h ago)   3d2h
cliente-4                 1/1     Running   5 (23h ago)   3d2h
cliente-5                 1/1     Running   5 (23h ago)   3d2h
painel-676d5c5454-qt7f9   1/1     Running   5 (23h ago)   3d2h
```

O `delonix cluster --name gdg …` passa o resto ao `kubectl` do cluster, sem
`--context`. (O `make k8s` começa pelo `make image`, que hoje falha (ver 2b). Depois faz
load + apply e **reinicia os pods**, o que derruba o port-forward do painel. Não o correr
antes da palestra.)

> ❌ **Tirado do slide para esta demo:** `kind: Environment` + `delonix app deploy -e …`.
> Só serve projectos com `deploy/helm/` e `Dockerfile.prod`, e o `gdg-arvore` não tem
> nenhum dos dois:
> ```console
> $ delonix app deploy --dry-run --cluster gdg --no-tunnel
> error[DX-1000] invalid argument: app deploy: /home/walter/workspaces/ngolacloud/gdg-arvore has no deploy/helm/ — this command deploys a project `delonix init` generated from an application template (django, fastapi, go, rust, node, nestjs, nextjs, laravel); the service templates (nginx, haproxy, httpd, odoo, wordpress) ship no chart
> ```
> No `arvore-nova` do passo 1 já serviria.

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
Plan for stack "gw"  (manifest: gateway.yaml)

  +   Gateway/arvore-palco

Summary: 1 to create
$ delonix apply -f gateway.yaml
 • Gateway (1) 🌍
tunnel/arvore-palco: running (origin ready) — https://jieqk-197-148-40-67.free.pinggy.net
  note: the backend now receives `Host: jieqk-197-148-40-67.free.pinggy.net`. A framework that validates it must be told the name — Django ALLOWED_HOSTS (+ TRUSTED_PROXY for the https redirect), Next.js allowedDevOrigins, Laravel APP_URL, WordPress WP_HOME/WP_SITEURL — or it answers every route with a host error while the health probe still says alive
 ✓ Gateway (1) 🌍 4.1s
1 layer(s) in 4.1s
$ delonix get gateways
NAME                 PROVIDER     LOCAL PORT   PUBLIC URL                                                STATUS    UPTIME
arvore-palco         pinggy            44381   https://jieqk-197-148-40-67.free.pinggy.net               Running   Up 4 seconds
gdg-arvore-publico   cloudflare        18090   https://bids-citation-tablets-kingdom.trycloudflare.com   Running   Up 26 hours
$ curl -s https://jieqk-197-148-40-67.free.pinggy.net/api/v1/eu
{"aparelho":"pc","ip":"197.148.40.67","operadora":"TV Cabo"}
$ delonix plan -f gateway.yaml --detailed-exitcode; echo "exit=$?"
Plan for stack "gw"  (manifest: gateway.yaml)

  =   Gateway/arvore-palco

Summary: 1 unchanged
exit=0
$ delonix delete gateway arvore-palco
tunnel/arvore-palco: removed
```

O painel vê o IP público real e a operadora. O port-forward fecha junto com o túnel.

### 6b. O caminho do README (o túnel que está aberto agora)

```console
$ make painel
systemd-inhibit --what=sleep:idle:handle-lid-switch --who=gdg-arvore --why=palestra kubectl --context delonix-gdg -n gdg port-forward --address 127.0.0.1 svc/painel 18090:8000
Forwarding from 127.0.0.1:18090 -> 8000
```
(Corrido com `PORTA_PAINEL=18091`, porque a 18090 já está ocupada pelo painel real. Fica a
correr: noutro terminal, ou como unidade `systemd-run --user`.)

```console
$ delonix plan -f deploy/delonix/publicar.yaml --detailed-exitcode; echo "exit=$?"
Plan for stack "delonix"  (manifest: deploy/delonix/publicar.yaml)

  =   Gateway/gdg-arvore-publico

Summary: 1 unchanged
exit=0
$ delonix stack apply -f deploy/delonix/publicar.yaml
error[DX-9003] system call `state lock` failed: could not lock /home/walter/.local/share/delonix/stacks/delonix/apply.lock within the deadline — refusing the read-modify-write rather than hanging or doing it unlocked
$ delonix get gateways
NAME                 PROVIDER     LOCAL PORT   PUBLIC URL                                                STATUS    UPTIME
gdg-arvore-publico   cloudflare        18090   https://bids-citation-tablets-kingdom.trycloudflare.com   Running   Up 26 hours
$ curl -s -o /dev/null -w '%{http_code} %{time_total}s\n' https://bids-citation-tablets-kingdom.trycloudflare.com/
200 1.294555s
```

> ⚠️ **Com o túnel aberto, o `stack apply` de qualquer ficheiro de `deploy/delonix/` dá
> `DX-9003`.** Isto inclui o `publicar.yaml` outra vez e o `imagem.yaml`. O `stack apply`
> que abriu o túnel (de 2026-12-08 19:55) continua vivo como pai do `cloudflared` e
> segura o lock do stack `delonix`:
> ```console
> $ fuser -v ~/.local/share/delonix/stacks/delonix/apply.lock
>                      USER        PID ACCESS COMMAND
> …/apply.lock:        walter    1526582 F.... delonix
> $ pstree -a -p 1526582 | head -2
> delonix,1526582 stack apply -f deploy/delonix/publicar.yaml
>   `-cloudflared,1874592 tunnel --url http://localhost:18090
> ```
> Em palco: construir a imagem **antes** de abrir o túnel, ou usar o Gateway do 6a, que
> fica noutra pasta e portanto noutro stack.

Fechar no fim **(não capturado:** fecharia o túnel aberto**)**. A forma da saída é a do 6a:

```console
$ delonix delete gateways gdg-arvore-publico
tunnel/gdg-arvore-publico: removed
```

### 6c. Só um contentor, num comando (sem manifest)

```console
$ delonix run -d --name arvore -p 8080:8000 -e MODO=tudo -e PORT=8000 \
    -e SEIVA_TRUST_FORWARDED_FOR=true gdg-arvore:dev
…ID…
$ delonix net tunnel expose 8080 --name arvore-tunel
tunnel/arvore-tunel: running (origin ready) — https://syzag-197-148-40-67.free.pinggy.net
  note: the backend now receives `Host: syzag-197-148-40-67.free.pinggy.net`. A framework that validates it must be told the name — …
$ delonix get gateways
NAME                 PROVIDER     LOCAL PORT   PUBLIC URL                                                STATUS    UPTIME
arvore-tunel         pinggy             8080   https://syzag-197-148-40-67.free.pinggy.net               Running   Up 3 seconds
gdg-arvore-publico   cloudflare        18090   https://bids-citation-tablets-kingdom.trycloudflare.com   Running   Up 26 hours
$ curl -s https://syzag-197-148-40-67.free.pinggy.net/api/v1/eu
{"aparelho":"pc","ip":"197.148.40.67","operadora":"TV Cabo"}
$ delonix delete gateway arvore-tunel
tunnel/arvore-tunel: removed
$ delonix rm -f arvore
…ID…
```
(O `expose` volta ao prompt em 3 s; o túnel fica a correr.)

> ⚠️ **Sem `-e SEIVA_TRUST_FORWARDED_FOR=true`**, todos chegam pelo túnel como a mesma
> origem (medido):
> ```console
> $ curl -s https://…pinggy.net/api/v1/eu
> {"aparelho":"pc","ip":"10.0.2.2","operadora":"rede local"}
> ```
> Ligar isto só quando o único caminho até à app é o túnel.
>
> ⚠️ **O URL grátis do pinggy traz o IP público do portátil**
> (`syzag-197-148-40-67…`), e esse URL vai para o QR. O `cloudflare` não traz.
>
> `delete gateway` (singular) e `delete gateways` funcionam os dois.

---

## 7. Escalar (roteiro do README)

```console
$ kubectl --context delonix-gdg -n gdg get hpa,pods
NAME                                         REFERENCE           TARGETS       MINPODS   MAXPODS   REPLICAS   AGE
horizontalpodautoscaler.autoscaling/arvore   Deployment/arvore   cpu: 0%/70%   1         8         1          3d4h

NAME                          READY   STATUS    RESTARTS      AGE
pod/arvore-857cdfb76b-nmm5d   1/1     Running   6 (23h ago)   3d2h
pod/cliente-0                 1/1     Running   5 (23h ago)   3d2h
…
pod/painel-676d5c5454-qt7f9   1/1     Running   5 (23h ago)   3d2h
$ kubectl --context delonix-gdg -n gdg scale deploy/arvore --replicas=4
deployment.apps/arvore scaled
```
(Corrido com `--dry-run=server`, para não mexer no cluster: a saída real foi
`deployment.apps/arvore scaled (server dry run)`. Em palco sai sem o parêntese.)

```console
$ make hpa
kubectl --context delonix-gdg apply -f deploy/k8s/hpa.yaml
horizontalpodautoscaler.autoscaling/arvore unchanged
$ kubectl --context delonix-gdg -n gdg get hpa,pods -w
```
(O `-w` fica a correr e acrescenta uma linha por mudança. O HPA já está ligado, por isso
sai `unchanged`; num cluster novo sai `created`. Alvo: 70% de 250m, com o gerador a 30/s
mais a ⚡ Rajada.)

---

## 8. Arrumar

```console
$ delonix delete gateway arvore-palco
tunnel/arvore-palco: removed
$ delonix cluster stop --name gdg          # pára sem perder nada (só aceita --name)
$ delonix cluster destroy gdg              # ou apaga de vez
```
**(não capturado:** o `stop` e o `destroy` parariam o cluster da palestra**.)** Para voltar
depois do `stop`: `delonix cluster start --name gdg` (ver o passo 0).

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
| IaC | mudar o `hostPort` dá exit 2 | o plan não compara `hostPort`/`env`: exit 0 |
| Kinds | `devfest`, `k8sVersion: "1.34"`, 1 worker | `gdg`, `1.37.0`, 0 workers, `deploy/delonix/cluster.yaml` |
| Kinds/deploy | `Environment` + `app deploy -e devfest` | recusado: o `gdg-arvore` não tem `deploy/helm/` |
| deploy | `plan` do cluster | `the manifest declares nothing` |
| Gateway | `service: {name, namespace, cluster}` | funciona; falta o `port: 8000` |
| Gateway | `stack apply` a qualquer altura | com o túnel aberto, o stack `deploy/delonix/` está trancado (`DX-9003`) |
| init | `delonix init` detecta o projecto | no `gdg-arvore` detecta o `VMfile` e escolhe o `vm init`; usar `init -t rust` numa pasta vazia |
| compose | `delonix compose up -d` → `healthy em localhost:8080` | o build da imagem falha (`DX-9901 open ns`, 4/4), também pelo `delonix build`; usar a `gdg-arvore:dev` existente (2b) |
| túnel | `run … delonix-temp:1 -p 8080:80` | `gdg-arvore:dev -p 8080:8000 -e MODO=tudo -e PORT=8000 -e SEIVA_TRUST_FORWARDED_FOR=true` |
| túnel | URL `lfdhz-devfest.free.pinggy.net` | o URL grátis leva o IP público: `xxxxx-197-148-40-67.free.pinggy.net` |
