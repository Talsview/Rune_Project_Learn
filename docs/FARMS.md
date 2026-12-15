# Construtor de farms

O coração do RuneProjectLearn: cada pessoa monta o próprio método de ganhar dinheiro (farm) como faria numa planilha do Excel, com contas simples ou avançadas, e pode pedir ajuda à IA quando travar.

> **Revisão 2 (2026-12-13).** O modelo foi alinhado ao padrão de *Money making guide* (MMG) da RuneScape Wiki, o formato mais usado pela comunidade do RS3 para descrever métodos de lucro. Um farm do app é compatível com um guia da wiki e vai além dele com fórmulas livres.

## Base: o padrão da RuneScape Wiki

A wiki mantém cerca de 880 guias de dinheiro do RS3, todos no mesmo formato (predefinição `Mmgtable`):

| Campo da wiki | O que é | No app |
|---|---|---|
| Activity | Nome do método | Nome do farm |
| Category | Coleta, Combate (baixo/médio/alto/boss), Coleta de recursos, Processamento | Categoria |
| Intensity | Baixa, Moderada ou Alta (atenção exigida) | Intensidade |
| Members | Só para membros ou grátis | VIP (sim/não) |
| Skill / Quest / Item / Other | Requisitos: níveis, missões, itens iniciais, outros | Requisitos |
| Input# / Output# | Itens gastos e obtidos, **quantidade por hora**, preço do Mercado ou fixo, nota | Itens consumidos / produzidos |
| Experience# | XP por hora em cada habilidade | XP |
| kph / isperkill | Ritmo: ações (kills) por hora; itens podem ser por ação | Ritmo |
| UInput# (beta) | Campos que o leitor muda para recalcular | Entradas |
| Recurring: Activity Time / Recurrence Time | Métodos que só podem ser feitos de tempos em tempos | Farm recorrente |
| Other Benefits | Benefícios que não são dinheiro nem XP | Notas |

Os guias da wiki ficam guardados num banco consultável (`Bucket:money_making_guide`), o que permite **importar um guia direto da wiki** como ponto de partida.

## O que o app acrescenta

| Melhoria | Por quê |
|---|---|
| **Taxa do Mercado Geral (2%)** aplicada aos itens vendidos | No RS3 a venda no Mercado retém 2% desde 2023. O app usa a mesma conta da wiki: `preço − floor(preço ÷ 50)`, isento até 49 gp |
| **Fórmulas livres** em qualquer quantidade, preço ou tempo | A wiki só aceita números fixos por hora; o jogador precisa de contas como `MIN(estanho; cobre) * 75` |
| **Por run e por hora** | A wiki normaliza tudo por hora; quem joga pensa em runs (um inventário, uma viagem, uma ida ao baú) |
| **Valor esperado de drops raros** | `CHANCE(1; 500) * 48000000` entra no lucro como média, separado do lucro garantido |
| **Limite de compra (a cada 4 h)** | Métodos de processamento travam quando o insumo atinge o limite do Mercado; o app avisa |
| **Capital inicial e ROI** | Quanto dinheiro é preciso ter para começar e quanto retorna sobre o que foi gasto |
| **Estimado × real** | Compara o GP/h do farm com o GP/h dos seus Registros daquele farm |

## Estrutura de um farm

### 1. Cabeçalho
- Nome, descrição, categoria, intensidade, VIP
- Requisitos: habilidades e níveis, missões, itens, outros (texto)
- Prós, contras, notas

### 2. Ritmo
| Modo | Uso | Exemplo |
|---|---|---|
| **Por run** | Quantidades e tempo de uma run; o app converte para hora | Lobos: 363 ossos e 363 carnes em 35 min |
| **Por hora** | Igual à wiki | 1.200 minérios por hora |
| **Por ação** | Quantidade por kill/ação × ações por hora | 0,8 osso por kill × 420 kills/h |
| **Recorrente** | Tempo da atividade + intervalo para repetir | Corrida de ervas: 8 min a cada 80 min |

### 3. Entradas
Números que o jogador ajusta e as fórmulas usam: `estanho = 580`, `kills_por_hora = 420`, `bonus_barra = 10%`.

