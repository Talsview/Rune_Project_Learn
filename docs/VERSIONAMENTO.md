# Versionamento

## Branches

| Branch | Uso |
|---|---|
| `main` | Sempre estável. Só recebe merge de `develop` ao fechar uma versão |
| `develop` | Integração do trabalho em andamento |
| `feature/<nome>` | Uma funcionalidade por branch, criada a partir de `develop` (ex.: `feature/registros`) |
| `fix/<nome>` | Correção, criada a partir de `develop` (ou de `main`, se for urgente numa versão publicada) |

Fluxo: `feature/*` → Pull Request → `develop` → (versão pronta) Pull Request → `main` → tag.

## Commits (Conventional Commits)

Formato: `tipo: descrição curta no imperativo`

| Tipo | Quando usar | Exemplo |
|---|---|---|
| `feat` | Nova funcionalidade | `feat: calculadora de lucro por run` |
| `fix` | Correção de bug | `fix: duração errada quando passa da meia-noite` |
| `docs` | Só documentação | `docs: decisões de arquitetura` |
| `style` | Formatação, sem mudar comportamento | `style: aplica prettier` |
| `refactor` | Reorganiza código sem mudar comportamento | `refactor: separa serviço de preços` |
| `test` | Testes | `test: cálculo de GP por hora` |
| `chore` | Configuração, dependências, build | `chore: configura electron-builder` |

Durante a construção do sistema, os commits podem agrupar uma etapa inteira. Depois da v1.0, um commit por tarefa.

## Versões (SemVer)

`MAIOR.MENOR.CORREÇÃO`

- `0.x.y` durante a construção: a versão menor sobe a cada etapa do [roteiro](ROADMAP.md).
- `1.0.0`: primeira versão para outras pessoas.
- Depois: `feat` sobe a MENOR, `fix` sobe a CORREÇÃO, mudança incompatível sobe a MAIOR.

## Release

1. Atualizar o `CHANGELOG.md` e a versão no `package.json` na `develop`.
2. Pull Request `develop` → `main`.
3. Criar a tag `vX.Y.Z` na `main` (GitHub → Releases → Draft a new release).
4. O GitHub Actions gera o instalador `.exe` e anexa à Release (a partir da v0.7).

## E-mail dos commits

Commits usam o e-mail privado do GitHub (`…@users.noreply.github.com`). O bloqueio de push com e-mail pessoal está ativo na conta.
