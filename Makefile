# Thin wrappers over cargo and the Delonix build, so the common tasks are one
# word. `make help` lists them.
.DEFAULT_GOAL := help
PORT ?= 8000
IMAGE ?= gdg-arvore:dev

.PHONY: help
help: ## List the targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

.PHONY: dev
dev: ## Corre a app na máquina (modo tudo), a servir a página do disco
	PORT=$(PORT) WEB_DIR=web cargo run

.PHONY: check
check: ## Format check, lint and test — what CI runs
	cargo fmt --all --check
	cargo clippy --all-targets -- -D warnings
	cargo test --all-targets

.PHONY: fmt
fmt: ## Format the code
	cargo fmt --all

.PHONY: build
build: ## Build the release binary
	cargo build --release

.PHONY: image
image: ## Build the container image with Delonix
	delonix build -t $(IMAGE) .

.PHONY: vmdist
vmdist: ## Tira o binário e os dados da imagem para dist/ (o que o VMfile e o vm.yaml copiam)
	rm -rf dist && mkdir -p dist
	delonix rm -f gdg-arvore-vmdist >/dev/null 2>&1 || true
	delonix create --name gdg-arvore-vmdist $(IMAGE) >/dev/null
	delonix cp gdg-arvore-vmdist:/usr/local/bin/gdg-arvore dist/gdg-arvore
	delonix cp gdg-arvore-vmdist:/usr/local/share/gdg-arvore dist/dados
	delonix rm -f gdg-arvore-vmdist >/dev/null
	ls -l dist dist/dados

.PHONY: vm-image
vm-image: vmdist ## Constrói a imagem da VM a partir do VMfile (sem rede)
	delonix vm image build -f VMfile -t gdg-arvore-vm:1 .

.PHONY: vm
vm: vmdist ## Constrói e arranca a VM da árvore, publicada em http://arvore.localhost:8180/
	delonix apply -f deploy/vm/arvore-vm.yaml

.PHONY: vm-completo
vm-completo: vmdist ## Constrói a imagem do VMfile.completo (precisa de rede: INSTALL)
	delonix vm image build -f VMfile.completo --network -t gdg-arvore-vm:completo .

.PHONY: up
up: ## Sobe a app num contentor (modo tudo)
	docker compose up -d --build

.PHONY: down
down: ## Stop the stack
	docker compose down

.PHONY: scan
scan: ## Run a SonarQube scan (needs the quality profile up)
	sonar-scanner

.PHONY: smoke
smoke: ## Smoke-test a running instance
	./scripts/smoke.sh http://localhost:$(PORT)

CLUSTER ?= gdg
# Sempre com o contexto explícito: o `cluster create` muda o contexto actual, e
# outro cluster na máquina não deve receber estes manifestos por engano.
KUBECTL ?= kubectl --context delonix-$(CLUSTER)

.PHONY: asn
asn: ## Descarrega a base IP→operadora (iptoasn.com, domínio público) para dados/
	curl -fSLo dados/ip2asn-combined.tsv.gz https://iptoasn.com/data/ip2asn-combined.tsv.gz

.PHONY: cluster
cluster: ## Cria o cluster k8s local pelo kind: KubernetesCluster (versão fixada)
	delonix cluster apply -f deploy/delonix/cluster.yaml

.PHONY: k8s
k8s: image ## Carrega a imagem no cluster e aplica deploy/k8s
	delonix cluster load --name $(CLUSTER) $(IMAGE)
	$(KUBECTL) apply -k deploy/k8s
	$(KUBECTL) -n gdg rollout restart deploy/painel deploy/arvore sts/cliente
	$(KUBECTL) -n gdg rollout status deploy/arvore

.PHONY: hpa
hpa: ## Liga o HPA dos trabalhadores (precisa do metrics-server)
	$(KUBECTL) apply -f deploy/k8s/hpa.yaml

# O delonix corre o kind sem root: o IP do nó não se alcança do portátil, só a
# API. O painel chega-se por port-forward (uma réplica, por isso é o mesmo
# pod), e o túnel aponta para essa porta.
PORTA_PAINEL ?= 18090

# Enquanto o painel está aberto, o portátil não suspende (nem ao fechar a tampa):
# uma suspensão pára o etcd, o apiserver morre e o cluster leva minutos a voltar.
# Sem systemd (ou com INIBIR= na linha de comando), o port-forward corre sem isto.
INIBIR ?= $(shell command -v systemd-inhibit >/dev/null 2>&1 && echo systemd-inhibit --what=sleep:idle:handle-lid-switch --who=gdg-arvore --why=palestra)

.PHONY: painel
painel: ## Abre o painel do cluster em http://127.0.0.1:$(PORTA_PAINEL)/ e impede a suspensão (fica a correr)
	$(INIBIR) $(KUBECTL) -n gdg port-forward --address 127.0.0.1 svc/painel $(PORTA_PAINEL):8000

.PHONY: publicar
publicar: ## Publica o painel na Internet pelo kind: Gateway (precisa do `make painel` a correr)
	delonix stack apply -f deploy/delonix/publicar.yaml
	delonix get gateways

.PHONY: despublicar
despublicar: ## Fecha o túnel do `make publicar`
	delonix delete gateways gdg-arvore-publico
