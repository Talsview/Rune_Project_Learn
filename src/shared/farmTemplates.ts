// Modelos prontos, baseados nos farms da planilha original.
// Preços de referência do Mercado Geral em 12/12/2026 (RuneScape Wiki); a partir da v0.4 vêm ao vivo.
import { blankFarm, newId, type Farm, type FarmItem } from './farms'

export interface FarmTemplate {
  key: string
  title: string
  summary: string
  build: () => Farm
}

const item = (p: Partial<FarmItem> & Pick<FarmItem, 'direction'>): FarmItem => ({
  id: newId(),
  wikiName: '',
  label: '',
  name: '',
  qty: '',
  price: '',
  sold: p.direction === 'out',
  chance: '',
  note: '',
  ...p
})

const base = (patch: Partial<Farm>): Farm => ({ ...blankFarm(), origin: 'template', ...patch })

export const FARM_TEMPLATES: FarmTemplate[] = [
  {
    key: 'blank',
    title: 'Em branco',
    summary: 'Comece do zero, com um item produzido e 60 minutos por run.',
    build: () => blankFarm()
  },
  {
    key: 'wolves',
    title: 'Farm de Lobos',
    summary: 'Combate simples: vende ossos e carne de lobo. Exemplo de farm por run.',
    build: () =>
      base({
        name: 'Farm de Lobos',
        category: 'combat',
        intensity: 'moderate',
        pros: 'Bom lucro e baú perto.',
        cons: 'Manual.',
        rhythm: { mode: 'run', minutes: '35', actionsPerHour: '', recurrence: '' },
        inputs: [{ id: newId(), name: 'lobos', label: 'Lobos mortos por run', value: '363' }],
        items: [
          item({
            direction: 'out',
            wikiName: 'Wolf bones',
            label: 'Ossos de lobo',
            name: 'ossos',
            qty: 'lobos',
            price: '733'
          }),
          item({
            direction: 'out',
            wikiName: 'Raw wolf meat',
            label: 'Carne de lobo crua',
            name: 'carnes',
            qty: 'lobos',
            price: '2162'
          })
        ]
      })
  },
  {
    key: 'iron',
    title: 'Barras de Ferro',
    summary: 'Minerar e fundir, com drop raro de 48M (1 em 500) e comparação com vender o minério.',
    build: () =>
      base({
        name: 'Barras de Ferro',
        category: 'processing',
        intensity: 'moderate',
        pros: '10% de chance de barra extra. Raid de Goblin pode dropar item de 48M.',
        cons: 'Minerar demora mesmo com Espírito do Ferro.',
        notes: 'Regra da planilha original: 2 minérios por barra. Ajuste se usar outra.',
        rhythm: {
          mode: 'run',
          minutes: 'minerio * 1,2 / 60 + barras * 1,5 / 60',
          actionsPerHour: '',
          recurrence: ''
        },
        inputs: [
          { id: newId(), name: 'minerio', label: 'Minérios minerados', value: '2106' },
          { id: newId(), name: 'preco_minerio', label: 'Preço do minério de ferro', value: '489' }
        ],
        items: [
          item({
            direction: 'out',
            wikiName: 'Iron bar',
            label: 'Barra de ferro',
            name: 'barras',
            qty: 'minerio / 2',
            price: '1694'
          }),
          item({
            direction: 'out',
            label: 'Item raro da Raid de Goblin',
            qty: '1',
            price: '48000000',
            chance: 'CHANCE(1; 500)',
            note: 'Valor médio entra em “Drops”.'
          })
        ],
        xp: [
          { id: newId(), skill: 'Mineração', amount: 'minerio * 18,7' },
          { id: newId(), skill: 'Metalurgia', amount: 'barras * 12,5' }
        ],
        formulas: [
          {
            id: newId(),
            name: 'vender_minerio',
            label: 'Se vendesse o minério',
            expr: 'minerio * preco_minerio - minerio * TAXA(preco_minerio)'
          },
          {
            id: newId(),
            name: 'decisao',
            label: 'Vale fundir?',
            expr: 'SE(lucro_garantido > vender_minerio; "Vale fundir"; "Venda o minério")'
          }
        ]
      })
  },
  {
    key: 'bronze',
    title: 'Pontas de Bronze',
    summary: 'Processamento com insumos (espíritos), bônus de 10% e itens isentos da taxa.',
    build: () =>
      base({
        name: 'Pontas de Bronze',
        category: 'processing',
        intensity: 'moderate',
        pros: '10% de chance de barra extra.',
        cons: 'Espíritos são VIP e às vezes somem do Mercado: mantenha reserva.',
        notes: 'Pontas custam menos de 50 gp, por isso não pagam a taxa do Mercado.',
        rhythm: {
          mode: 'run',
          minutes: 'min_mineracao + barras / 26 * 45 / 60 + barras_bonus * 2,4 / 60',
          actionsPerHour: '',
          recurrence: ''
        },
        inputs: [
          { id: newId(), name: 'estanho', label: 'Minério de estanho', value: '580' },
          { id: newId(), name: 'cobre', label: 'Minério de cobre', value: '580' },
          { id: newId(), name: 'espiritos', label: 'Espíritos de cada tipo', value: '250' },
          { id: newId(), name: 'min_mineracao', label: 'Minutos minerando', value: '24,8' }
        ],
        formulas: [
          { id: newId(), name: 'barras', label: 'Barras de bronze', expr: 'MÍNIMO(estanho; cobre)' },
          {
            id: newId(),
            name: 'barras_bonus',
            label: 'Barras com o bônus de 10%',
            expr: 'ARRED(barras * 1,1)'
          }
        ],
        items: [
          item({
            direction: 'out',
            wikiName: 'Bronze arrowheads',
            label: 'Pontas de flecha de bronze',
            name: 'pontas',
            qty: 'barras_bonus * 75',
            price: '14'
          }),
          item({
            direction: 'in',
            wikiName: 'Tin stone spirit',
            label: 'Espírito da pedra de estanho',
            qty: 'espiritos',
            price: '47'
          }),
          item({
            direction: 'in',
            wikiName: 'Copper stone spirit',
            label: 'Espírito da pedra de cobre',
            qty: 'espiritos',
            price: '29'
          })
        ]
      })
  }
]
