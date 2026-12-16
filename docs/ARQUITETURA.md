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
| 19 | 2026-12-13 | (substituída pela 45) Assistente via **OpenRouter** (modelos `:free`), **chave de cada usuário**; opção **Nenhuma** (sem IA) | Grátis para o usuário (50 pedidos/dia por conta) e sem custo para o autor; a chave nunca vai no executável |
| 20 | 2026-12-13 | Chave guardada com **`safeStorage`** (DPAPI do Windows) num arquivo próprio; a interface só vê a versão mascarada | A chave não vai para backups, exportações ou para a interface |
| 21 | 2026-12-13 | O app escolhe **12 guias** da wiki localmente (pergunta + níveis + lucro) e envia junto com perfil, farms e resumo de registros | Contexto pequeno e certeiro; funciona com modelos gratuitos pequenos |
| 22 | 2026-12-13 | A IA devolve farms num bloco ` ```rplfarm ` (mesmo formato do `.rplfarm`, sem ids); o app valida, calcula e só salva com clique do usuário, com Desfazer | A IA nunca altera dados sozinha |
| 23 | 2026-12-13 | **Nenhuma repetição automática** de pedidos à IA | No plano grátis, falhas também contam no limite diário |
| 24 | 2026-12-13 | **Exemplos aprovados** (pedido → farm aceito) guardados só se o usuário ligar, exportáveis em JSONL | Base para treinar um modelo próprio no futuro, com consentimento |
| 25 | 2026-12-13 | Farm em **cadeia** (ação → produtos → destino: vender, XP, processar, guardar) é o modo principal; a planilha de células foi descartada | O jogador pensa em processos (osso vira XP, tora vira flecha), não em células |
| 26 | 2026-12-13 | A cadeia é guardada em `farm.chain` e **compilada** para o farm de fórmulas (1 run = 1 hora de ação + tempo de processamento) | Painel, Registros, Assistente e exportação continuam funcionando sem mudança |
| 27 | 2026-12-13 | **Receitas da wiki** (bucket `recipe`) guardadas no SQLite e lidas em memória; a descoberta percorre até 4 etapas e 120 caminhos | Mostra todas as variações de um item, offline, em milissegundos |
| 28 | 2026-12-13 | ~~Na descoberta, os preços que faltam são buscados na hora~~ (substituída pela 32) | — |
| 29 | 2026-12-13 | O app guarda sempre o nome em inglês e exibe/busca também em português (fonte: decisão 35) | Busca nos dois idiomas sem quebrar preços, guias e receitas, que usam o inglês |
| 30 | 2026-12-13 | Sessão de farm em cadeia guarda **produto por produto** (`runs.items_json`), e o estimado da sessão conta o tempo de processamento | Comparar real × estimado por item e calcular a média real de ações por hora |
| 31 | 2026-12-13 | O editor de fórmulas fica como **modo avançado** (farms antigos e quem quiser fórmulas) | Ninguém perde farms já montados |
| 32 | 2026-12-14 | Preços da **API em tempo real** (`prices.runescape.wiki/api/v2/rs`: `/mapping`, `/latest`, `/1h`), todos os itens em 3 consultas; preço guia (Weird Gloop) só como reserva e para o histórico | O preço guia atrasa em relação ao jogo; o tempo real vem das negociações enviadas pela Jagex e traz volume |
| 33 | 2026-12-14 | Modo de preço **Rápido** (padrão) ou **Paciente**; o que se vende usa o lado de venda e o que se compra, o de compra | Conta realista por padrão |
| 34 | 2026-12-14 | Recomendações por **lucro por hora**: quantas por hora = menor entre tempo da receita, limite de compra (÷4 h) e o que o mercado negocia por hora (média do dia); só entra o que tem nível e liquidez (negocia por dia pelo menos o que você faria em 1 h; sem dados de venda = não recomendado) | O item mais caro não é a melhor farm; tempo e demanda decidem |
| 35 | 2026-12-14 | (substituída pela 41) Nomes em português do **catálogo oficial do Mercado Geral** (`secure.runescape.com/m=itemdb_rs/l=3`), por id, consultado devagar (~1 por segundo) uma vez por mês | É o nome que o jogador vê no jogo em português; a wiki em português não serve como fonte |
| 36 | 2026-12-14 | Tempo de banco e deslocamento **não** é estimado: vem da média das sessões registradas | Varia demais para um valor padrão |
| 38 | 2026-12-14 | Recomendação por habilidade parte dos **guias de dinheiro da wiki** (o que a comunidade faz), recalculados com os preços do app e filtrados pelos requisitos (exigidos, alternativos “ou”, recomendados, nível de combate); as receitas complementam | Só receitas deixava de fora coleta, suporte e combate e não refletia os métodos reais |
| 39 | 2026-12-14 | Habilidades em 4 grupos (Produção, Coleta, Suporte, Combate), cada um recomendado do seu jeito; coleta mostra quanto rende processar o que foi coletado | Coletar e produzir são decisões diferentes; combate (lugares de monstros) fica para uma próxima versão |
| 40 | 2026-12-14 | “Mais fácil e quase o mesmo”: opção com ≥ 75% do lucro do melhor e 10 níveis a menos ou menos esforço; lucro alto nunca é penalizado | O item mais difícil nem sempre é o melhor caminho |
| 41 | 2026-12-14 | Nomes em português da **tabela de traduções da wiki** (`Module:Translations/items`, por id); substitui o catálogo oficial | Par inglês ↔ português do próprio jogo, em 2 consultas em vez de milhares |
| 42 | 2026-12-14 | Níveis importados dos **Recordes oficiais** (`m=hiscore/index_lite.ws?player=`), só pelo nome; tipo de conta continua manual | O RuneMetrics foi desligado em 10/11/2026; os Recordes são públicos e não pedem login; não informam se a conta é de membro |
| 43 | 2026-12-14 | Perfil do jogador vira a tela **Minha conta** | O perfil serve a todo o app (Descobrir, recomendações, IA), não só ao Assistente |
| 44 | 2026-12-14 | OpenRouter: 429 lido pelo corpo do erro (por dia, por minuto ou provedor) e pedido com `models` (escolhido + 2 grátis de outros provedores) | Modelos grátis populares ficam sobrecarregados no provedor; o fallback do próprio OpenRouter resolve em um pedido só |
| 45 | 2026-12-14 | Assistente com **modelo local pelo Ollama** (`localhost:11434`, `/api/chat` com `think: false` e `num_ctx` de 4 a 8 mil); padrão `gemma4:e2b` | Sem chave, sem limite e sem internet; roda 100% na GTX 1650 de 4 GB do autor; o mesmo caminho serve para o modelo próprio treinado depois |
| 47 | 2026-12-14 | IA **embutida** com `node-llama-cpp` (llama.cpp no processo principal, carregado só quando usado); modelo baixado do Hugging Face na primeira vez (`unsloth/gemma-4-E2B-it-GGUF`, Q4_K_M, 3,1 GB) para `modelos/` na pasta de dados | Instalador leve; quem não quer IA não baixa nada; não depende do Ollama |
| 48 | 2026-12-14 | Memória do modelo **liberada logo depois de cada resposta** (padrão) e opção **só processador** | A IA não pode disputar a placa de vídeo com o jogo |
| 49 | 2026-12-14 | Treino do modelo próprio no **Google Colab** (T4 grátis) com dados gerados pelo app da wiki em português e inglês; o app usa o `.gguf` resultante | O E2B precisa de ~8 GB para treinar; a GTX 1650 tem 4 GB |
| 46 | 2026-12-14 | Cada pergunta leva os **números do app** (preços dos itens citados e melhores métodos das habilidades citadas) | Modelo pequeno sabe pouco do jogo; com os dados ele explica em vez de inventar |
| 50 | 2026-12-16 | Cada pergunta leva **fatos da wiki** em linhas fixas (receita: nível, materiais, quantidade, XP; guia; preço), gerados por `shared/facts.ts`, o mesmo formatador do treino | O primeiro treino aprendeu o formato mas inventou números; com os fatos na pergunta o modelo só precisa copiar e explicar |
| 51 | 2026-12-16 | Dados de treino **v2**: todo exemplo tem os fatos no sistema, mais 0–2 fatos sem relação (ruído), e exemplos “incerto” sem o fato, que respondem “não tenho os dados” | Ensina a usar o dado certo e a não chutar quando ele falta |
| 52 | 2026-12-16 | Modelo treinado entregue como **adaptador LoRA em .gguf** (Hugging Face `Talsview/rpl-gemma4-e2b`) aplicado sobre o modelo base no `createContext` | O Colab grátis não tem RAM para converter o modelo inteiro; o adaptador tem poucos MB e reaproveita o base já baixado |
| 53 | 2026-12-16 | **Comparar modelos**: perguntas da prova (gerada do catálogo, nunca vistas no treino) respondidas por cada modelo baixado; nota = números e nomes esperados presentes; nos “incerto”, admitir que não sabe | Saber se um treino novo melhorou antes de trocar o padrão |
| 54 | 2026-12-16 | Instalador (NSIS) e portátil **sem os binários CUDA** do llama.cpp; placa de vídeo pelo Vulkan; `build: 'never'` | CUDA soma ~500 MB; Vulkan roda em NVIDIA, AMD e Intel; o app instalado não tem compilador |
| 55 | 2026-12-16 | Aviso de versão nova pelo **último Release do GitHub** (só aviso, sem instalar sozinho); silencioso sem internet ou com repositório privado | Atualização automática assinada fica para a v1.0 |
| 56 | 2026-12-16 | Identidade visual **Runa Arcana** (escolhida entre 3 direções), tema escuro e claro, fontes Space Grotesk + Inter embutidas (`@fontsource-variable`, só no build) | Moderno, fácil de ler e com tema de fantasia; fontes embutidas funcionam offline |
| 57 | 2026-12-16 | Ícones da navegação, marca, ícone do app e ilustrações **desenhados para o app** (SVG), com a mesma API dos ícones do lucide | Identidade própria sem usar arte da Jagex; troca transparente nos componentes |
| 58 | 2026-12-16 | Todo erro que chega à interface passa por `friendlyError` no canal IPC | Mensagem técnica (EACCES, SQLITE, TypeError…) nunca aparece para o usuário |
| 59 | 2026-12-16 | Páginas **Privacidade e dados (LGPD)** e **Quem criou e por quê**; “Apagar meus dados” apaga banco e preferências (e modelos, se pedir) e reinicia | Direitos do titular (acesso, portabilidade, correção, eliminação) atendidos dentro do app, já que os dados ficam só no PC |
| 60 | 2026-12-16 | Escopo do assistente em 3 camadas: `shared/scope.ts` antes do modelo (manipulação, trapaça, tarefas, fora do jogo; continuação curta só se a anterior era do jogo), regras no início do sistema, e `checkReply` depois (código fora dos blocos de farm ou texto longo sem nada do jogo viram recusa); recusas não entram no histórico | Um modelo pequeno não segura sozinho pedidos disfarçados; o filtro em código é previsível e testável |
| 61 | 2026-12-16 | Progresso do assistente por `ai:chatProgress` (etapas + texto parcial via `onTextChunk` no llama.cpp e streaming no Ollama, no máximo ~12 atualizações/s) | Mostrar o que está acontecendo, como um chat moderno, em vez de uma espera muda |
| 37 | 2026-12-14 | **Liquidez = negociados por dia**: o volume de cada hora (`/1h?timestamp=`) fica em `vol_hourly` e `prices.vol_d` é a soma das últimas 24 h (projetada enquanto houver menos horas) | Uma hora só oscila demais; o jogador pensa em “quanto vende por dia” |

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
| `recipes` | receitas de produção da wiki, já normalizadas (produto, materiais, XP, ticks) — **v0.7** |
| `item_names` | nome em inglês → nome em português — **v0.7** |
| `runs.items_json` | sessão de farm em cadeia: ações, produto por produto e XP — **v0.7** |
| `items` | lista oficial de itens: id, nome, limite de compra, membros — **v0.7** |
| `prices.high/low/vol_h` | compra imediata, venda imediata e negociados na última hora — **v0.7** |
| `prices.vol_d`, `vol_hourly` | negociados por dia (soma das últimas 24 h) e o volume de cada hora — **v0.7** |

O banco fica em `runeprojectlearn.db` na pasta de dados do app. As migrations ficam em `src/main/db/migrations.ts` e a versão aplicada em `PRAGMA user_version`; uma migration publicada nunca é alterada, só se cria uma nova.

A IA roda no próprio PC (Ollama); não há chave nem conta. A conversa não sai do computador.

## Serviços externos

| Serviço | Uso | Endereço |
|---|---|---|
| Preços (RuneScape Wiki) | Preço atual (25 itens por consulta) e histórico de 90 dias | `api.weirdgloop.org/exchange/history/rs/latest` e `/last90d` |
| Limites de compra | Uma vez por semana | `runescape.wiki/w/Module:GELimits/data.json?action=raw` |
| Guias de dinheiro | Uma vez por semana (ou ao pedir) | `runescape.wiki/api.php?action=bucket` com `bucket('money_making_guide')` |
| MediaWiki da RuneScape Wiki | Sugestões de nomes de itens | `runescape.wiki/api.php?action=query&list=prefixsearch` (namespace Exchange) |
| Receitas | Descobrir o que vale a pena (baixa sozinho na 1ª vez; depois toda semana) | `runescape.wiki/api.php?action=bucket` com `bucket('recipe')` |
| Preços em tempo real | Preço de compra e de venda e volume por hora de todos os itens; lista oficial de itens e limites | `prices.runescape.wiki/api/v2/rs` (`/mapping`, `/latest`, `/1h`) |
| Nomes em português | Busca e exibição em português (1ª vez e depois todo mês) | `secure.runescape.com/m=itemdb_rs/l=3/api/catalogue` (`category.json`, `items.json`) |
| Ollama (local) | Assistente | `localhost:11434`: `/api/version`, `/api/tags` (modelos instalados), `/api/chat` e `/api/pull` (baixar modelo, com progresso) |

Regras: enviar `User-Agent` identificando o app, agrupar itens numa só requisição, atualizar preços no máximo a cada 5 minutos (padrão 10; configurável), histórico no máximo a cada 6 h por item, limites e guias uma vez por semana. Sem internet, o app usa os dados guardados e mostra a data deles.

## Fórmulas herdadas da planilha original

As contas de cada farm agora são escritas pelo próprio usuário (ver [FARMS.md](FARMS.md)). O app só fixa estas:

- GP por hora = `lucro` × 60 ÷ `minutos` (os dois resultados obrigatórios de todo farm)
- Duração de um registro = término − início (passando da meia-noite soma 24 h)
- Boss sazonal: aparece a cada *N* horas no minuto *M* (UTC), a partir da hora *H*; configurável
