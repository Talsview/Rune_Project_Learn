// Painel: resumo do período, evolução, lucro por atividade, boss sazonal e estimado × real dos farms.
import { useMemo, useState } from 'react'
import { Plus, ScrollText, Calculator } from 'lucide-react'
import {
  PERIODS,
  PERIOD_LABELS,
  byActivity,
  compareFarms,
  cumulative,
  delta,
  inRange,
  periodRange,
  totals,
  type Period
} from '@shared/dashboard'
import { KIND_LABELS, durationMinutes, profit } from '@shared/runs'
import { evaluateFarm } from '@shared/farms'
import { Button, Card, EmptyState, Segmented } from '@renderer/components/ui'
import { Bars, LineChart } from '@renderer/components/Charts'
import { BossCard } from '@renderer/components/Boss'
import { Hero } from '@renderer/components/Hero'
import { ChangeBadge } from '@renderer/components/MarketParts'
import { useRunActions, useRuns } from '@renderer/lib/runs'
import { useFarms } from '@renderer/lib/farms'
import { useMarket } from '@renderer/lib/market'
import { brDate, duration, full, gp } from '@renderer/lib/format'

let lastPeriod: Period = '30d' // lembra a escolha durante a sessão

export function Painel() {
  const [period, setPeriod] = useState<Period>(lastPeriod)
  const { runs, loading } = useRuns({})
  const { farms } = useFarms()
  const { lookup } = useMarket()
  const { openNew, openEdit } = useRunActions()

  const range = useMemo(() => periodRange(period), [period])
  const cur = useMemo(() => runs.filter((r) => inRange(r, range.from, range.to)), [runs, range])
  const prev = useMemo(
    () => (range.prevFrom ? runs.filter((r) => inRange(r, range.prevFrom, range.prevTo)) : null),
    [runs, range]
  )
  const t = totals(cur)
  const tp = prev ? totals(prev) : null
  const farmName = (id: string) => farms.find((f) => f.id === id)?.name
  const series = useMemo(
    () => cumulative(cur).map((p) => ({ x: new Date(p.date + 'T12:00').getTime(), y: p.value })),
    [cur]
  )
  const acts = useMemo(() => byActivity(cur, farmName).slice(0, 8), [cur, farms]) // eslint-disable-line react-hooks/exhaustive-deps
  const comparison = useMemo(
    () =>
      compareFarms(farms, runs, (id) => {
        const f = farms.find((x) => x.id === id)
        return f ? (evaluateFarm(f, lookup).results?.profitPerHour ?? null) : null
      }),
    [farms, runs, lookup]
  )

  if (!loading && runs.length === 0)
    return (
      <div className="page">
        <Hero />
        <div className="grid g-dash">
          <Card>
            <EmptyState
              icon={ScrollText}
              title="Comece registrando uma atividade"
              action={
                <Button variant="primary" icon={Plus} onClick={() => openNew()}>
                  Nova atividade
                </Button>
              }
            >
              O Painel mostra seu lucro, horas jogadas, GP por hora e a evolução ao longo do tempo, a partir
              dos seus registros. Atalho: Ctrl+N em qualquer tela.
            </EmptyState>
          </Card>
          <BossCard />
        </div>
      </div>
    )

  const vs =
    PERIOD_LABELS[period] === 'Tudo'
      ? ''
      : period === 'month'
        ? 'vs. mês anterior'
        : `vs. ${PERIOD_LABELS[period]} anteriores`

  return (
    <div className="page">
      <Hero />
      <div className="dash-head">
        <Segmented<Period>
          label="Período"
          value={period}
          onChange={(p) => {
            lastPeriod = p
            setPeriod(p)
          }}
          options={PERIODS.map((p) => ({ value: p, label: PERIOD_LABELS[p] }))}
        />
        <span className="muted small">
          {range.from ? `${brDate(range.from)} a ${brDate(range.to)}` : 'Todos os registros'}
          {vs && ` · comparação ${vs}`}
        </span>
      </div>

      <div className="grid g4">
        <Kpi
          label="Lucro"
          value={gp(t.profit) + ' gp'}
          d={tp ? delta(t.profit, tp.profit) : null}
          highlight
        />
        <Kpi label="Atividades" value={String(t.count)} d={tp ? delta(t.count, tp.count) : null} />
        <Kpi
          label="Tempo jogado"
          value={t.minutes ? duration(t.minutes) : '—'}
          d={tp ? delta(t.minutes, tp.minutes) : null}
        />
        <Kpi
          label="GP por hora"
          value={t.gph !== null ? gp(t.gph) : '—'}
          d={tp ? delta(t.gph, tp.gph) : null}
          hint="Média das atividades com horário de início e término."
        />
      </div>

      <div className="grid g-dash">
        <Card title="Lucro acumulado">
          <LineChart
            points={series}
            label="Lucro acumulado no período"
            empty="Registre atividades em dias diferentes para ver a evolução"
            zeroBased
          />
        </Card>
        <BossCard />
      </div>

      <div className="grid g2">
        <Card title="Lucro por atividade">
          {acts.length ? (
            <Bars
              rows={acts.map((a) => ({
                key: a.key,
                label: a.label,
                value: a.profit,
                hint: `${a.count} atividade(s)${a.minutes ? ' · ' + duration(a.minutes) : ''}`
              }))}
            />
          ) : (
            <p className="muted">Nada neste período.</p>
          )}
        </Card>
        <Card title="Seus farms: estimado × real">
          {comparison.length ? (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Farm</th>
                    <th className="n">Runs</th>
                    <th className="n">Real (GP/h)</th>
                    <th className="n">Estimado</th>
                    <th className="n">Diferença</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.map((c) => (
                    <tr key={c.farmId}>
                      <td>{c.name}</td>
                      <td className="n">{c.runs}</td>
                      <td className="n">
                        {c.realGph !== null ? (
                          gp(c.realGph)
                        ) : (
                          <span className="muted small">sem horário</span>
                        )}
                      </td>
                      <td className="n">{c.estimatedGph !== null ? gp(c.estimatedGph) : '—'}</td>
                      <td className="n">
                        <ChangeBadge pct={c.diff} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="muted small" style={{ margin: '8px 0 0' }}>
                Real: registros ligados ao farm (todo o período). Estimado: o farm com os preços atuais do
                Mercado.
              </p>
            </div>
          ) : (
            <EmptyState icon={Calculator} title="Nada para comparar ainda">
              Ao registrar uma atividade do tipo Farm, escolha o farm (ou use “Registrar run” no farm). Aqui
              aparece se você está ganhando o que o farm promete.
            </EmptyState>
          )}
        </Card>
      </div>

      <Card title="Últimas atividades">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Data</th>
                <th>Atividade</th>
                <th className="n">Duração</th>
                <th className="n">Lucro</th>
              </tr>
            </thead>
            <tbody>
              {runs.slice(0, 6).map((r) => (
                <tr key={r.id} className="click" onClick={() => openEdit(r)} title="Clique para editar">
                  <td className="num">{brDate(r.date)}</td>
                  <td>
                    {(r.farmId && farmName(r.farmId)) || r.title}{' '}
                    <span className="badge">{KIND_LABELS[r.kind]}</span>
                  </td>
                  <td className="n">{duration(durationMinutes(r.start, r.end)) || '—'}</td>
                  <td className={'n' + (profit(r) < 0 ? ' down' : '')}>{full(profit(r))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

function Kpi({
  label,
  value,
  d,
  highlight,
  hint
}: {
  label: string
  value: string
  d: number | null
  highlight?: boolean
  hint?: string
}) {
  return (
    <div className={'kpi' + (highlight ? ' hl' : '')} title={hint}>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {d !== null && (
        <div className="kpi-delta">
          <ChangeBadge pct={d} />
        </div>
      )}
    </div>
  )
}
