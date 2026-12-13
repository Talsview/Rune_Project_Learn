// Telas que ainda serão construídas. Cada uma diz em que versão chega (IHC: visibilidade do status).
import { TrendingUp, Calculator, ScrollText, MessagesSquare, LayoutDashboard, Skull } from 'lucide-react'
import { Card, EmptyState, Kpi } from '@renderer/components/ui'

const Soon = ({ version }: { version: string }) => <span className="badge gold">Chega na {version}</span>

export function Painel() {
  return (
    <div className="page">
      <div className="grid g4">
        <Kpi label="Lucro total registrado" value="—" highlight />
        <Kpi label="Atividades" value="—" />
        <Kpi label="Horas jogadas" value="—" />
        <Kpi label="GP por hora (média)" value="—" />
      </div>
      <div className="grid g2">
        <Card title="Lucro acumulado">
          <EmptyState icon={LayoutDashboard} title="Gráfico de evolução" action={<Soon version="v0.5" />}>
            Mostra quanto você lucrou ao longo do tempo, a partir dos seus registros.
          </EmptyState>
        </Card>
        <Card title="Boss sazonal">
          <EmptyState icon={Skull} title="Contagem para o próximo boss" action={<Soon version="v0.5" />}>
            Você informa o horário do boss do evento e o app avisa quanto falta.
          </EmptyState>
        </Card>
      </div>
    </div>
  )
}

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

export function Registros() {
  return (
    <div className="page">
      <Card>
        <EmptyState icon={ScrollText} title="Diário de atividades" action={<Soon version="v0.2" />}>
          Registre farms, leveling, missões, drops e trocas, com horário, quantidade, XP e lucro.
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
