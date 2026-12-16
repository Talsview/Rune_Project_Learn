// Telas do app, na ordem da navegação lateral. O atalho Ctrl+N abre a tela N.
import type { LucideIcon } from 'lucide-react'
import {
  TowerIcon,
  ScaleIcon,
  PickaxeIcon,
  ScrollIcon,
  OrbIcon,
  HelmIcon,
  RuneGearIcon,
  ShieldIcon,
  QuillIcon
} from './components/RuneIcons'

export type PageId =
  | 'painel'
  | 'mercado'
  | 'farms'
  | 'registros'
  | 'assistente'
  | 'conta'
  | 'configuracoes'
  | 'privacidade'
  | 'sobre'

export interface PageDef {
  id: PageId
  label: string
  subtitle: string
  icon: LucideIcon
  shortcut: string
  /** Fica no rodapé do menu (páginas de informação). */
  footer?: boolean
}

export const PAGES: PageDef[] = [
  {
    id: 'painel',
    label: 'Painel',
    subtitle: 'Resumo do que você já fez no jogo',
    icon: TowerIcon,
    shortcut: '1'
  },
  {
    id: 'mercado',
    label: 'Mercado',
    subtitle: 'Preços do Mercado Geral em tempo real',
    icon: ScaleIcon,
    shortcut: '2'
  },
  {
    id: 'farms',
    label: 'Farms',
    subtitle: 'Descubra o que vale a pena e monte seus farms',
    icon: PickaxeIcon,
    shortcut: '3'
  },
  {
    id: 'registros',
    label: 'Registros',
    subtitle: 'Diário de tudo que você faz no jogo',
    icon: ScrollIcon,
    shortcut: '4'
  },
  {
    id: 'assistente',
    label: 'Assistente',
    subtitle: 'Ajuda com farms, leveling e dinheiro',
    icon: OrbIcon,
    shortcut: '5'
  },
  {
    id: 'conta',
    label: 'Minha conta',
    subtitle: 'Personagem, tipo de conta e níveis (importados do jogo)',
    icon: HelmIcon,
    shortcut: '6'
  },
  {
    id: 'configuracoes',
    label: 'Configurações',
    subtitle: 'Aparência, dados e sobre o app',
    icon: RuneGearIcon,
    shortcut: '7'
  },
  {
    id: 'privacidade',
    label: 'Privacidade e dados',
    subtitle: 'O que o app guarda, o que envia e os seus direitos (LGPD)',
    icon: ShieldIcon,
    shortcut: '8',
    footer: true
  },
  {
    id: 'sobre',
    label: 'Quem criou e por quê',
    subtitle: 'A história do RuneProjectLearn',
    icon: QuillIcon,
    shortcut: '9',
    footer: true
  }
]

export const pageById = (id: string): PageDef => PAGES.find((p) => p.id === id) ?? PAGES[0]
