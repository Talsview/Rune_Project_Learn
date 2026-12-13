# Changelog

Todas as mudanças relevantes do projeto. Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e versões em [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

## [0.6.0] - 2026-12-13

### Adicionado
- **Assistente com IA gratuita** pelo OpenRouter, com a **chave de cada usuário**: passo a passo na própria tela, teste da chave antes de guardar e uso do dia sempre visível (“38 de 50 pedidos grátis restantes hoje”).
- Chave **criptografada pelo Windows** (safeStorage), só neste computador; a interface só vê a versão mascarada. Trocar e apagar em Configurações.
- A IA recebe **seu perfil, seus farms, um resumo dos registros de 30 dias e os 12 guias da wiki mais relevantes** para a pergunta (escolhidos no próprio app).
- **IA monta, explica e corrige farms**: o farm sugerido aparece num cartão com lucro/h, XP/h e checagem das fórmulas; **Criar farm**, **Substituir** o farm anexado ou **Abrir no editor**, sempre com Desfazer.
- **Anexar um farm** à pergunta para a IA explicar ou corrigir.
- **Recomendações sem IA**: guias da wiki filtrados pelos seus níveis e pelo tipo de conta, com os requisitos marcados (✓, ✗ com o seu nível, ?) e **Criar farm** em um clique.
- **Meu perfil**: membro ou grátis e os níveis das 29 habilidades (opcionais).
- Configurações → Assistente: IA **OpenRouter** ou **Nenhuma**, modelo (só gratuitos, ou automático), enviar ou não os registros, **guardar exemplos aprovados** e exportar em `.jsonl` (base para treinar um modelo próprio).
- Mensagens claras para chave inválida, sem créditos, limite diário (volta às 21h de Brasília), modelo indisponível e sem internet; botão Cancelar durante a resposta.
- Testes do contexto, das recomendações, da leitura dos farms da IA e do cliente do OpenRouter com respostas simuladas (84 testes no total).

### Alterado
- O assistente usa o **OpenRouter** em vez da DeepSeek (decisão 19 em ARQUITETURA.md).
- Banco: migration 4 com a tabela de exemplos aprovados.

### Removido
- Tela provisória do Assistente.

## [0.5.0] - 2026-12-13

### Adicionado
- **Painel novo** com período (7 dias, 30 dias, Este mês, Tudo) lembrado durante a sessão.
- Indicadores de lucro, atividades, tempo jogado e GP por hora, **comparados ao período anterior** (seta e cor).
- Gráfico de **lucro acumulado** do período.
- **Lucro por atividade**, agrupado pelo farm ligado ou pelo nome da atividade.
- **Estimado × real**: para cada farm com registros ligados, o GP/h real comparado ao estimado com os preços atuais. Também aparece no topo do editor do farm.
- **Boss sazonal**: nome, intervalo, minuto e hora inicial em UTC, prévia no seu horário, contagem regressiva e **aviso opcional por notificação do Windows** alguns minutos antes.
- Últimas atividades no Painel: clique para editar.
- Gráficos reutilizáveis (linha e barras) sem bibliotecas externas.
- Testes de períodos, totais, acumulado, agrupamento, estimado × real e horários do boss (62 testes no total).

### Alterado
- O GP/h considera só atividades com início e término; as sem horário entram no lucro.

## [0.4.0] - 2026-12-13

### Adicionado
- **Mercado Geral** com preços da RuneScape Wiki: itens acompanhados, preço, variação (seta + cor), volume e **limite de compra a cada 4 h**.
- Itens usados nos farms são acompanhados automaticamente.
- Sugestões de nomes de itens da wiki enquanto digita (Mercado e farms).
- **Histórico de 90 dias** com gráfico, mínimo, máximo e média; link para a página do item na wiki.
- Atualização automática dos preços (Desligada, 5, 10, 30 ou 60 min; padrão 10) e botão “Atualizar agora”.
- Status no topo de todas as telas: “Preços atualizados há X min”, “Atualizando…” ou “Sem atualizar”.
- **Funciona sem internet**: preços, histórico, limites e guias ficam guardados no computador e o app mostra a data deles.
- **Farms usam o preço do Mercado ao vivo** quando o preço do item está vazio. O campo mostra “Mercado: 1.694”, e `PRECO("item")` funciona para qualquer item do Mercado.
- **Aviso de limite de compra** nos itens gastos, com o tempo até o estoque acabar.
- **Guias de dinheiro da RuneScape Wiki** (~900): baixados uma vez, atualizados semanalmente, com busca. **Criar farm a partir de um guia**, convertendo ritmo por hora, por kill ou recorrente, itens, XP e requisitos.
- Configurações: intervalo de atualização, baixar ou atualizar guias e crédito à RuneScape Wiki.
- Testes da leitura das APIs (com respostas simuladas), da conversão de guias e dos preços nos farms (51 testes no total).

### Alterado
- Modelos de farm passam a usar o preço do Mercado ao vivo em vez de preços fixos.
- Taxa do Mercado calculada exatamente como na wiki.
- Banco: migration 3 com as tabelas de Mercado, histórico, limites, guias e estado das sincronizações.

## [0.3.0] - 2026-12-13

### Adicionado
- **Construtor de farms**, alinhado aos guias de dinheiro da RuneScape Wiki:
  - ritmo por run, por hora, por ação ou recorrente;
  - entradas, itens produzidos e gastos, XP e fórmulas com nome;
  - quantidade, preço, chance, tempo e XP aceitam número ou fórmula, com o resultado ao lado em tempo real.
- **Motor de fórmulas em português**, no estilo do Excel: vírgula decimal, `;` entre argumentos, `=` e `<>`, porcentagem e 25 funções (SOMA, MÍNIMO, SE, ARRED, ARREDONDAR.PARA.CIMA, CHANCE, ESPERADO, TAXA, PRECO, XP_NIVEL…).
- Erros que dizem o que fazer: nome parecido (“Você quis dizer…?”), parêntese faltando, referência circular, divisão por zero e campos que dependem de um erro; botão “Ir para o erro”.
- Resultados sempre visíveis: lucro por período e por hora, receita, **taxa de 2% do Mercado Geral** (isenção abaixo de 50 gp), custo, **drops raros como valor médio**, ROI, XP por hora, GP por XP e lucro por dia (recorrentes).
- Modelos prontos: Farm de Lobos, Barras de Ferro e Pontas de Bronze (da planilha original), além de farm em branco.
- Exportar e importar farms como arquivo `.rplfarm`; duplicar; excluir com Desfazer; aviso de alterações não salvas; **Ctrl+S** para salvar.
- Ajuda de funções e variáveis do farm.
- Registros podem ser ligados a um farm; “Registrar run” abre o formulário já preenchido.
- Testes do motor de fórmulas e do cálculo dos farms (36 testes no total).

### Alterado
- Banco: migration 2 cria a tabela `farms` e a coluna `farm_id` nos registros.

## [0.2.0] - 2026-12-13

### Adicionado
- Banco de dados local SQLite (`node:sqlite`, embutido no Electron) com migrations versionadas.
- Tela **Registros**: criar, editar e excluir atividades (farm, leveling, missão, drop, compra/venda, outro).
- Formulário com validação antes de salvar, mensagens que dizem o que corrigir, prévia de duração, lucro e GP/h, e sugestões de títulos já usados e de habilidades do RS3.
- Excluir com **Desfazer** (sem pergunta de confirmação).
- Filtros por tipo, período e busca; resumo com total de atividades, lucro, tempo, GP/h e XP.
- Exportar registros para CSV (abre direto no Excel, com acentos).
- Backup do banco em Configurações.
- Botão **Nova atividade** no topo e atalho **Ctrl+N** em qualquer tela.
- Painel mostra lucro total, número de atividades, horas jogadas e GP/h médio.
- Testes automáticos das regras de registro (Vitest).

## [0.1.0] - 2026-12-13

### Adicionado
- Projeto Electron + Vite + React + TypeScript (electron-vite), com ESLint e Prettier.
- Janela segura: isolamento de contexto, sandbox, Content-Security-Policy e links externos só para domínios permitidos.
- Ponte `window.rpl` tipada entre a interface e o processo principal.
- Navegação lateral com as seis telas (Painel, Mercado, Farms, Registros, Assistente, Configurações).
- Design system: tokens de cor, tipografia e espaçamento; botões, cartões, indicadores, campos, controle segmentado, estados vazios, diálogos e notificações com ação.
- Temas escuro, claro e “seguir o Windows”; opção de texto grande. Preferências salvas na pasta de dados.
- Atalhos de teclado (Ctrl+1…6 e F1) e link “Pular para o conteúdo”.
- Ícone do app e configuração do instalador (NSIS) e da versão portátil para Windows.

## [0.0.1] - 2026-12-13

### Adicionado
- Documentação inicial: README, arquitetura, IHC, versionamento e roteiro.
- Especificação do construtor de farms com fórmulas e ajuda da IA (`docs/FARMS.md`).
- Configuração do editor (`.editorconfig`) e das quebras de linha (`.gitattributes`).
