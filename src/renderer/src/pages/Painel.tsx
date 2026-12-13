import { useMemo } from 'react'
import { LayoutDashboard, Skull, Plus } from 'lucide-react'
import { durationMinutes, profit } from '@shared/runs'
import { Button, Card, EmptyState, Kpi } from '@renderer/components/ui'
import { useRunActions, useRuns } from '@renderer/lib/runs'
import { gp } from '@renderer/lib/format'

const Soon = ({ version }: { version: string }) => <span className="badge gold">Chega na {version}</span>

export function Painel() {
  const { runs, loading } = useRuns({})
  const { openNew } = useRunActions()

  const k = useMemo(() => {
    let lucro = 0,
      min = 0
    for (const r of runs) {
      lucro += profit(r)
      min += durationMinutes(r.start, r.end)
    }
    return { lucro, min }
  }, [runs])

  const empty = !loading && runs.length === 0

  return (
    <div className="page">
      <div className="grid g4">
        <Kpi label="Lucro total registrado" value={empty ? '—' : gp(k.lucro) + ' gp'} highlight />
        <Kpi label="Atividades" value={empty ? '—' : runs.length} />
        <Kpi label="Horas jogadas" value={k.min ? (k.min / 60).toFixed(1).replace('.', ',') : '—'} />
        <Kpi label="GP por hora (média)" value={k.min ? gp((k.lucro * 60) / k.min) : '—'} />
      </div>
      {empty && (
        <Card>
          <EmptyState
            icon={Plus}
            title="Comece registrando uma atividade"
            action={
              <Button variant="primary" icon={Plus} onClick={() => openNew()}>
                Nova atividade
              </Button>
            }
          >
            Os indicadores acima são calculados a partir dos seus registros. Atalho: Ctrl+N em qualquer tela.
          </EmptyState>
        </Card>
      )}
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
