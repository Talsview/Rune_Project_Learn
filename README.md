# RuneProjectLearn

Painel desktop para **RuneScape 3**: farms com cálculo de lucro, preços do Mercado Geral em tempo real, registro de tudo que você faz no jogo e um assistente com IA para leveling e formas de ganhar dinheiro.

> Status: **v0.3 — Construtor de farms**. Monte farms com fórmulas no estilo Excel, com taxa do Mercado, drops raros, XP e ROI; registre atividades e veja lucro e GP/h no Painel.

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
| Painel | Lucro total, horas jogadas, GP/h médio, gráfico acumulado e contagem para o boss sazonal do evento |
| Mercado | Itens acompanhados com preço, variação, volume e histórico de 90 dias (fonte: RuneScape Wiki) |
| Farms | Cada jogador cria o próprio farm como numa planilha: entradas, itens com preço ao vivo e fórmulas simples ou avançadas no estilo Excel |
| Registros | Diário de farms, leveling, missões, drops e trocas |
| Assistente | Ajuda a montar e corrigir farms e responde sobre leveling e dinheiro (DeepSeek, com a chave de cada usuário) |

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

Preços e informações vêm das APIs públicas da [RuneScape Wiki](https://runescape.wiki/w/RuneScape:APIs). Este projeto não é afiliado à Jagex.
