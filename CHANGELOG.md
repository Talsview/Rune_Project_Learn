# Changelog

Todas as mudanças relevantes do projeto. Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e versões em [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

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
