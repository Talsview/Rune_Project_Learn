# Arquitetura

Registro das decisões técnicas do RuneProjectLearn. Toda mudança de decisão entra aqui com data e motivo.

## Decisões

| # | Data | Decisão | Motivo |
|---|---|---|---|
| 1 | 2026-12-13 | Aplicativo desktop com **Electron**, alvo **Windows** | Executável fácil de distribuir; reaproveita tecnologia web do protótipo |
| 2 | 2026-12-13 | **TypeScript** em todo o código | Erros pegos antes de rodar; projeto também é de aprendizado |
| 3 | 2026-12-13 | Interface em **React + Vite** | Ecossistema grande, muito material de estudo, recarga rápida no desenvolvimento |
| 4 | 2026-12-13 | Banco local **SQLite** | Registros crescem sem limite; consultas e filtros simples |
| 5 | 2026-12-13 | Assistente via **DeepSeek**, chave fornecida por cada usuário | Custo baixo; a chave do autor nunca vai dentro do executável (substituída pela decisão 19) |
| 6 | 2026-12-13 | Só o processo principal acessa internet, arquivos e a chave | Segurança: a interface não tem acesso direto ao sistema |
| 7 | 2026-12-13 | Farms são **planilhas com fórmulas** criadas pelo usuário (entradas, itens, fórmulas, resultados) | O usuário precisa montar o próprio farm como fazia no Excel. Ver [FARMS.md](FARMS.md) |
| 8 | 2026-12-13 | Motor de fórmulas **math.js** com funções em português no estilo Excel | Licença Apache-2.0, cálculo seguro, funções extensíveis (HyperFormula descartado pela licença GPL) |
| 9 | 2026-12-13 | IA também ajuda a **montar e corrigir farms**, respondendo em JSON validado | Ajuda opcional; nada é aplicado sem confirmação do usuário |
| 10 | 2026-12-13 | SQLite via **`node:sqlite`**, embutido no Electron (Node 24), em vez de `better-sqlite3` | Nada para compilar no Windows; backup nativo com `sqlite.backup()` |
| 11 | 2026-12-13 | Excluir registro é **reversível** (`deleted_at`) durante a sessão; ao abrir o app, os excluídos são apagados de vez | Permite o botão Desfazer sem pedir confirmação (IHC) |
| 12 | 2026-12-13 | Farm salvo como **documento JSON** na tabela `farms` (em vez de uma tabela de variáveis) | O farm é editado e salvo como unidade; o mesmo formato serve para o arquivo `.rplfarm` |
| 13 | 2026-12-13 | Motor de fórmulas em `src/shared/formulas` com **árvore validada** (só números, textos, variáveis, operadores e funções conhecidas) | Segurança: nenhuma fórmula consegue executar código; o mesmo motor roda na interface e no processo principal |
| 14 | 2026-12-13 | Dados de mercado e guias vêm só da **RuneScape Wiki**, buscados pelo processo principal e **guardados no SQLite** | O app funciona sem internet com os últimos dados; a interface nunca acessa a rede |
| 15 | 2026-12-13 | Taxa do Mercado igual à da wiki: `preço − floor(preço ÷ 50)` para itens acima de 49 gp, sem teto | Os números do app batem com os guias da wiki (Module:Mmgtable) |
| 16 | 2026-12-13 | Conteúdo da wiki usado com **atribuição** (“Fonte: RuneScape Wiki” + link) e sem uso comercial | Licença Creative Commons da wiki (Weird Gloop indica CC BY-NC-SA 3.0) |
| 17 | 2026-12-13 | GP/h do Painel e do estimado × real usam **só atividades com início e término** | Atividades sem horário (ex.: um drop) entram no lucro, mas não distorcem a média por hora |
| 18 | 2026-12-13 | Boss sazonal configurado nas **preferências** e aviso por **notificação do Windows** (opcional) | O horário depende de cada evento; o jogador decide se quer ser avisado |
| 19 | 2026-12-13 | Assistente via **OpenRouter** (modelos `:free`), **chave de cada usuário**; opção **Nenhuma** (sem IA) | Grátis para o usuário (50 pedidos/dia por conta) e sem custo para o autor; a chave nunca vai no executável |
| 20 | 2026-12-13 | Chave guardada com **`safeStorage`** (DPAPI do Windows) num arquivo próprio; a interface só vê a versão mascarada | A chave não vai para backups, exportações ou para a interface |
| 21 | 2026-12-13 | O app escolhe **12 guias** da wiki localmente (pergunta + níveis + lucro) e envia junto com perfil, farms e resumo de registros | Contexto pequeno e certeiro; funciona com modelos gratuitos pequenos |
| 22 | 2026-12-13 | A IA devolve farms num bloco ` ```rplfarm ` (mesmo formato do `.rplfarm`, sem ids); o app valida, calcula e só salva com clique do usuário, com Desfazer | A IA nunca altera dados sozinha |
| 23 | 2026-12-13 | **Nenhuma repetição automática** de pedidos à IA | No plano grátis, falhas também contam no limite diário |
| 24 | 2026-12-13 | **Exemplos aprovados** (pedido → farm aceito) guardados só se o usuário ligar, exportáveis em JSONL | Base para treinar um modelo próprio no futuro, com consentimento |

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
│  │  ├─ db/               SQLite: index.ts, migrations.ts e repositórios runs.ts, farms.ts, market.ts, guides.ts
│  │  ├─ services/         http.ts (rede com User-Agent) e wiki.ts (preços, histórico, limites, busca, guias)
│  │  └─ market.ts         atualização automática, trava de concorrência e avisos para a interface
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
│     ├─ market.ts         tipos do Mercado e dos guias
│     ├─ mmg.ts            conversão de guia da wiki em farm
│     ├─ dashboard.ts      períodos, totais, acumulado, por atividade, estimado × real
│     └─ boss.ts           horários do boss sazonal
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
| `watchlist` | itens acompanhados no Mercado (nome da wiki + nome em português) — **v0.4** |
| `prices` | último preço de cada item, volume, data na wiki, data da busca e preço anterior — **v0.4** |
| `price_history` | histórico (90 dias da wiki + cada atualização) — **v0.4** |
| `ge_limits` | limite de compra a cada 4 h — **v0.4** |
| `wiki_guides` | cópia local dos guias de dinheiro (JSON da wiki) — **v0.4** |
| `sync_state` | última atualização e último erro de cada fonte — **v0.4** |
| `settings` (arquivo `preferencias.json`) | tema, tamanho da fonte, intervalo de atualização dos preços, boss sazonal; assistente (provedor, modelo, envio dos registros, guardar exemplos) e perfil do jogador (membro, níveis) — **v0.6** |
| `ai_examples` | exemplos aprovados do assistente (pedido, farm aceito, modelo) — **v0.6**, só com a opção ligada |

O banco fica em `runeprojectlearn.db` na pasta de dados do app. As migrations ficam em `src/main/db/migrations.ts` e a versão aplicada em `PRAGMA user_version`; uma migration publicada nunca é alterada, só se cria uma nova.

A chave da IA **não** fica no banco: é guardada criptografada com `safeStorage` do Electron no arquivo `openrouter.key` da pasta de dados.

## Serviços externos

| Serviço | Uso | Endereço |
|---|---|---|
| Preços (RuneScape Wiki) | Preço atual (25 itens por consulta) e histórico de 90 dias | `api.weirdgloop.org/exchange/history/rs/latest` e `/last90d` |
| Limites de compra | Uma vez por semana | `runescape.wiki/w/Module:GELimits/data.json?action=raw` |
| Guias de dinheiro | Uma vez por semana (ou ao pedir) | `runescape.wiki/api.php?action=bucket` com `bucket('money_making_guide')` |
| MediaWiki da RuneScape Wiki | Sugestões de nomes de itens | `runescape.wiki/api.php?action=query&list=prefixsearch` (namespace Exchange) |
| OpenRouter | Assistente | `openrouter.ai/api/v1/chat/completions` (formato OpenAI), `/key` (uso do plano grátis) e `/models` (lista de modelos gratuitos) |

Regras: enviar `User-Agent` identificando o app, agrupar itens numa só requisição, atualizar preços no máximo a cada 5 minutos (padrão 10; configurável), histórico no máximo a cada 6 h por item, limites e guias uma vez por semana. Sem internet, o app usa os dados guardados e mostra a data deles.

## Fórmulas herdadas da planilha original

As contas de cada farm agora são escritas pelo próprio usuário (ver [FARMS.md](FARMS.md)). O app só fixa estas:

- GP por hora = `lucro` × 60 ÷ `minutos` (os dois resultados obrigatórios de todo farm)
- Duração de um registro = término − início (passando da meia-noite soma 24 h)
- Boss sazonal: aparece a cada *N* horas no minuto *M* (UTC), a partir da hora *H*; configurável
