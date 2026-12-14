// Telas do app, na ordem da navegação lateral. O atalho Ctrl+N abre a tela N.
import type { LucideIcon } from 'lucide-react'
import {
  LayoutDashboard,
  TrendingUp,
  Calculator,
  ScrollText,
  MessagesSquare,
  Settings,
  UserRound
} from 'lucide-react'

export type PageId = 'painel' | 'mercado' | 'farms' | 'registros' | 'assistente' | 'conta' | 'configuracoes'

export interface PageDef {
  id: PageId
  label: string
  subtitle: string
  icon: LucideIcon
  shortcut: string
}

export const PAGES: PageDef[] = [
  {
    id: 'painel',
    label: 'Painel',
    subtitle: 'Resumo do que você já fez no jogo',
    icon: LayoutDashboard,
    shortcut: '1'
  },
  {
    id: 'mercado',
    label: 'Mercado',
    subtitle: 'Preços do Mercado Geral em tempo real',
    icon: TrendingUp,
    shortcut: '2'
  },
  {
    id: 'farms',
    label: 'Farms',
    subtitle: 'Descubra o que vale a pena e monte seus farms',
    icon: Calculator,
    shortcut: '3'
  },
  {
    id: 'registros',
    label: 'Registros',
    subtitle: 'Diário de tudo que você faz no jogo',
    icon: ScrollText,
    shortcut: '4'
  },
  {
    id: 'assistente',
    label: 'Assistente',
    subtitle: 'Ajuda com farms, leveling e dinheiro',
    icon: MessagesSquare,
    shortcut: '5'
  },
  {
    id: 'conta',
    label: 'Minha conta',
    subtitle: 'Personagem, tipo de conta e níveis (importados do jogo)',
    icon: UserRound,
    shortcut: '6'
  },
  {
    id: 'configuracoes',
    label: 'Configurações',
    subtitle: 'Aparência, dados e sobre o app',
    icon: Settings,
    shortcut: '7'
  }
]

export const pageById = (id: string): PageDef => PAGES.find((p) => p.id === id) ?? PAGES[0]
