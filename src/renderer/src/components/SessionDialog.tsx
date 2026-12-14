// Registrar sessão de um farm em cadeia: os produtos já vêm listados com o estimado;
// a pessoa ajusta o que pegou de verdade e o app calcula lucro e XP e compara com o estimado.
import { useEffect, useMemo, useState } from 'react'
import { Save } from 'lucide-react'
import { terminals, DEST_LABELS, type ChainResult, type ChainSpec } from '@shared/chain'
import { RS3_SKILLS } from '@shared/assistant'
import { SKILLS, durationMinutes, type RunInput } from '@shared/runs'
import type { Farm } from '@shared/farms'
import { Button, Dialog } from './ui'
import { useToast } from './Toast'
import { notifyRunsChanged } from '@renderer/lib/runs'
import { today } from '@renderer/lib/format'

const fmt = (n: number): string => Math.round(n).toLocaleString('pt-BR')
const hhmm = (d: Date): string =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
const num = (s: string): number => {
  const n = parseFloat(s.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : 0
}

export function SessionDialog({
  open,
  onClose,
  farm,
  spec,
  result,
  startedAt
}: {
  open: boolean
  onClose: (saved: boolean) => void
  farm: Farm
  spec: ChainSpec
  result: ChainResult
  startedAt: number | null
}) {
  const toast = useToast()
  const [date, setDate] = useState(today())
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [actions, setActions] = useState('')
  const [got, setGot] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const rows = useMemo(
    () => [
      ...terminals(spec).map((t) => ({
        key: t.node.id,
        wikiName: t.node.wikiName,
        label: t.path,
        dest: t.node.dest,
        perHour: result.nodes.get(t.node.id)?.flow ?? 0,
        cost: false
      })),
      ...spec.costs.map((c) => ({
        key: c.id,
        wikiName: c.wikiName,
        label: c.label || c.wikiName,
        dest: 'cost',
        perHour: c.qty,
        cost: true
      }))
    ],
    [spec, result]
  )

  const minutes = durationMinutes(start || null, end || null)
  const hours = minutes / 60

  // ao abrir: horários do cronômetro e quantidades estimadas
  useEffect(() => {
    if (!open) return
    const now = new Date()
    setDate(today())
    setEnd(hhmm(now))
    setStart(startedAt ? hhmm(new Date(startedAt)) : '')
    setGot({})
    setActions('')
  }, [open, startedAt])

  // o estimado conta o tempo de processamento (mesma base do lucro por hora do farm)
  const factor = 60 / (60 + result.extraMinutes)
  const expected = (perHour: number) => perHour * hours * factor
  const value = (key: string, perHour: number) =>
    got[key] !== undefined ? num(got[key]) : Math.round(expected(perHour))

  const totals = useMemo(() => {
    let sales = 0
    let costs = 0
    const xp: Record<string, number> = {}
    for (const r of rows) {
      const q = value(r.key, r.perHour)
      if (r.cost) {
        const each = result.costUnit[r.key] ?? 0
        costs += q * each
        continue
      }
      const nr = result.nodes.get(r.key)
      if (!nr) continue
      sales += q * nr.perUnit.gp
      costs += q * nr.perUnit.extras
      for (const [k, v] of Object.entries(nr.perUnit.xp)) xp[k] = (xp[k] ?? 0) + q * v
    }
    return { sales, costs, xp }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, got, hours, result, spec])

  const profit = totals.sales - totals.costs
  const perHourReal = hours > 0 ? profit / hours : null
  const diffPct = perHourReal !== null && result.gpPerHour ? (perHourReal / result.gpPerHour - 1) * 100 : null
  const skillPt = (en: string) => RS3_SKILLS.find((s) => s.en.toLowerCase() === en.toLowerCase())?.pt ?? en

  const save = async () => {
    if (!start || !end || minutes <= 0) {
      toast('Informe o início e o término da sessão.', { type: 'err' })
      return
    }
    setBusy(true)
    try {
      const xpList = Object.entries(totals.xp)
        .map(([skill, amount]) => ({ skill, amount: Math.round(amount) }))
        .sort((a, b) => b.amount - a.amount)
      const main = xpList[0]
      const mainPt = main ? skillPt(main.skill) : null
      const input: RunInput = {
        date,
        start,
        end,
        kind: 'farm',
        title: farm.name,
        farmId: farm.id,
        qty: actions ? Math.round(num(actions)) : null,
        value: Math.round(totals.sales),
        cost: Math.round(totals.costs),
        skill: mainPt && (SKILLS as readonly string[]).includes(mainPt) ? mainPt : null,
        xp: main ? main.amount : null,
        note: null,
        items: {
          actions: actions ? num(actions) : null,
          rows: rows.map((r) => ({
            wikiName: r.wikiName,
            label: r.label,
            dest: r.dest,
            expected: Math.round(expected(r.perHour)),
            got: value(r.key, r.perHour)
          })),
          xp: xpList
        }
      }
      await window.rpl.runs.create(input)
      notifyRunsChanged()
      toast('Sessão registrada. Ela também aparece nos Registros e no Painel.', { type: 'ok' })
      onClose(true)
    } catch (e) {
      toast('Não foi possível registrar: ' + (e as Error).message, { type: 'err' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      title={`Registrar sessão · ${farm.name}`}
      onClose={() => onClose(false)}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={() => onClose(false)}>
            Cancelar
          </Button>
          <Button variant="primary" icon={Save} onClick={() => void save()} disabled={busy}>
            Registrar sessão
          </Button>
        </>
      }
    >
      <p className="muted small" style={{ margin: 0 }}>
        Os produtos do farm já vêm com o estimado para o tempo jogado. Ajuste o que você pegou de verdade.
      </p>
      <div className="chain-row">
        <label className="field" style={{ width: 150 }}>
          <span className="field-label">Data</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field" style={{ width: 110 }}>
          <span className="field-label">Início</span>
          <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="field" style={{ width: 110 }}>
          <span className="field-label">Término</span>
          <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <label className="field" style={{ width: 150 }}>
          <span className="field-label">{spec.action ? `${spec.action} (vezes)` : 'Ações'}</span>
          <input
            inputMode="decimal"
            className="num"
            value={actions}
            placeholder={hours > 0 ? fmt(spec.perHour * hours * factor) : ''}
            onChange={(e) => setActions(e.target.value)}
          />
        </label>
        {hours > 0 && actions && (
          <p className="muted small" style={{ alignSelf: 'flex-end' }}>
            = <b className="num">{fmt(num(actions) / hours)}/h</b> (estimado {fmt(spec.perHour * factor)})
          </p>
        )}
      </div>

      <div className="table-wrap">
        <table className="data num">
          <thead>
            <tr>
              <th scope="col">Produto</th>
              <th scope="col">Destino</th>
              <th scope="col">Estimado</th>
              <th scope="col">{'Peguei / usei'}</th>
              <th scope="col">× estimado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const exp = expected(r.perHour)
              const q = value(r.key, r.perHour)
              const pct = exp > 0 ? (q / exp - 1) * 100 : null
              return (
                <tr key={r.key}>
                  <td>{r.label}</td>
                  <td>{r.cost ? 'Gasto' : DEST_LABELS[r.dest as keyof typeof DEST_LABELS]}</td>
                  <td>{fmt(exp)}</td>
                  <td>
                    <input
                      aria-label={`Quantidade de ${r.label}`}
                      inputMode="decimal"
                      className="num"
                      style={{ width: 100 }}
                      value={got[r.key] ?? String(Math.round(exp))}
                      onChange={(e) => setGot((g) => ({ ...g, [r.key]: e.target.value }))}
                    />
                  </td>
                  <td className={pct === null ? '' : pct >= 0 ? 'good-text' : 'bad-text'}>
                    {pct === null ? '—' : `${pct >= 0 ? '+' : ''}${Math.round(pct)}%`}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="session-kpis">
        <div className="kpi">
          <div className="label">Lucro da sessão</div>
          <div className="value num">{fmt(profit)} gp</div>
        </div>
        <div className="kpi">
          <div className="label">GP por hora</div>
          <div className="value num">
            {perHourReal !== null ? fmt(perHourReal) : '—'}
            {diffPct !== null && (
              <span className={'small ' + (diffPct >= 0 ? 'good-text' : 'bad-text')}>
                {' '}
                {diffPct >= 0 ? '+' : ''}
                {Math.round(diffPct)}% do estimado
              </span>
            )}
          </div>
        </div>
        <div className="kpi">
          <div className="label">XP da sessão</div>
          <div className="value small-v num">
            {Object.keys(totals.xp).length
              ? Object.entries(totals.xp)
                  .map(([k, v]) => `${skillPt(k)} ${fmt(v)}`)
                  .join(' · ')
              : '—'}
          </div>
        </div>
      </div>
    </Dialog>
  )
}
