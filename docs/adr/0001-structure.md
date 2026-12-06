# ADR 0001 — Um binário, quatro modos, núcleo puro

## Estado
Aceite.

## Contexto
A demonstração precisa de três papéis no cluster (quem serve, quem agrega,
quem dispara) e de correr numa máquina sem cluster. Três imagens seriam três
builds e três versões a manter em passo, na véspera de uma palestra.

## Decisão
Uma imagem, um binário; `MODO` escolhe o papel (`trabalhador`, `painel`,
`cliente`, `tudo`). A lógica pura (o trabalho, a origem, os recursos do cgroup)
fica num núcleo sem HTTP nem runtime, e `tests/arquitectura.rs` impede-o de
ganhar essas dependências. A composição de cada modo vive só em `main.rs`.

## Consequências
- `delonix build` uma vez; o mesmo `gdg-arvore:dev` em todos os manifests.
- O modo `tudo` prova o caminho inteiro sem cluster.
- Um módulo novo tem de entrar nas regras do teste de arquitectura.
