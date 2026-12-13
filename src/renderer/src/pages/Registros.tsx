import { useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, ScrollText, FileSpreadsheet, SearchX } from 'lucide-react'
import { KIND_LABELS, RUN_KINDS, durationMinutes, profit, type RunFilter, type RunKind } from '@shared/runs'
import { Button, Card, EmptyState, Field } from '@renderer/components/ui'
import { useToast } from '@renderer/components/Toast'
import { useRunActions, useRuns } from '@renderer/lib/runs'
import { brDate, duration, full, gp, monthStart, today } from '@renderer/lib/format'

type Period = 'all' | '7d' | '30d' | 'month'
const PERIODS: Record<Period, string> = {
  all: 'Todo o período',
  '7d': 'Últimos 7 dias',
  '30d': 'Últimos 30 dias',
  month: 'Este mês'
}

function periodFilter(p: Period): Pick<RunFilter, 'from'> {
  if (p === '7d') return { from: today(-6) }
  if (p === '30d') return { from: today(-29) }
  if (p === 'month') return { from: monthStart() }
  return {}
}

export function Registros() {
  const toast = useToast()
  const { openNew, openEdit, remove } = useRunActions()
  const [kind, setKind] = useState<RunKind | ''>('')
  const [period, setPeriod] = useState<Period>('all')
  const [q, setQ] = useState('')

  const filter = useMemo<RunFilter>(
    () => ({ ...(kind ? { kind } : {}), ...periodFilter(period), ...(q.trim() ? { q: q.trim() } : {}) }),
    [kind, period, q]
  )
  const { runs, loading, error } = useRuns(filter)
  const filtered = Boolean(kind || period !== 'all' || q.trim())

  const totals = useMemo(() => {
    let lucro = 0,
      min = 0,
      xp = 0
    for (const r of runs) {
      lucro += profit(r)
      min += durationMinutes(r.start, r.end)
      xp += r.xp ?? 0
    }
    return { lucro, min, xp }
  }, [runs])

  const exportCsv = async () => {
    try {
      const path = await window.rpl.runs.exportCsv()
      if (path) toast('Planilha exportada em: ' + path, { type: 'ok', timeout: 7000 })
    } catch (e) {
      toast('Não foi possível exportar: ' + (e as Error).message, { type: 'err' })
    }
  }

  const clear = () => {
    setKind('')
    setPeriod('all')
    setQ('')
  }

  return (
    <div className="page">
      <Card>
        <div className="toolbar">
          <Field label="Tipo">
            <select value={kind} onChange={(e) => setKind(e.target.value as RunKind | '')}>
              <option value="">Todos os tipos</option>
              {RUN_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Período">
            <select value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
              {(Object.keys(PERIODS) as Period[]).map((p) => (
                <option key={p} value={p}>
                  {PERIODS[p]}
                </option>
              ))}
            </select>
          </Field>
          <div className="field grow">
            <Field label="Buscar">
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Atividade, habilidade ou anotação"
              />
            </Field>
          </div>
          <Button
            icon={FileSpreadsheet}
            onClick={exportCsv}
            title="Exportar todos os registros para abrir no Excel"
          >
            Exportar CSV
          </Button>
        </div>
      </Card>

      {error && (
        <div className="error-box" role="alert">
          Não consegui carregar os registros: {error}
        </div>
      )}

      {runs.length > 0 && (
        <div className="summary" aria-live="polite">
          <span>
            <b>{runs.length}</b> {runs.length === 1 ? 'atividade' : 'atividades'}
          </span>
          <span>
            Lucro <b className={totals.lucro < 0 ? 'down' : ''}>{full(totals.lucro)} gp</b>
          </span>
          {totals.min > 0 && (
            <span>
              Tempo <b>{duration(totals.min)}</b> · <b>{gp((totals.lucro * 60) / totals.min)}</b> GP/h
            </span>
          )}
          {totals.xp > 0 && (
            <span>
              XP <b>{full(totals.xp)}</b>
            </span>
          )}
        </div>
      )}

      <Card>
        {loading ? (
          <p className="muted">Carregando…</p>
        ) : runs.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={SearchX}
              title="Nada encontrado com esses filtros"
              action={<Button onClick={clear}>Limpar filtros</Button>}
            />
          ) : (
            <EmptyState
              icon={ScrollText}
              title="Nenhuma atividade registrada"
              action={
                <Button variant="primary" icon={Plus} onClick={() => openNew()}>
                  Registrar a primeira
                </Button>
              }
            >
              Anote cada sessão de jogo: farm, leveling, missão, drop ou troca. O Painel usa esses registros
              para calcular seu lucro e GP por hora.
            </EmptyState>
          )
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Horário</th>
                  <th>Atividade</th>
                  <th className="n">Qtd</th>
                  <th className="n">XP</th>
                  <th className="n">Lucro</th>
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => {
                  const m = durationMinutes(r.start, r.end)
                  const l = profit(r)
                  return (
                    <tr key={r.id} onDoubleClick={() => openEdit(r)}>
                      <td className="num">{brDate(r.date)}</td>
                      <td className="num">
                        {r.start ? `${r.start}${r.end ? '–' + r.end : ''}` : '—'}
                        {m > 0 && <span className="sub">{duration(m)}</span>}
                      </td>
                      <td>
                        {r.title} <span className="badge">{KIND_LABELS[r.kind]}</span>
                        {(r.skill || r.note) && (
                          <span className="sub">{[r.skill, r.note].filter(Boolean).join(' · ')}</span>
                        )}
                      </td>
                      <td className="n">{r.qty !== null ? full(r.qty) : '—'}</td>
                      <td className="n">{r.xp ? full(r.xp) : '—'}</td>
                      <td className={'n' + (l < 0 ? ' down' : '')}>{full(l)}</td>
                      <td>
                        <div className="actions">
                          <Button
                            variant="ghost"
                            size="sm"
                            iconOnly
                            icon={Pencil}
                            label={`Editar ${r.title}`}
                            onClick={() => openEdit(r)}
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            iconOnly
                            icon={Trash2}
                            label={`Excluir ${r.title}`}
                            onClick={() => remove(r)}
                          />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {runs.length > 0 && <p className="muted small">Dica: dê dois cliques numa linha para editar.</p>}
    </div>
  )
}
