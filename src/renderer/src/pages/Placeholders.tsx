// Telas que ainda serão construídas. Cada uma diz em que versão chega (IHC: visibilidade do status).
import { MessagesSquare } from 'lucide-react'
import { Card, EmptyState } from '@renderer/components/ui'

const Soon = ({ version }: { version: string }) => <span className="badge gold">Chega na {version}</span>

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
