# IHC e design

Regras de usabilidade e acessibilidade que toda tela do RuneProjectLearn segue. Base: as 10 heurísticas de Nielsen e as diretrizes WCAG 2.2 nível AA.

## Heurísticas aplicadas

| Heurística | Como aparece no app |
|---|---|
| 1. Visibilidade do status | Barra superior mostra “Preços atualizados há 2 min”; botões mostram carregamento; “Alterações não salvas” no editor de farm |
| 2. Linguagem do usuário | Termos do jogo em português (Mercado Geral, VIP, run, drop); nomes em inglês só onde a wiki exige |
| 3. Controle e liberdade | Excluir mostra notificação com **Desfazer**; edição sempre tem **Cancelar** |
| 4. Consistência | Um único componente para cada coisa (botão, campo, tabela, diálogo); ação principal sempre dourada e à esquerda |
| 5. Prevenção de erros | Campos validados antes de salvar; nomes de itens por autocompletar; aviso ao sair com alterações não salvas |
| 6. Reconhecer em vez de lembrar | Sugestões de itens da wiki; últimos valores usados pré-preenchidos; preço do Mercado aparece como dica no campo |
| 7. Flexibilidade | Atalhos de teclado (Ctrl+1…6 para telas, Ctrl+N nova atividade, Ctrl+R atualizar preços, F1 ajuda) |
| 8. Design minimalista | Uma tarefa principal por tela; informação secundária recolhida |
| 9. Recuperação de erros | Mensagem diz o que houve e o que fazer (“Chave inválida. Confira em Configurações.”) |
| 10. Ajuda | Estados vazios explicam o próximo passo; dicas curtas nos campos; tela de atalhos no F1 |

## Visual

- **Identidade “Runa Arcana”**: noite azulada (`#0e1120`) com runas verde-água; tema claro na mesma identidade; padrão segue o Windows.
- **Um só destaque**: verde-água (`#4fd6c4` no escuro, `#0b7a6e` no claro) para ação principal, item ativo e números-chave; lilás arcano (`#a99bff` / `#5a49c6`) só como detalhe.
- **Marca, ícones e ilustrações próprios** (`components/Brand.tsx`, `components/RuneIcons.tsx`): cristal com a runa “R”; torre, balança, picareta, pergaminho, orbe, elmo, engrenagem rúnica, escudo e pena. Nada copiado do jogo.
- **Contraste** de texto ≥ 4,5:1; texto secundário também passa no AA.
- **Cor nunca sozinha**: alta/baixa de preço usa seta ▲▼ e texto, além de verde/vermelho.
- **Tipografia**: Space Grotesk nos títulos e Inter no texto (embutidas no app, funcionam sem internet), 15 px base, opção “fonte grande” (17 px); números tabulares para colunas de valores.
- **Espaçamento** em múltiplos de 4 px; cartões com cantos de 14 px.
- **Qualquer resolução**: janela abre no tamanho da tela (até 1320 × 840) e aceita até 720 × 520; abaixo de 1100 px o menu vira uma coluna de ícones; grades se reorganizam; acima de 1800 px o conteúdo alarga até 1480 px.
- **Mensagens em linguagem simples**: erros técnicos (do Windows, do banco, de programação) passam por `main/friendly.ts` e viram uma frase que diz o que aconteceu e o que fazer; o detalhe técnico vai só para o console.

## Interação e acessibilidade

- Alvos de clique com no mínimo 40 × 40 px.
- Foco de teclado sempre visível (contorno verde-água com brilho); toda ação funciona sem mouse.
- Navegação lateral com ícone **e** rótulo (em janela estreita, só ícone, com o nome no leitor de tela e na dica).
- Animações curtas e desligadas quando o Windows pede “reduzir movimento”.
- Gráficos com texto alternativo e valores acessíveis ao passar o mouse.
- Mensagens importantes anunciadas a leitores de tela (`aria-live`).

## Checklist antes de fechar uma tela

- [ ] Funciona só com teclado
- [ ] Estado vazio, carregando e erro desenhados
- [ ] Contraste conferido nos dois temas
- [ ] Ação destrutiva tem Desfazer
- [ ] Textos em português claro, sem jargão técnico
