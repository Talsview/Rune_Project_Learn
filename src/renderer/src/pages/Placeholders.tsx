// Telas que ainda serão construídas. Cada uma diz em que versão chega (IHC: visibilidade do status).
import { TrendingUp, Calculator, MessagesSquare } from 'lucide-react'
import { Card, EmptyState } from '@renderer/components/ui'

const Soon = ({ version }: { version: string }) => <span className="badge gold">Chega na {version}</span>

export function Mercado() {
  return (
    <div className="page">
      <Card>
        <EmptyState icon={TrendingUp} title="Preços do Mercado Geral" action={<Soon version="v0.4" />}>
          Acompanhe itens com preço ao vivo, variação, volume e histórico de 90 dias, direto da RuneScape
          Wiki.
        </EmptyState>
      </Card>
    </div>
  )
}

export function Farms() {
  return (
    <div className="page">
      <Card>
        <EmptyState icon={Calculator} title="Construtor de farms" action={<Soon version="v0.3" />}>
          Monte seu farm como numa planilha: entradas, itens com preço ao vivo e fórmulas como MÍNIMO, SE e
          CHANCE. O resultado aparece em tempo real.
        </EmptyState>
      </Card>
    </div>
  )
}

export function Assistente() {
  return (
    <div className="page">
      <Card>
        <EmptyState icon={MessagesSquare} title="Assistente com IA" action={<Soon version="v0.6" />}>
          Tire dúvidas de leveling e dinheiro e peça ajuda para montar ou corrigir as fórmulas dos seus farms
          (DeepSeek, com a sua chave).
        </EmptyState>
      </Card>
    </div>
  )
}
