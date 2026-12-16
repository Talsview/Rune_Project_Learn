# Changelog

Todas as mudanças relevantes do projeto. Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e versões em [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

## [0.10.0] - 2026-12-16

### Adicionado
- **Nova identidade visual “Runa Arcana”**: noite azulada com runas verde-água. Logo, ícone do app, ícones do menu (torre, balança, picareta, pergaminho, orbe, elmo, engrenagem rúnica) e ilustrações desenhados para o RuneProjectLearn. Tema escuro e claro; o padrão segue o Windows.
- **Boas-vindas no Painel**: o nome do personagem, o nível total e os atalhos **Nova atividade** e **Descobrir o que vale a pena**.
- **Privacidade e dados (LGPD)**: o que o app guarda, para onde se conecta e o que vai junto, e os seus direitos: ver os dados, salvar uma cópia, corrigir e **Apagar meus dados** (com a opção de apagar também os modelos de IA).
- **Quem criou e por quê**: a história do app, o que ele faz pelo jogador, créditos e o link para enviar sugestões.
- **Tela cheia**: F11 ou o botão no topo (Esc também sai).
- **Assistente mostra o que está fazendo**: etapas ao vivo (procurando os dados do jogo, carregando a IA, pensando, escrevendo, conferindo) com o tempo passando, e a resposta aparece enquanto é escrita.
- **Assistente só fala de RuneScape**: pedidos fora do jogo, tarefas disfarçadas de “para o jogo” (códigos, textos, traduções, trabalhos), bots e macros e tentativas de mudar as regras recebem uma recusa educada sem nem chegar à IA; a resposta da IA também é conferida antes de aparecer. Os dados de treino ganharam exemplos dessas recusas.

### Alterado
- **Funciona em qualquer resolução**: a janela abre do tamanho da tela (notebooks com zoom incluídos) e aceita janelas pequenas; em janela estreita o menu vira uma coluna de ícones; em telas grandes o conteúdo usa mais espaço.
- **Mensagens em linguagem simples**: erros do Windows, do banco de dados e da internet viram frases que dizem o que aconteceu e o que fazer. O assistente mostra só quanto tempo levou para responder.
- Fontes Space Grotesk (títulos) e Inter (texto), embutidas no app.
- **Novo farm** abre a escolha de como começar (Descobrir, em branco, modelos ou guia da wiki); o botão repetido **Montar do zero** saiu.

### Corrigido
- Ícone antigo na barra de tarefas do Windows: a janela usa o novo ícone em vários tamanhos e o modo de desenvolvimento tem um ID próprio.
- Nomes de guias com código da wiki (“Stringing [[shortbow]]s”) agora aparecem limpos (“Stringing shortbows”), inclusive em farms já salvos.


## [0.9.0] - 2026-12-16

### Adicionado
- **Modelo treinado do app**: em Configurações → Assistente, o modelo **Gemma 4 E2B + treino do app** baixa o mesmo modelo base e um **adaptador** pequeno treinado com os dados do RuneProjectLearn (Hugging Face `Talsview/rpl-gemma4-e2b`). Quem já baixou o base só baixa o adaptador.
- **Comparar modelos**: faz as mesmas perguntas da prova (que o modelo não viu no treino) a cada modelo baixado e mostra a nota (números e nomes certos), a honestidade (admite quando não tem o dado) e o tempo de cada um, com as respostas para conferir.
- **Instalador para Windows** (`RuneProjectLearn-0.9.0-instalador.exe`, com atalhos e escolha da pasta) e **versão portátil**. A IA usa a placa de vídeo pelo Vulkan (NVIDIA, AMD e Intel) ou só o processador; o instalador não leva os arquivos CUDA e fica bem menor.
- **Aviso de versão nova**: ao abrir, o app confere o último Release no GitHub e avisa com o botão **Baixar**; em Configurações → Sobre há **Verificar atualizações**.

### Alterado
- O assistente recebe **fatos da wiki** em cada pergunta: receitas (nível, materiais, quanto faz por ação, XP), guias de dinheiro e preços dos itens citados, e o que fazer no nível do jogador em cada habilidade citada. Ex.: “Barra de aço: nível 20 em Metalurgia; 1× Minério de ferro, 1× Carvão mineral; 17,5 XP”.
- **Dados de treino v2**: cada exemplo traz os fatos que o app mandaria, mais alguns sem relação, e exemplos em que o fato falta e a resposta certa é “não tenho os dados, não vou chutar”. Corrige o treino anterior, que inventava números (barra de aço com 2 minérios e 10 XP), repetia itens e misturava português nas respostas em inglês.
- Caderno do Colab salva só o **adaptador LoRA** em `.gguf` e envia para o Hugging Face (a conversão do modelo inteiro estourava a RAM do Colab grátis); a célula de teste mostra **ESPERADO × MODELO** com as perguntas da prova.


## [0.8.0] - 2026-12-15

### Adicionado
- **IA dentro do app** (motor llama.cpp pelo `node-llama-cpp`): o instalador continua leve e o usuário decide se quer IA. Na primeira vez, o Assistente pergunta **“Ativar o assistente com IA?”**: **Baixar e ativar (3,1 GB)**, uma vez só, com barra de progresso, pausa e continuação de onde parou; ou **Não usar IA**. Sem Ollama, sem chave, sem limite e sem internet depois de baixado.
- **Onde rodar**: placa de vídeo ou **só processador** (não disputa a placa com o jogo). **Liberar a memória logo depois de cada resposta** ligado por padrão; “Manter carregado” deixa o modelo na memória por 5 minutos.
- **Modelo do computador (.gguf)**: escolher um arquivo, por exemplo o modelo treinado.
- **Exportar dados de treino**: gera, da RuneScape Wiki em **português e inglês**, conversas de nomes oficiais (tabela de traduções), receitas (materiais, nível, XP), guias de dinheiro (requisitos, esforço, o que entra e sai), uso dos “Dados do app” (vender × processar com os preços de agora, já com a taxa) e o que fazer em cada nível de cada habilidade, mais os exemplos aprovados; separa 5% para a prova e salva junto o **caderno do Google Colab** que treina o Gemma 4 E2B (Unsloth, LoRA). O caderno salva o modelo treinado no disco, pede para reiniciar a sessão (libera a RAM) e só então converte para `.gguf` (Q4_K_M) e copia para o Google Drive, junto com o adaptador LoRA.

### Alterado
- **Assistente com modelo local**: o OpenRouter saiu. A IA roda no próprio PC, **no app** (padrão) ou pelo **Ollama** (opção para quem já usa; padrão `gemma4:e2b`). Quem usava o OpenRouter passa sozinho para o modelo do app.
- O assistente recebe os **números do app** para cada pergunta: preços de agora dos itens citados (em português ou inglês, aceitando plural) e os melhores métodos das habilidades citadas para o nível do jogador. Um modelo pequeno responde com dados reais em vez de inventar.
- Contexto enxuto para modelo pequeno: 8 guias, 20 farms, histórico menor; as instruções de montar farm só vão quando a pergunta pede; tamanho do contexto ajustado à conversa (4 a 8 mil tokens); “pensar” desligado.
- Tela do Assistente: passo a passo quando o Ollama está fechado ou o modelo não está instalado (**Baixar modelo** com barra de progresso, sem abrir o PowerShell); rodapé mostra o modelo, “no seu PC, sem limite” e quanto tempo levou cada resposta.
- Configurações → Assistente: **Modelo local (Ollama)** ou Nenhuma; status do Ollama, lista dos modelos instalados e **Baixar outro modelo**.

### Removido
- OpenRouter, chave criptografada e contador de pedidos grátis. A chave antiga não é mais usada; dá para apagá-la em openrouter.ai/settings/keys.

## [0.7.0] - 2026-12-14

### Adicionado
- **Preços reais do Mercado**: compra imediata, venda imediata e quantos foram negociados na última hora, de todos os itens, pela API de preços em tempo real da RuneScape Wiki (negociações enviadas pela Jagex). O preço guia da Jagex fica só como reserva. Modo **Rápido** (padrão: compra pela compra imediata e vende pela venda imediata) ou **Paciente**.
- **Descobrir o que vale a pena** (porta de entrada dos Farms):
  - **por habilidade**, com as habilidades em grupos como no jogo (**Produção**, **Coleta**, **Suporte** e **Combate**):
    - **O que os jogadores fazem**: os guias de dinheiro da RuneScape Wiki que o seu nível permite (lê requisitos exigidos, alternativos e só recomendados, e o nível de combate), **recalculados com os preços de agora**, com esforço, o que produz, pouca procura e limite de compra; **Criar farm** e link para a wiki;
    - **Pelas receitas**: os itens base que você já tem nível para processar, que vendem e que dão lucro, ordenados por **lucro por hora**;
    - **Coleta + processar**: nos guias de coleta, quanto a mais rende processar o que você coletou (ex.: minério → barra), com “Ver caminho”;
    - **Seus farms** da habilidade lado a lado, e os avisos **Melhor agora**, **Mais fácil e quase o mesmo** (≥ 75% do melhor com nível bem menor ou menos esforço) e **O mais difícil não é o melhor**;
    - à parte, “Guias que pedem nível maior” (os mais perto primeiro), receitas com pouca liquidez e receitas que pedem nível maior;
  - **por item** (busca em português ou inglês): todas as opções ordenadas por lucro por hora, com **quem limita a velocidade** (tempo da receita, limite de compra a cada 4 h ou o que o mercado compra por hora) e um veredito para cada uma;
  - avisos: ✅ vale a pena, “O mais caro não é o melhor”, “Vende bem” ou “Você seria boa parte do mercado”, limite de compra, não parar no meio do caminho e caminhos que só compensam pelo XP;
  - “Quanto tempo vai jogar”: o que dá para fazer, o lucro e o XP nesse tempo;
  - o caminho etapa por etapa (preço de venda, negociados por dia, nível) e **quanto rende parar em cada etapa** (lucro por unidade e por hora, liquidez, XP e tempo).
- **Farm em cadeia** (modo simples, sem fórmulas): ação e quantas por hora; cada produto com destino **Vender**, **Virar XP** (com o custo do XP), **Processar** (escolhendo a receita da wiki ou digitando) ou **Guardar**; gastos por hora; **Seu plano × Vender tudo** e **Como foi calculado**. O tempo de processamento entra no lucro por hora.
- **Criar farm com este caminho** a partir do Descobrir, e aviso **“O melhor caminho mudou”** na lista quando os preços viram.
- **Sessões**: cronômetro (Iniciar sessão / Parar e registrar), produtos já listados com o estimado, real × estimado por item, lucro, GP/h e XP da sessão; aba **Sessões** no farm com a média real (e o botão **usar**).
- **Busca de itens em português e inglês** (sem acento, sem diferenciar maiúsculas) no Descobrir, nos farms e no Mercado; nomes em português vindos da **tabela de traduções da RuneScape Wiki**, que liga cada item em inglês ao nome do jogo em português pelo id (ex.: Oak logs ↔ o nome em português do mesmo item), baixada em segundos.
- **Minha conta** (Ctrl+6; Configurações passou para Ctrl+7): nome do personagem, tipo de conta e níveis. **Importar do jogo** pelos Recordes oficiais do RS3, só pelo nome (sem senha), com atualização automática ao abrir a tela (no máximo a cada 6 horas); nível total e de combate; o nome aparece na barra lateral. O perfil saiu do Assistente.
- Mercado: ícone ao lado de cada item que abre a página dele na RuneScape Wiki.
- Configurações: **Nomes dos itens** (Português, Inglês ou Os dois) e status/atualização das **receitas** e dos **nomes em português** (baixados sozinhos na primeira vez).
- Testes da leitura das receitas, da descoberta (exemplo das flechas, liquidez, nível, limite de compra, ranking por habilidade), da cadeia, da sessão, dos preços em tempo real, do catálogo em português e da busca nos dois idiomas dos guias por habilidade (requisitos, nível de combate, lucro com os preços de agora, “mais fácil e quase o mesmo”) e da tabela de traduções dos Recordes e dos limites do OpenRouter (119 testes no total).

### Alterado
- O editor de fórmulas virou o **modo avançado** (“Editar com fórmulas”); farms antigos continuam abrindo nele.
- “Novo farm” abre o Descobrir; o modelo **Farm em branco (modo simples)** entra no lugar do modelo em branco de fórmulas.
- Banco: migration 5 (receitas, nomes em português e itens das sessões) e migration 6 (compra, venda e volume por hora; lista oficial de itens).
- Limites de compra vêm da lista oficial de itens da API de preços (uma vez por dia).
- No farm em cadeia, o que sai usa o preço de venda e os gastos usam o de compra.
- **Liquidez por dia**: quanto o item negocia nas últimas 24 horas (soma do volume de cada hora da API em tempo real; na primeira vez busca as 24 horas, depois 1 por hora). Item sem dados de venda não é recomendado (migration 8).
- Ao abrir um item a partir de uma habilidade, o Descobrir mostra **só as receitas dessa habilidade** (opção para ver as de outras habilidades).

### Corrigido
- Nomes em português: a tabela de traduções da wiki agora é baixada pela API da wiki (a mesma das receitas e dos guias, as duas páginas numa consulta), com o texto puro como reserva; enquanto não estiver guardada, o app tenta de novo a cada hora, e o Descobrir mostra o aviso com **Baixar agora**.
- Mercado: **Acompanhar um item** aceita o nome em português ou em inglês (lista de sugestões com os dois); a tabela e o detalhe mostram o nome em português com o inglês embaixo. Nos farms, digitar o nome em português troca sozinho pelo item certo da wiki.
- Assistente: o erro “Limite de pedidos gratuitos atingido” aparecia mesmo com os pedidos do dia sobrando. Agora o app separa o limite do dia, o limite por minuto e o **modelo grátis sobrecarregado no provedor**, e manda junto até 2 modelos grátis de reserva de outros provedores para o OpenRouter tentar no mesmo pedido.
- Descobrir: o requisito (“✓ Nível 50”) quebrava em duas linhas; e materiais da mesma receita viram uma linha só (ex.: Minério de ferro + Carvão mineral → Barra de aço).
- Com nível alto (ex.: Metalurgia 80) o Descobrir dizia que nada valia a pena: itens que não apareciam na última hora de negociações ficavam “sem dados” em vez de 0, e sem dados nada era recomendado. Agora a hora sem negociação conta 0 e, enquanto as 24 horas não estão guardadas, a última hora é projetada para o dia.
- Nomes em português que não chegavam (a coleta pelo catálogo oficial era lenta e falhava); agora vêm da wiki e são baixados de novo sozinhos se a tabela estiver vazia.
- “Sem internet para atualizar os preços” no Descobrir: um item não negociável derrubava a consulta de preços inteira.
- Nomes das habilidades iguais aos do jogo: **Condição física** (era “Constituição”), **Divinação** (era “Adivinhação”) e **Combate à Distância**; os registros antigos são atualizados sozinhos (migration 7).
- O Descobrir mostra as **29 habilidades**, separadas em Produção, Coleta, Suporte e Combate; só as de membros (em conta grátis) aparecem apagadas.
- Meu perfil na mesma ordem e disposição do painel de habilidades do jogo (3 colunas); habilidades só para membros marcadas em conta grátis.
- Conta grátis: o Descobrir ignora receitas só para membros.
- Ao trocar de item base, a seleção e a caixa “Em 1 hora” continuavam no item anterior; agora recomeçam no item escolhido (ou no melhor), e a caixa diz qual item está sendo feito.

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
