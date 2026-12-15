# RuneProjectLearn

Painel desktop para **RuneScape 3**: farms com cálculo de lucro, preços do Mercado Geral em tempo real, registro de tudo que você faz no jogo e um assistente com IA para leveling e formas de ganhar dinheiro.

> Status: **v0.5 — Painel**. Lucro, tempo e GP/h por período com comparação, evolução, lucro por atividade, boss sazonal com aviso e estimado × real dos seus farms. Próximo: assistente com IA.

## Como rodar (desenvolvimento)

Pré-requisito: [Node.js](https://nodejs.org) 22 LTS ou mais novo.

```bash
npm install        # instala as dependências (primeira vez)
npm run dev        # abre o app com recarga automática
```

| Comando | O que faz |
|---|---|
| `npm run dev` | Abre o app em modo de desenvolvimento |
| `npm run typecheck` | Confere os tipos do TypeScript |
| `npm test` | Roda os testes automáticos (Vitest) |
| `npm run lint` | Procura problemas no código |
| `npm run format` | Formata o código com o Prettier |
| `npm run build` | Gera a versão de produção em `out/` |
| `npm run dist` | Gera o instalador e a versão portátil do Windows em `dist/` |

## Funcionalidades planejadas

| Área | O que faz |
|---|---|
| Painel | Lucro, tempo e GP/h por período (com comparação), gráfico acumulado, lucro por atividade, boss sazonal com aviso e estimado × real dos farms |
| Mercado | Itens acompanhados com preço, variação, volume e histórico de 90 dias (fonte: RuneScape Wiki) |
| Farms | “Descobrir o que vale a pena”: pesquise um item (em português ou inglês) e veja em que ele pode virar, quanto rende parar em cada etapa e o que não compensa; um clique vira farm em cadeia (vender, virar XP ou processar), com sessões cronometradas. Fórmulas no estilo Excel continuam como opção avançada |
| Registros | Diário de farms, leveling, missões, drops e trocas |
| Assistente | Ajuda a montar e corrigir farms e responde sobre leveling e dinheiro (IA que roda dentro do app, no seu PC: opcional, baixada uma vez, grátis, sem chave e sem limite) e recomenda métodos pelos seus níveis mesmo sem IA |

## Tecnologias

Electron · TypeScript · React · Vite · SQLite. Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

## Documentação

- [Arquitetura](docs/ARQUITETURA.md): camadas, pastas, dados e decisões
- [Construtor de farms](docs/FARMS.md): como o usuário monta farms com fórmulas e ajuda da IA
- [IHC e design](docs/IHC.md): regras de usabilidade e acessibilidade da interface
- [Versionamento](docs/VERSIONAMENTO.md): branches, commits e releases
- [Roteiro](docs/ROADMAP.md): o que entra em cada versão
- [Changelog](CHANGELOG.md)

## Fontes de dados

Preços, limites de compra e guias de dinheiro vêm das APIs públicas da [RuneScape Wiki](https://runescape.wiki/w/RuneScape:APIs), cujo conteúdo é publicado sob licença Creative Commons (atribuição). Este projeto não é afiliado à Jagex nem à wiki.
