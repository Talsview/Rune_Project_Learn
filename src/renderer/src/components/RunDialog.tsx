// Formulário de novo registro / edição.
// IHC: validação antes de salvar, mensagens que dizem o que fazer, prévia do resultado,
// sugestões de títulos já usados (reconhecer em vez de lembrar).
import { useEffect, useMemo, useState } from 'react'
import { Save } from 'lucide-react'
import {
  KIND_LABELS,
  RUN_KINDS,
  SKILLS,
  durationMinutes,
  validateRun,
  type Run,
  type RunErrors,
  type RunInput,
  type RunKind
} from '@shared/runs'
import { Button, Dialog, Field } from './ui'
import { useToast } from './Toast'
import { notifyRunsChanged } from '@renderer/lib/runs'
import { duration, full, gp, today } from '@renderer/lib/format'
import { useFarms } from '@renderer/lib/farms'

interface Form {
  date: string
  start: string
  end: string
  kind: RunKind
  title: string
  farmId: string
  qty: string
  value: string
  cost: string
  skill: string
  xp: string
  note: string
}

const str = (n: number | null | undefined): string => (n === null || n === undefined ? '' : String(n))

function toForm(run?: Run, prefill?: Partial<RunInput>): Form {
  const r = run ?? prefill ?? {}
  return {
    date: r.date ?? today(),
    start: r.start ?? '',
    end: r.end ?? '',
    kind: r.kind ?? 'farm',
    title: r.title ?? '',
    farmId: r.farmId ?? '',
    qty: str(r.qty),
    value: str(r.value),
    cost: str(r.cost),
    skill: r.skill ?? '',
    xp: str(r.xp),
    note: r.note ?? ''
  }
}

const num = (s: string): number | null => (s.trim() === '' ? null : Number(s))

function toInput(f: Form): RunInput {
  return {
    date: f.date,
    start: f.start || null,
    end: f.end || null,
    kind: f.kind,
    title: f.title.trim(),
    farmId: f.kind === 'farm' && f.farmId ? f.farmId : null,
    qty: num(f.qty),
    value: num(f.value) ?? 0,
    cost: num(f.cost) ?? 0,
    skill: f.skill.trim() || null,
    xp: num(f.xp),
    note: f.note.trim() || null
  }
}

const PLACEHOLDER: Record<RunKind, string> = {
  farm: 'Ex.: Farm de Lobos',
  leveling: 'Ex.: Mineração no Lunar Isle',
  quest: 'Ex.: Missão O Mundo Desperta',
  drop: 'Ex.: Drop de Kalphite King',
  trade: 'Ex.: Venda de barras de runita',
  other: 'Ex.: Evento de Natal'
}

