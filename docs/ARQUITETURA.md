# Arquitetura

Registro das decisões técnicas do RuneProjectLearn. Toda mudança de decisão entra aqui com data e motivo.

## Decisões

| # | Data | Decisão | Motivo |
|---|---|---|---|
| 1 | 2026-12-13 | Aplicativo desktop com **Electron**, alvo **Windows** | Executável fácil de distribuir; reaproveita tecnologia web do protótipo |
| 2 | 2026-12-13 | **TypeScript** em todo o código | Erros pegos antes de rodar; projeto também é de aprendizado |
| 3 | 2026-12-13 | Interface em **React + Vite** | Ecossistema grande, muito material de estudo, recarga rápida no desenvolvimento |
| 4 | 2026-12-13 | Banco local **SQLite** | Registros crescem sem limite; consultas e filtros simples |
| 5 | 2026-12-13 | Assistente via **DeepSeek**, chave fornecida por cada usuário | Custo baixo; a chave do autor nunca vai dentro do executável |
| 6 | 2026-12-13 | Só o processo principal acessa internet, arquivos e a chave | Segurança: a interface não tem acesso direto ao sistema |
| 7 | 2026-12-13 | Farms são **planilhas com fórmulas** criadas pelo usuário (entradas, itens, fórmulas, resultados) | O usuário precisa montar o próprio farm como fazia no Excel. Ver [FARMS.md](FARMS.md) |
| 8 | 2026-12-13 | Motor de fórmulas **math.js** com funções em português no estilo Excel | Licença Apache-2.0, cálculo seguro, funções extensíveis (HyperFormula descartado pela licença GPL) |
| 9 | 2026-12-13 | IA também ajuda a **montar e corrigir farms**, respondendo em JSON validado | Ajuda opcional; nada é aplicado sem confirmação do usuário |
| 10 | 2026-12-13 | SQLite via **`node:sqlite`**, embutido no Electron (Node 24), em vez de `better-sqlite3` | Nada para compilar no Windows; backup nativo com `sqlite.backup()` |
| 11 | 2026-12-13 | Excluir registro é **reversível** (`deleted_at`) durante a sessão; ao abrir o app, os excluídos são apagados de vez | Permite o botão Desfazer sem pedir confirmação (IHC) |
| 12 | 2026-12-13 | Farm salvo como **documento JSON** na tabela `farms` (em vez de uma tabela de variáveis) | O farm é editado e salvo como unidade; o mesmo formato serve para o arquivo `.rplfarm` |
| 13 | 2026-12-13 | Motor de fórmulas em `src/shared/formulas` com **árvore validada** (só números, textos, variáveis, operadores e funções conhecidas) | Segurança: nenhuma fórmula consegue executar código; o mesmo motor roda na interface e no processo principal |

## Camadas

```
┌────────────────────────────┐
│ Renderer (React)           │  telas, componentes, estado da interface
└──────────────┬─────────────┘
               │ window.rpl.*  (API mínima e tipada)
┌──────────────┴─────────────┐
│ Preload                    │  ponte segura (contextBridge)
└──────────────┬─────────────┘
               │ IPC
┌──────────────┴─────────────┐
│ Main (Node/Electron)       │  janela, SQLite, APIs externas, chave da IA
└────────────────────────────┘
```

Configuração de segurança da janela: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, Content-Security-Policy sem acesso de rede no renderer, links externos abertos só para domínios permitidos.

## Estrutura de pastas

Ferramenta de build: **electron-vite** (um só comando compila main, preload e renderer).

```
Rune_Project_Learn/
├─ src/
│  ├─ main/                processo principal
│  │  ├─ index.ts          janela, segurança, canais IPC
│  │  ├─ settings.ts       preferências (JSON) — v0.1
│  │  ├─ db/               SQLite: index.ts (conexão), migrations.ts, runs.ts e farms.ts (repositórios)
│  │  └─ services/         preços (RuneScape Wiki), IA (provedores), backup — v0.4+
│  ├─ preload/             ponte segura (window.rpl) e tipos
│  ├─ renderer/
│  │  ├─ index.html        CSP da interface
│  │  └─ src/
│  │     ├─ App.tsx        layout, navegação, atalhos
│  │     ├─ routes.ts      telas e atalhos
│  │     ├─ pages/         uma tela por arquivo
│  │     ├─ components/    design system (ui.tsx, Toast.tsx)
│  │     ├─ styles/        tokens.css e base.css
│  │     └─ lib/           estado compartilhado e utilidades
│  └─ shared/              tipos e regras usados por main, preload e renderer
│     ├─ runs.ts           registros
│     ├─ farms.ts          modelo de farm, cálculo, validação, .rplfarm
│     ├─ farmTemplates.ts  modelos prontos
│     └─ formulas/         motor de fórmulas (parser.ts, engine.ts, functions.ts)
├─ resources/              ícone usado pela janela
├─ build/                  ícone do instalador (.ico)
├─ electron.vite.config.ts
├─ electron-builder.yml    instalador NSIS e versão portátil
├─ docs/
└─ .github/workflows/      build e release — v0.7
```

## Dados

| Tabela | Conteúdo |
|---|---|
| `farms` | nome e definição completa em JSON (ver [FARMS.md](FARMS.md#modelo-de-dados)) — **v0.3** |
| `runs` | data, início, término, tipo (farm, leveling, missão, drop, troca, outro), título, farm (v0.3), quantidade, valor, custo, habilidade, XP, anotação, criado/atualizado/excluído em — **v0.2** |
| `watchlist` | itens acompanhados no Mercado |
| `prices` | último preço de cada item, com preço anterior |
| `price_history` | histórico próprio dos preços consultados |
| `settings` | tema, tamanho da fonte, intervalo de atualização, modelo da IA, boss sazonal |
| `profile` | nome no jogo, níveis, metas |

O banco fica em `runeprojectlearn.db` na pasta de dados do app. As migrations ficam em `src/main/db/migrations.ts` e a versão aplicada em `PRAGMA user_version`; uma migration publicada nunca é alterada, só se cria uma nova.

A chave da IA **não** fica no banco: é guardada criptografada com `safeStorage` do Electron.

## Serviços externos

| Serviço | Uso | Endereço |
|---|---|---|
| Preços (RuneScape Wiki) | Preço atual e histórico | `api.weirdgloop.org/exchange/history/rs/latest` e `/last90d` |
| MediaWiki da RuneScape Wiki | Autocompletar nomes de itens | `runescape.wiki/api.php` (namespace Exchange) |
| DeepSeek | Assistente | `api.deepseek.com/chat/completions` (formato OpenAI); modelo configurável |

Regras: enviar `User-Agent` identificando o app, agrupar itens numa só requisição, atualizar preços no máximo a cada 5 minutos.

## Fórmulas herdadas da planilha original

As contas de cada farm agora são escritas pelo próprio usuário (ver [FARMS.md](FARMS.md)). O app só fixa estas:

- GP por hora = `lucro` × 60 ÷ `minutos` (os dois resultados obrigatórios de todo farm)
- Duração de um registro = término − início (passando da meia-noite soma 24 h)
- Boss sazonal: aparece a cada *N* horas no minuto *M* (UTC), a partir da hora *H*; configurável