### 4. Itens
Cada linha é um item **consumido** ou **produzido**, com:
- item do Mercado (nome da wiki) ou item sem preço; com nome de variável opcional (a quantidade fica em `nome` e o preço em `preco_nome`)
- quantidade: número **ou fórmula** (vazio = 0, como no Excel)
- preço: número **ou fórmula** (na v0.4, do Mercado ao vivo)
- “vendido no Mercado?” (aplica a taxa de 2% nos produzidos)
- chance (para drops: `1/500`) e nota

### 5. XP
Habilidade e XP por run, hora ou ação (número ou fórmula).

### 6. Fórmulas extras
Contas intermediárias com nome, como numa planilha: `barras = MIN(estanho; cobre)`.

### 7. Resultados (calculados sempre)
| Resultado | Conta |
|---|---|
| Receita bruta | Σ quantidade × preço dos produzidos |
| Taxa do Mercado | 2% da receita dos itens vendidos (respeitando isenções) |
| Custo | Σ quantidade × preço dos consumidos |
| **Lucro por run** | receita − taxa − custo |
| **Lucro por hora** | lucro por run × 60 ÷ minutos por run |
| Valor esperado de drops | Σ chance × quantidade × preço dos drops (mostrado à parte) |
| ROI | lucro ÷ custo |
| XP por hora | por habilidade |
| GP por XP | lucro ÷ XP (útil para métodos de treino que dão prejuízo) |
| Capital inicial | custo de uma run + itens iniciais |
| Recorrente | lucro por execução e por dia |

## Exemplos (os farms da planilha original)

**Farm de Lobos** (por run, Combate baixo, Moderada)
```
Produz: Wolf bones × 363 · Raw wolf meat × 363 (vendidos no Mercado)
Minutos por run: 35
```

**Barras de Ferro** (por run, Coleta + Processamento)
```
Entradas: minerio = 2106
barras        = minerio / 2
Produz:       Iron bar × barras
minutos       = minerio * 1,2 / 60 + barras * 1,5 / 60
Drop raro:    item de 48M, chance CHANCE(1; 500) por run
Comparação:   SE(lucro > minerio * PRECO("Iron ore"); "Vale fundir"; "Venda o minério")
```

**Pontas de Bronze** (por run, Processamento)
```
Entradas: estanho = 580 · cobre = 580 · espiritos = 250
barras        = MIN(estanho; cobre)
barras_bonus  = ARRED(barras * 1,1)
Produz:       Bronze arrowheads × barras_bonus * 75   (preço abaixo de 50 gp: isento da taxa)
Consome:      Tin stone spirit × espiritos · Copper stone spirit × espiritos
minutos       = min_mineracao + barras / 26 * 45 / 60 + barras_bonus * 2,4 / 60
Aviso:        limite de compra dos espíritos a cada 4 h
```

## Farm em cadeia e “Descobrir o que vale a pena” (v0.7)

O jeito principal de montar um farm agora é por **processos**, sem fórmulas:

1. **O que você faz:** a ação (matar lobo, cortar tora de teixo) e quantas por hora.
2. **O que cai e para onde vai:** cada produto tem um destino — **Vender** (preço do Mercado, taxa de 2%), **Virar XP** (habilidade, XP cada e multiplicador; o app mostra o “custo do XP”: quanto deixa de vender por XP), **Processar** (vira outro item, que tem o próprio destino) ou **Guardar**.
3. **O que você gasta:** poções, comida, runas, por hora.

Ao lado aparecem **Seu plano × Vender tudo** e o **Como foi calculado**, conta por conta. O tempo de processamento (ticks da receita) entra no lucro por hora.

### Descobrir o que vale a pena

Duas entradas:

- **Por habilidade:** as habilidades ficam em grupos como no jogo (Produção, Coleta, Suporte, Combate). Para a habilidade escolhida o app mostra:
  - **o que os jogadores fazem**: os guias de dinheiro da RuneScape Wiki que o nível do jogador permite, recalculados com os preços de agora (o valor da wiki aparece ao lado, para comparar);
  - **pelas receitas**: os itens base que ele já tem nível para processar, que vendem e que dão lucro, por **lucro por hora**;
  - na coleta, **quanto a mais rende processar** o que foi coletado;
  - os **farms dele** da mesma habilidade, para comparar;
  - os avisos “Melhor agora”, “Mais fácil e quase o mesmo” e “O mais difícil não é o melhor”. Lucro alto não é problema: o que pesa é ter os requisitos e o mercado comprar.
  À parte ficam os guias e as receitas que pedem nível maior e as receitas com pouca liquidez. Combate mostra por enquanto os guias de combate da wiki; os lugares de monstros por nível ficam para uma próxima versão.
- **Por item** (busca em português ou inglês): todas as opções a partir dele, ordenadas por lucro por hora, cada uma com quem limita a velocidade e um veredito.

Como o app decide:

- **Preço:** real (negociações enviadas pela Jagex). Modo **Rápido**: compra pela compra imediata e vende pela venda imediata; **Paciente**: o contrário. Venda já sem a taxa de 2%.
- **Quantas por hora** = o menor entre o tempo da receita (ticks da wiki), o limite de compra dos materiais (÷ 4 h) e quanto o mercado compra do produto por hora. No modo “Eu coleto”, também quantos você coleta por hora (se informado).
- **Lucro por hora** = lucro por unidade × quantas por hora. É ele que ordena tudo: **o item mais caro não é o melhor** se for lento ou se ninguém compra.
- **Liquidez:** só é recomendado o que o mercado compra pelo menos na quantidade que você faria em 1 hora. Se você for mais de 30% do mercado, o app avisa para vender aos poucos.
- **Nível:** receitas acima do seu nível (Meu perfil) não entram nas recomendações.
- **Banco e deslocamento** não são estimados: registre sessões e o farm passa a usar a sua média real.

Um clique em **Criar farm com este caminho** gera o farm em cadeia (no ritmo calculado). Se os preços mudarem e outro caminho passar a render mais, a lista de farms avisa “O melhor caminho mudou”.

### Sessões

**Iniciar sessão** liga um cronômetro; ao parar, o app lista os produtos do farm com o estimado para o tempo jogado e a pessoa ajusta o que pegou. A sessão guarda produto por produto, entra nos Registros e no Painel, e o farm passa a mostrar a média real de ações por hora (com o botão **usar**).

## Linguagem das fórmulas

Parecida com o Excel em português.

- Operadores `+ - * / ^ %` e parênteses; comparações `> < >= <= = <>`
- Vírgula decimal (`1,5`) e `;` separando argumentos
- Nomes sem acento e sem espaço (`preco_barra`), com sugestões enquanto digita

| Grupo | Funções |
|---|---|
| Básicas | `SOMA`, `MÉDIA`, `MÍNIMO`/`MIN`, `MÁXIMO`/`MAX`, `ARRED`, `ARREDONDAR.PARA.CIMA`, `ARREDONDAR.PARA.BAIXO`, `ABS`, `INT` |
| Lógicas | `SE`, `E`, `OU`, `NÃO` |
| Avançadas | `RAIZ`, `POTÊNCIA`, `LOG`, `EXP`, `MOD` |
| Do jogo | `PRECO("Iron bar")` preço do Mercado · `TAXA(valor)` 2% com isenções · `CHANCE(1; 500)` · `ESPERADO(chance; valor)` · `XP_NIVEL(n)` · `NIVEL_XP(xp)` · `HORAS(min)` |

Motor: **math.js** (Apache-2.0) com funções perigosas desligadas e as funções em português registradas por cima. Antes de calcular, o app verifica referência circular.

## Como o usuário cria um farm

1. **Começar**: em branco, a partir de um modelo do app, **importando um guia da RuneScape Wiki**, ou descrevendo para a IA.
2. **Escolher o ritmo**: por run, por hora, por ação ou recorrente.
3. **Itens e entradas**: busca itens pelo nome, com preço ao vivo.
4. **Fórmulas**: cada linha mostra o resultado ao lado, em tempo real.
5. **Erros claros**: “`preco_barr` não existe. Você quis dizer `preco_barra`?”
6. **Resultados** sempre visíveis no topo: lucro por run e por hora, ROI, XP/h.
7. **Registrar run**: leva o farm e os valores para os Registros; o farm passa a mostrar o GP/h real ao lado do estimado.