export function RunDialog({
  open,
  run,
  prefill,
  onClose
}: {
  open: boolean
  run?: Run
  prefill?: Partial<RunInput>
  onClose: () => void
}) {
  const toast = useToast()
  const [form, setForm] = useState<Form>(() => toForm(run, prefill))
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [titles, setTitles] = useState<string[]>([])
  const { farms } = useFarms()

  useEffect(() => {
    if (open)
      window.rpl?.runs
        .titles()
        .then(setTitles)
        .catch(() => {})
  }, [open])

  const input = useMemo(() => toInput(form), [form])
  const errors: RunErrors = useMemo(() => (tried ? validateRun(input) : {}), [tried, input])
  const mins = durationMinutes(input.start, input.end)
  const lucro = input.value - input.cost

  const set =
    <K extends keyof Form>(k: K) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    const errs = validateRun(input)
    if (Object.keys(errs).length) {
      const first = document.querySelector<HTMLElement>(`#run-form [name="${Object.keys(errs)[0]}"]`)
      first?.focus()
      return
    }
    setSaving(true)
    try {
      if (run) await window.rpl.runs.update(run.id, input)
      else await window.rpl.runs.create(input)
      notifyRunsChanged()
      toast(run ? 'Registro atualizado.' : 'Registro salvo.', { type: 'ok' })
      onClose()
    } catch (err) {
      toast('Não foi possível salvar: ' + (err as Error).message, { type: 'err' })
    } finally {
      setSaving(false)
    }
  }

  const invalid = (k: keyof RunErrors) => (errors[k] ? true : undefined)

  // escolher um farm preenche o título (se ainda estiver vazio ou com o nome do farm anterior)
  const pickFarm = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value
    setForm((f) => {
      const prev = farms.find((x) => x.id === f.farmId)?.name
      const next = farms.find((x) => x.id === id)?.name
      const title = !f.title.trim() || f.title === prev ? (next ?? f.title) : f.title
      return { ...f, farmId: id, title }
    })
  }

  return (
    <Dialog
      open={open}
      wide
      title={run ? 'Editar atividade' : 'Nova atividade'}
      onClose={onClose}
      footer={
        <>
          <span className="dlg-preview muted small" aria-live="polite">
            {mins ? `Duração ${duration(mins)} · ` : ''}Lucro{' '}
            <b className={lucro < 0 ? 'down' : ''}>{full(lucro)} gp</b>
            {mins && lucro ? ` · ${gp((lucro * 60) / mins)} GP/h` : ''}
          </span>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="run-form" icon={Save} disabled={saving}>
            {run ? 'Salvar alterações' : 'Salvar registro'}
          </Button>
        </>
      }
    >
      <form id="run-form" className="form-grid" onSubmit={submit} noValidate>
        <Field label="Tipo" error={errors.kind}>
          <select name="kind" value={form.kind} onChange={set('kind')} aria-invalid={invalid('kind')}>
            {RUN_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="O que você fez"
          error={errors.title}
          hint="Sugestões aparecem com o que você já registrou."
        >
          <input
            name="title"
            value={form.title}
            onChange={set('title')}
            placeholder={PLACEHOLDER[form.kind]}
            list="run-titles"
            autoFocus
            maxLength={120}
            aria-invalid={invalid('title')}
          />
        </Field>
        {form.kind === 'farm' && (
          <Field label="Farm (opcional)" hint="Ligar ao farm permite comparar o GP/h real com o estimado.">
            <select name="farmId" value={form.farmId} onChange={pickFarm}>
              <option value="">Nenhum</option>
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <datalist id="run-titles">
          {titles.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>

        <Field label="Data" error={errors.date}>
          <input
            name="date"
            type="date"
            value={form.date}
            onChange={set('date')}
            aria-invalid={invalid('date')}
          />
        </Field>
        <div className="form-pair">
          <Field label="Início" error={errors.start}>
            <input
              name="start"
              type="time"
              value={form.start}
              onChange={set('start')}
              aria-invalid={invalid('start')}
            />
          </Field>
          <Field label="Término" error={errors.end} hint="Pode passar da meia-noite.">
            <input
              name="end"
              type="time"
              value={form.end}
              onChange={set('end')}
              aria-invalid={invalid('end')}
            />
          </Field>
        </div>

        <Field label="Quantidade" error={errors.qty} hint="Itens, kills, ações… (opcional)">
          <input
            name="qty"
            type="number"
            min={0}
            inputMode="numeric"
            value={form.qty}
            onChange={set('qty')}
            aria-invalid={invalid('qty')}
          />
        </Field>
        <div className="form-pair">
          <Field label="Valor ganho (GP)" error={errors.value}>
            <input
              name="value"
              type="number"
              min={0}
              inputMode="numeric"
              value={form.value}
              onChange={set('value')}
              placeholder="0"
              aria-invalid={invalid('value')}
            />
          </Field>
          <Field label="Custo (GP)" error={errors.cost}>
            <input
              name="cost"
              type="number"
              min={0}
              inputMode="numeric"
              value={form.cost}
              onChange={set('cost')}
              placeholder="0"
              aria-invalid={invalid('cost')}
            />
          </Field>
        </div>

        <Field label="Habilidade (opcional)" error={errors.skill}>
          <input
            name="skill"
            value={form.skill}
            onChange={set('skill')}
            list="rs3-skills"
            placeholder="Ex.: Mineração"
          />
        </Field>
        <Field label="XP ganho (opcional)" error={errors.xp}>
          <input
            name="xp"
            type="number"
            min={0}
            inputMode="numeric"
            value={form.xp}
            onChange={set('xp')}
            aria-invalid={invalid('xp')}
          />
        </Field>
        <datalist id="rs3-skills">
          {SKILLS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>

        <div className="span-2">
          <Field label="Anotação (opcional)" error={errors.note}>
            <textarea
              name="note"
              rows={3}
              value={form.note}
              onChange={set('note')}
              maxLength={1000}
              placeholder="O que aconteceu nessa sessão, drops, dicas…"
            />
          </Field>
        </div>
      </form>
    </Dialog>
  )
}
