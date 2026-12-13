# Construtor de farms

O coração do RuneProjectLearn: cada pessoa monta o próprio farm do jeito que faria numa planilha do Excel, com contas simples ou avançadas, e pode pedir ajuda à IA quando travar.

## Ideia

Um farm é uma pequena planilha com nome. Ele tem quatro blocos:

| Bloco | O que é | Exemplo (Pontas de Bronze) |
|---|---|---|
| **Entradas** | Números que o jogador digita | `estanho = 580`, `cobre = 580`, `espiritos = 250` |
| **Itens** | Itens do Mercado Geral, com preço ao vivo | `preco_pontas` → Bronze arrowheads, `preco_esp_estanho` → Tin stone spirit |
| **Fórmulas** | Contas que usam entradas, itens e outras fórmulas | `barras = MIN(estanho; cobre)`, `pontas = barras * 75` |
| **Resultados** | Fórmulas marcadas para aparecer no topo e no Painel | `lucro`, `gp_hora`, `tempo_total` |

Todo farm tem dois resultados obrigatórios, para os farms poderem ser comparados entre si:
- `lucro`: GP ganho em uma run
- `minutos`: duração de uma run

Com esses dois, o app calcula sozinho `gp_hora = lucro * 60 / minutos`.

## Exemplos com as fórmulas da planilha original

**Pontas de Bronze**
```
barras        = MIN(estanho; cobre)
barras_bonus  = ARRED(barras * 1,1)              ' 10% de chance de barra extra
pontas        = barras_bonus * 75
receita       = pontas * preco_pontas
custo         = espiritos * (preco_esp_estanho + preco_esp_cobre)
lucro         = receita - custo
min_fundir    = barras / 26 * 45 / 60
min_pontas    = barras_bonus * 2,4 / 60
minutos       = min_mineracao + min_fundir + min_pontas
```

**Ferro**
```
barras   = minerio / 2
lucro    = barras * preco_barra
minutos  = minerio * 1,2 / 60 + barras * 1,5 / 60
compare  = SE(lucro > minerio * preco_minerio; "Vale fundir"; "Venda o minério")
```

**Valor esperado de drop raro** (Raid de Goblin, 1 em 500, item de 48M)
```
drop_esperado = (1 / 500) * 48000000 * eventos_por_run
lucro         = lucro_base + drop_esperado
```

## Linguagem das fórmulas

Parecida com o Excel em português, para quem já usa planilha não precisar aprender nada novo.

- Operadores: `+ - * / ^ %` e parênteses; comparações `> < >= <= = <>`
- Vírgula decimal (`1,5`) e `;` separando argumentos, como no Excel brasileiro
- Nomes de variáveis sem acento e sem espaço (`preco_barra`), e o app sugere enquanto você digita

| Grupo | Funções |
|---|---|
| Básicas | `SOMA`, `MÉDIA`, `MÍNIMO` / `MIN`, `MÁXIMO` / `MAX`, `ARRED`, `ARREDONDAR.PARA.CIMA`, `ARREDONDAR.PARA.BAIXO`, `ABS`, `INT` |
| Lógicas | `SE`, `E`, `OU`, `NÃO` |
| Avançadas | `RAIZ`, `POTÊNCIA`, `LOG`, `EXP`, `MOD` |
| Do jogo | `CHANCE(1; 500)` → 0,002 · `ESPERADO(chance; valor)` · `XP_NIVEL(n)` · `NIVEL_XP(xp)` · `HORAS(min)` → texto “1h 08min” |

Motor: **math.js** (licença Apache-2.0), com as funções perigosas desligadas e as funções em português registradas por cima. Antes de calcular, o app confere se não há referência circular (`a` usa `b`, que usa `a`).

## Como o usuário cria um farm

1. **Começar**: farm em branco, a partir de um modelo pronto (Lobos, Ferro, Pontas) ou descrevendo para a IA.
2. **Entradas e itens**: adiciona números e busca itens do Mercado pelo nome, com autocompletar da wiki.
3. **Fórmulas**: cada linha mostra o resultado ao lado, em tempo real, como uma célula do Excel.
4. **Erros claros**: em vez de `#NOME?`, a linha mostra “`preco_barr` não existe. Você quis dizer `preco_barra`?”.
5. **Resultados**: marca quais fórmulas aparecem no topo; `lucro` e `minutos` sempre aparecem.
6. **Salvar e registrar**: o botão “Registrar run” leva os valores para os Registros.

## Ajuda da IA (DeepSeek)

| Ação | O que a IA faz | O que o app faz |
|---|---|---|
| **Montar farm a partir de uma descrição** | Devolve entradas, itens e fórmulas em JSON | Valida tudo e mostra uma prévia; só aplica se o usuário confirmar |
| **Explicar esta fórmula** | Explica em português simples | Mostra ao lado da linha |
| **Por que deu erro?** | Lê a fórmula, o erro e as variáveis | Sugere uma correção que o usuário aceita ou recusa |
| **Melhorar meu farm** | Sugere variáveis esquecidas (tempo de banco, chance de bônus, custo de poções) | Lista as sugestões sem mudar nada sozinho |

Regra de IHC: a IA **nunca** altera um farm sem confirmação, e toda sugestão aceita pode ser desfeita.

## Modelo de dados

| Tabela | Campos |
|---|---|
| `farms` | id, nome, descrição, prós, contras, criado/atualizado em |
| `farm_vars` | farm_id, nome, tipo (`entrada` / `item` / `formula`), valor ou expressão, item da wiki (para `item`), rótulo, unidade, é_resultado, ordem |

Exemplo de linha: `{ nome: "barras", tipo: "formula", expressao: "MIN(estanho; cobre)", rotulo: "Barras de bronze", unidade: "un" }`

## Compartilhar farms

Um farm pode ser exportado e importado como arquivo `.rplfarm` (JSON), para os jogadores trocarem modelos entre si. Ao importar, o app valida as fórmulas e não executa nada além do motor de cálculo.