## Ajuda da IA (modelo local pelo Ollama, desde a v0.8; OpenRouter na v0.6 e v0.7)

| Ação | O que a IA faz | O que o app faz |
|---|---|---|
| Montar farm a partir de uma descrição | Devolve cabeçalho, ritmo, itens e fórmulas em JSON | Valida, mostra prévia, só aplica com confirmação |
| Explicar uma fórmula | Explica em português simples | Mostra ao lado da linha |
| Por que deu erro? | Lê a fórmula, o erro e as variáveis | Sugere correção para aceitar ou recusar |
| Melhorar meu farm | Aponta o que costuma faltar: taxa, tempo de banco, poções, reparos, limite de compra | Lista sugestões sem alterar nada |

A IA nunca altera um farm sem confirmação, e toda sugestão aceita pode ser desfeita.

## Modelo de dados

| Tabela | Campos |
|---|---|
| `farms` | id, nome, `data` (definição completa do farm em JSON: cabeçalho, ritmo, entradas, itens, XP, fórmulas, origem, página da wiki), criado/atualizado/excluído em |
| `runs.farm_id` | liga um registro ao farm de onde ele veio (para comparar estimado × real) |

O farm é editado e salvo como um documento único, então fica em JSON; o mesmo formato é usado no arquivo `.rplfarm`.

## Guias da wiki como base do assistente

Os guias da RuneScape Wiki também alimentam o assistente de IA:

- **Cópia local**: o app guarda os guias numa tabela `wiki_guides` (com a data da última atualização). Atualiza quando há internet; sem internet ou com a API fora do ar, usa a última cópia e avisa a data. O instalador pode já trazer uma cópia inicial.
- **Filtro antes da IA**: o app escolhe localmente os 10 a 15 guias mais relevantes (níveis do jogador, categoria, intensidade pedida, preços atuais) e só eles vão para a IA, junto com os farms e registros do jogador. Barato, rápido e preciso.
- **Crédito**: cada guia mostra “Fonte: RuneScape Wiki” com link. O conteúdo da wiki é Creative Commons (a Weird Gloop, que mantém a wiki, indica CC BY-NC-SA 3.0): o app atribui a fonte e não tem uso comercial. Na v0.6 os guias são só consulta citada; um modelo próprio treinado no futuro (roteiro v0.6.x) será distribuído de graça e com crédito, como a licença pede.

### Como um guia vira farm

| Guia da wiki | Farm |
|---|---|
| por hora | ritmo **por hora** |
| por kill (`isperkill`, `default_kph`) | ritmo **por ação**, com ações por hora; itens “por hora” viram `qtd / acoes_por_hora` |
| recorrente (`time`, `recurrence`) | ritmo **recorrente** |
| item com preço do Mercado (`gemw`) | preço vazio (= Mercado ao vivo), vendido no Mercado |
| item com valor próprio (moedas, intransferível) | preço fixo, sem taxa |
| requisitos (HTML da wiki) | texto limpo em “Requisitos” |

## Fases

| Versão | Entrega |
|---|---|
| v0.3 ✅ | Construtor completo: cabeçalho, ritmo, entradas, itens, XP, fórmulas, resultados, taxa de 2%, modelos prontos, exportar/importar `.rplfarm`. Preços digitados ou por fórmula |
| v0.4 ✅ | Preços ao vivo do Mercado nos farms, aviso de limite de compra, cópia local dos guias da wiki e **importar guia da RuneScape Wiki** como farm |
| v0.5 ✅ | Estimado × real no Painel e nos farms |
| v0.6 | IA monta, explica, corrige e sugere melhorias, usando guias da wiki, farms e registros como contexto |

## Compartilhar farms

Farms podem ser exportados e importados como `.rplfarm` (JSON). Ao importar, o app valida as fórmulas e não executa nada além do motor de cálculo.
