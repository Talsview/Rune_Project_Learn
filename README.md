# RuneProjectLearn

Painel desktop para **RuneScape 3**: farms com cálculo de lucro, preços do Mercado Geral em tempo real, registro de tudo que você faz no jogo e um assistente com IA para leveling e formas de ganhar dinheiro.

> Status: **planejamento** (v0.0.x). Ainda não há versão para instalar.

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
