// Construtor de farms: lista à esquerda, editor no estilo planilha à direita.
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Copy,
  Download,
  FileUp,
  HelpCircle,
  Plus,
  Save,
  ScrollText,
  Trash2,
  X,
  AlertTriangle,
  Clock
} from 'lucide-react'
import {
  CATEGORY_LABELS,
  FARM_CATEGORIES,
  INTENSITIES,
  INTENSITY_LABELS,
  PERIOD_LABELS,
  RESERVED_NAMES,
  RHYTHM_LABELS,
  RHYTHM_MODES,
  blankItem,
  buyLimitWarnings,
  cellKey,
  priceSource,
  evaluateFarm,
  newId,
  validateFarm,
  type Farm,
  type FarmItem,
  type FarmEvaluation,
  type LimitWarning,
  type MarketLookup,
  type RhythmMode
} from '@shared/farms'
import { FARM_TEMPLATES } from '@shared/farmTemplates'
import { SKILLS } from '@shared/runs'
import { Button, Dialog, Field, Segmented } from '@renderer/components/ui'
import { ExprInput, FunctionHelp, Section, fmtValue } from '@renderer/components/FarmParts'
import { useToast } from '@renderer/components/Toast'
import { notifyFarmsChanged, useFarms } from '@renderer/lib/farms'
import { useRunActions, useRuns } from '@renderer/lib/runs'
import { compareFarms } from '@shared/dashboard'
import { ChangeBadge } from '@renderer/components/MarketParts'
import { full, gp } from '@renderer/lib/format'
import { useMarket } from '@renderer/lib/market'
import { WikiItemInput } from '@renderer/components/MarketParts'
import { GuideBrowser } from '@renderer/components/GuideBrowser'
import { Discover } from '@renderer/components/Discover'
import { ChainEditor } from '@renderer/components/ChainEditor'
import { blankChain, newChainFarm, terminals } from '@shared/chain'
import { bestNode, fromDTO, pathTo } from '@shared/recipes'

// O rascunho sobrevive à troca de tela durante a sessão (IHC: não perder trabalho).
let sessionDraft: { farm: Farm; saved: string } | null = null

/**
 * Abre um farm no editor a partir de outra tela (ex.: Assistente). `saved` indica se ele já está salvo.
 * Devolve false se há alterações não salvas no editor (para não perder trabalho).
 */
export function openFarmDraft(farm: Farm, saved: boolean): boolean {
  if (sessionDraft && JSON.stringify(sessionDraft.farm) !== sessionDraft.saved) return false
  sessionDraft = { farm: structuredClone(farm), saved: saved ? JSON.stringify(farm) : '' }
  location.hash = 'farms'
  return true
}

const RHYTHM_HINT: Record<RhythmMode, string> = {
  run: 'Quantidades de uma run (uma viagem, um inventário, uma ida ao baú). O app converte para hora.',
  hour: 'Quantidades de uma hora de jogo, como nos guias da RuneScape Wiki.',
  action: 'Quantidades de uma ação (um kill, um item feito) × ações por hora.',
  recurring: 'Métodos que só podem ser repetidos de tempos em tempos (ex.: corrida de ervas).'
}

export function Farms() {
  const toast = useToast()
  const { openNew } = useRunActions()
  const { farms, loading } = useFarms()
  const { lookup } = useMarket()
  const [guideOpen, setGuideOpen] = useState(false)
  const [draft, setDraft] = useState<Farm | null>(sessionDraft?.farm ?? null)
  const [saved, setSaved] = useState<string>(sessionDraft?.saved ?? '')
  const [pending, setPending] = useState<(() => void) | null>(null)
  const [pickTemplate, setPickTemplate] = useState(false)
  const [help, setHelp] = useState(false)
  const [problems, setProblems] = useState<string[]>([])

  const dirty = draft ? JSON.stringify(draft) !== saved : false
  const changed = useBestPathChanged(farms)
  const isSaved = draft ? farms.some((f) => f.id === draft.id) : false

  useEffect(() => {
    sessionDraft = draft ? { farm: draft, saved } : null
  }, [draft, saved])

  const evaluation = useMemo(() => (draft ? evaluateFarm(draft, lookup) : null), [draft, lookup])
  const listEval = useMemo(() => new Map(farms.map((f) => [f.id, evaluateFarm(f, lookup)])), [farms, lookup])

  const open = useCallback((farm: Farm, asSaved: boolean) => {
    setDraft(structuredClone(farm))
    setSaved(asSaved ? JSON.stringify(farm) : '')
    setProblems([])
  }, [])

  /** Executa a ação, perguntando antes se há alterações não salvas. */
  const guard = (action: () => void) => (dirty ? setPending(() => action) : action())

  const save = useCallback(async (): Promise<boolean> => {
    if (!draft) return false
    const p = validateFarm(draft)
    setProblems(p)
    if (p.length) {
      toast('Não foi possível salvar: ' + p[0], { type: 'err', timeout: 7000 })
      return false
    }
    try {
      const out = await window.rpl.farms.save(draft)
      setDraft(out)
      setSaved(JSON.stringify(out))
      notifyFarmsChanged()
      const errs = evaluateFarm(out, lookup).errorCount
      toast(
        errs ? `Farm salvo, mas ${errs} ${errs === 1 ? 'campo tem' : 'campos têm'} erro.` : 'Farm salvo.',
        { type: errs ? 'info' : 'ok' }
      )
      return true
    } catch (e) {
      toast('Não foi possível salvar: ' + (e as Error).message, { type: 'err' })
      return false
    }
  }, [draft, toast, lookup])

  // Ctrl+S salva
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (draft) void save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [draft, save])

  const remove = async () => {
    if (!draft) return
    const gone = draft
    if (isSaved) {
      await window.rpl.farms.remove(gone.id)
      notifyFarmsChanged()
      toast(`“${gone.name}” excluído.`, {
        action: 'Desfazer',
        timeout: 8000,
        onAction: async () => {
          await window.rpl.farms.restore(gone.id)
          notifyFarmsChanged()
          open(gone, true)
        }
      })
    }
    setDraft(null)
    setSaved('')
  }

  const importFile = async () => {
    try {
      const f = await window.rpl.farms.importFile()
      if (!f) return
      notifyFarmsChanged()
      open(f, true)
      setPickTemplate(false)
      toast(`“${f.name}” importado.`, { type: 'ok' })
    } catch (e) {
      toast('Não foi possível importar: ' + (e as Error).message, { type: 'err', timeout: 8000 })
    }
  }

  const exportFile = async () => {
    if (!draft) return
    try {
      const path = await window.rpl.farms.exportFile(draft.id)
      if (path) toast('Farm exportado em: ' + path, { type: 'ok', timeout: 7000 })
    } catch (e) {
      toast('Não foi possível exportar: ' + (e as Error).message, { type: 'err' })
    }
  }

  const registerRun = () => {
    if (!draft || !evaluation?.results) return
    const r = evaluation.results
    const firstOut = draft.items.find((i) => i.direction === 'out' && !i.chance.trim())
    const qty = firstOut ? evaluation.values.get(cellKey.qty(firstOut.id)) : undefined
    openNew({
      kind: 'farm',
      farmId: draft.id,
      title: draft.name,
      qty: typeof qty === 'number' ? Math.round(qty) : null,
      value: Math.round(r.revenue - r.tax),
      cost: Math.round(r.cost)
    })
  }

  return (
    <div className="page farms-page">
      <div className="farms-layout">
        <aside className="farm-list" aria-label="Seus farms">
          <div className="farm-list-actions">
            <Button variant="primary" icon={Plus} onClick={() => guard(() => setPickTemplate(true))}>
              Novo farm
            </Button>
            <Button icon={FileUp} onClick={() => guard(importFile)} title="Importar arquivo .rplfarm">
              Importar
            </Button>
          </div>
          {loading ? (
            <p className="muted">Carregando…</p>
          ) : farms.length === 0 ? (
            <p className="muted small">Nenhum farm salvo ainda.</p>
          ) : (
            <ul>
              {farms.map((f) => {
                const ev = listEval.get(f.id)
                const current = draft?.id === f.id
                return (
                  <li key={f.id}>
                    <button
                      className="farm-card"
                      aria-current={current ? 'true' : undefined}
                      onClick={() => guard(() => open(f, true))}
                    >
                      <b>{current && dirty ? draft!.name : f.name}</b>
                      <span className="muted small">
                        {CATEGORY_LABELS[f.category]}
                        {ev?.errorCount ? (
                          <span className="badge down" style={{ marginLeft: 6 }}>
                            {ev.errorCount} erro{ev.errorCount > 1 ? 's' : ''}
                          </span>
                        ) : null}
                      </span>
                      <span className="farm-card-num">
                        {ev?.results ? `${gp(ev.results.profitPerHour)} GP/h` : '—'}
                      </span>
                      {current && dirty && <span className="badge gold">não salvo</span>}
                      {changed.has(f.id) && <span className="badge gold">⚠ O melhor caminho mudou</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </aside>

        <div className="farm-main">
          {!draft ? (
            <Discover
              onOpen={(f) => open(f, false)}
              mine={farms.map((f) => ({
                farm: f,
                gpPerHour: listEval.get(f.id)?.results?.profitPerHour ?? null,
                open: () => open(f, true)
              }))}
            />
          ) : draft.chain ? (
            <ChainEditor
              farm={draft}
              setFarm={setDraft}
              market={lookup}
              dirty={dirty}
              isSaved={isSaved}
              onSave={save}
              onDuplicate={() =>
                open(
                  { ...structuredClone(draft), id: newId(), name: draft.name + ' (cópia)', origin: 'manual' },
                  false
                )
              }
              onExport={exportFile}
              onDelete={remove}
              onClose={() => guard(() => setDraft(null))}
              onAdvanced={() => {
                const before = draft
                setDraft({ ...draft, chain: null })
                toast('Modo avançado: agora o farm é editado com fórmulas.', {
                  action: 'Voltar ao modo simples',
                  timeout: 9000,
                  onAction: () => setDraft(before)
                })
              }}
            />
          ) : (
            <FarmEditor
              farm={draft}
              setFarm={setDraft}
              ev={evaluation!}
              market={lookup}
              dirty={dirty}
              isSaved={isSaved}
              problems={problems}
              onSave={save}
              onHelp={() => setHelp(true)}
              onRegister={registerRun}
              onDuplicate={() =>
                open(
                  { ...structuredClone(draft), id: newId(), name: draft.name + ' (cópia)', origin: 'manual' },
                  false
                )
              }
              onExport={exportFile}
              onDelete={remove}
              onClose={() => guard(() => setDraft(null))}
            />
          )}
        </div>
      </div>

      {/* escolher modelo */}
      <Dialog open={pickTemplate} title="Novo farm" onClose={() => setPickTemplate(false)} wide>
        <p className="muted" style={{ margin: 0 }}>
          Escolha por onde começar. Se ainda não sabe o que fazer, comece pelo “Descobrir o que vale a pena”.
        </p>
        <div className="template-grid">
          <button
            className="template-card recommended"
            onClick={() => {
              setDraft(null)
              setPickTemplate(false)
            }}
          >
            <b>Descobrir o que vale a pena (recomendado)</b>
            <span className="muted small">
              Escolha a habilidade ou o item: o app mostra o que dá lucro no seu nível e monta o farm.
            </span>
          </button>
          <button
            className="template-card"
            onClick={() => {
              open(newChainFarm(blankChain(), 'Novo farm', lookup), false)
              setPickTemplate(false)
            }}
          >
            <b>Farm em branco (modo simples)</b>
            <span className="muted small">
              Uma ação, os produtos que caem e o destino de cada um. Sem fórmulas.
            </span>
          </button>
          {FARM_TEMPLATES.filter((t) => t.key !== 'blank').map((t) => (
            <button
              key={t.key}
              className="template-card"
              onClick={() => {
                open(t.build(), false)
                setPickTemplate(false)
              }}
            >
              <b>{t.title}</b>
              <span className="muted small">{t.summary}</span>
            </button>
          ))}
          <button
            className="template-card"
            onClick={() => {
              setPickTemplate(false)
              setGuideOpen(true)
            }}
          >
            <b>Guia da RuneScape Wiki</b>
            <span className="muted small">
              Escolha um dos ~900 métodos da wiki e personalize com suas fórmulas.
            </span>
          </button>
        </div>
      </Dialog>

      {/* alterações não salvas */}
      <Dialog
        open={!!pending}
        title="Salvar alterações?"
        onClose={() => setPending(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPending(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const a = pending
                setPending(null)
                setSaved(JSON.stringify(draft))
                setDraft(null)
                a?.()
              }}
            >
              Descartar
            </Button>
            <Button
              variant="primary"
              icon={Save}
              onClick={async () => {
                const a = pending
                if (await save()) {
                  setPending(null)
                  a?.()
                }
              }}
            >
              Salvar
            </Button>
          </>
        }
      >
        <p style={{ margin: 0 }}>
          O farm <b>{draft?.name}</b> tem alterações que ainda não foram salvas.
        </p>
      </Dialog>

      <GuideBrowser open={guideOpen} onClose={() => setGuideOpen(false)} onPick={(f) => open(f, false)} />

      <FunctionHelp open={help} onClose={() => setHelp(false)} variables={draft ? variablesOf(draft) : []} />
    </div>
  )
}

function variablesOf(f: Farm): { name: string; label: string }[] {
  const out: { name: string; label: string }[] = []
  if (f.rhythm.mode === 'run') out.push({ name: 'minutos', label: 'minutos por run' })
  if (f.rhythm.mode === 'recurring')
    out.push({ name: 'minutos', label: 'duração' }, { name: 'recorrencia', label: 'intervalo' })
  if (f.rhythm.mode === 'action') out.push({ name: 'acoes_por_hora', label: 'ações por hora' })
  for (const i of f.inputs) if (i.name) out.push({ name: i.name, label: i.label })
  for (const i of f.items)
    if (i.name)
      out.push(
        { name: i.name, label: `quantidade de ${i.label || i.wikiName}` },
        { name: `preco_${i.name}`, label: `preço de ${i.label || i.wikiName}` }
      )
  for (const x of f.formulas) if (x.name) out.push({ name: x.name, label: x.label })
  for (const [n, l] of [
    ['receita', 'receita garantida'],
    ['taxa', 'taxa do Mercado'],
    ['custo', 'custo'],
    ['drops', 'drops (média)'],
    ['lucro_garantido', 'lucro sem drops'],
    ['lucro', 'lucro com drops'],
    ['lucro_hora', 'lucro por hora'],
    ['xp_hora', 'XP por hora'],
    ['roi', 'retorno sobre o custo']
  ])
    out.push({ name: n, label: l })
  return out
}

// ======================================================================
// Editor
// ======================================================================

function goToFirstError(): void {
  // primeiro a causa do erro; os campos que só dependem dela vêm depois
  const el =
    document.querySelector<HTMLElement>('.farm-main [data-err-root]') ??
    document.querySelector<HTMLElement>('.farm-main [aria-invalid="true"]')
  if (!el) return
  el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  el.focus({ preventScroll: true })
}

interface EditorProps {
  farm: Farm
  setFarm: React.Dispatch<React.SetStateAction<Farm | null>>
  ev: FarmEvaluation
  market: MarketLookup
  dirty: boolean
  isSaved: boolean
  problems: string[]
  onSave: () => void
  onHelp: () => void
  onRegister: () => void
  onDuplicate: () => void
  onExport: () => void
  onDelete: () => void
  onClose: () => void
}

function FarmEditor({
  farm,
  setFarm,
  ev,
  market,
  dirty,
  isSaved,
  problems,
  onSave,
  onHelp,
  onRegister,
  onDuplicate,
  onExport,
  onDelete,
  onClose
}: EditorProps) {
  const patch = (p: Partial<Farm>) => setFarm((f) => (f ? { ...f, ...p } : f))
  const rhythm = (p: Partial<Farm['rhythm']>) =>
    setFarm((f) => (f ? { ...f, rhythm: { ...f.rhythm, ...p } } : f))
  const val = (k: string) => ev.values.get(k)
  const err = (k: string) => ev.errors.get(k)
  const r = ev.results
  const period = PERIOD_LABELS[farm.rhythm.mode]
  const savedClean = isSaved && !dirty
  const limits = buyLimitWarnings(farm, ev, market)
  const { runs: farmRuns } = useRuns({ farmId: farm.id })
  const real = isSaved && r ? compareFarms([farm], farmRuns, () => r.profitPerHour)[0] : undefined

  const updateList = <K extends 'inputs' | 'items' | 'xp' | 'formulas'>(
    key: K,
    id: string,
    p: Partial<Farm[K][number]>
  ) =>
    setFarm((f) =>
      f ? { ...f, [key]: (f[key] as { id: string }[]).map((x) => (x.id === id ? { ...x, ...p } : x)) } : f
    )
  const removeFrom = (key: 'inputs' | 'items' | 'xp' | 'formulas', id: string) =>
    setFarm((f) => (f ? { ...f, [key]: (f[key] as { id: string }[]).filter((x) => x.id !== id) } : f))
  const nameError = (name: string) =>
    name &&
    (!/^[a-z_][a-z0-9_]*$/.test(name)
      ? 'Use minúsculas sem acento, números e _.'
      : RESERVED_NAMES.has(name)
        ? 'Nome reservado.'
        : undefined)

  return (
    <div className="grid" style={{ gap: 16 }}>
      {/* barra de ações + resultados */}
      <div className="farm-sticky">
        <div className="farm-toolbar">
          <span className={'save-state ' + (dirty ? 'dirty' : '')} aria-live="polite">
            {dirty ? '● Alterações não salvas' : isSaved ? '✓ Salvo' : ''}
          </span>
          <Button variant="primary" icon={Save} onClick={onSave} title="Salvar (Ctrl+S)">
            Salvar
          </Button>
          <Button
            icon={ScrollText}
            onClick={onRegister}
            disabled={!savedClean || !r}
            title={savedClean ? 'Registrar uma run deste farm' : 'Salve o farm primeiro'}
          >
            Registrar run
          </Button>
          <Button variant="ghost" icon={HelpCircle} onClick={onHelp}>
            Funções
          </Button>
          <span className="spacer" />
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            icon={Copy}
            label="Duplicar farm"
            onClick={onDuplicate}
          />
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            icon={Download}
            label={savedClean ? 'Exportar .rplfarm' : 'Salve o farm para exportar'}
            onClick={onExport}
            disabled={!savedClean}
          />
          <Button variant="ghost" size="sm" iconOnly icon={Trash2} label="Excluir farm" onClick={onDelete} />
          <Button variant="ghost" size="sm" iconOnly icon={X} label="Fechar farm" onClick={onClose} />
        </div>

        <div className="results" aria-live="polite">
          {r ? (
            <>
              <div className="res hl">
                <span>Lucro {period}</span>
                <b className={r.profit < 0 ? 'down' : ''}>{full(r.profit)}</b>
              </div>
              {farm.rhythm.mode !== 'hour' && (
                <div className="res hl">
                  <span>Lucro por hora</span>
                  <b className={r.profitPerHour < 0 ? 'down' : ''}>{gp(r.profitPerHour)}</b>
                </div>
              )}
              <div className="res">
                <span>Receita − taxa − custo</span>
                <b className="small-num">
                  {gp(r.revenue)} − {gp(r.tax)} − {gp(r.cost)}
                </b>
              </div>
              {r.drops > 0 && (
                <div className="res">
                  <span>Drops (média)</span>
                  <b>+{gp(r.drops)}</b>
                </div>
              )}
              {real && (
                <div
                  className="res"
                  title="GP/h dos registros ligados a este farm (com horário), comparado ao estimado."
                >
                  <span>
                    Real ({real.runs} {real.runs === 1 ? 'run' : 'runs'})
                  </span>
                  <b>
                    {real.realGph !== null ? gp(real.realGph) : '—'} <ChangeBadge pct={real.diff} />
                  </b>
                </div>
              )}
              <div className="res">
                <span>ROI</span>
                <b>
                  {r.roi === null
                    ? '—'
                    : (r.roi * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'}
                </b>
              </div>
              {r.xpPerHour > 0 && (
                <div className="res">
                  <span>XP por hora</span>
                  <b>{gp(r.xpPerHour)}</b>
                </div>
              )}
              {r.perDay !== null && (
                <div className="res">
                  <span>Por dia (máximo)</span>
                  <b>{gp(r.perDay)}</b>
                </div>
              )}
            </>
          ) : (
            <button className="res-empty" onClick={goToFirstError}>
              <AlertTriangle size={18} aria-hidden="true" /> Corrija os campos com erro para ver o resultado ·
              Ir para o erro
            </button>
          )}
          {ev.errorCount > 0 && r && (
            <div className="res-warn">
              <AlertTriangle size={16} aria-hidden="true" /> {ev.errorCount}{' '}
              {ev.errorCount === 1 ? 'campo com erro' : 'campos com erro'}
            </div>
          )}
        </div>
      </div>

      {problems.length > 0 && (
        <div className="error-box" role="alert">
          <b>Antes de salvar, corrija:</b>
          <ul style={{ margin: '6px 0 0' }}>
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      {/* cabeçalho */}
      <Section title="Sobre o farm">
        <div className="form-grid">
          <div className="span-2">
            <Field label="Nome">
              <input value={farm.name} onChange={(e) => patch({ name: e.target.value })} maxLength={80} />
            </Field>
          </div>
          <Field label="Categoria">
            <select
              value={farm.category}
              onChange={(e) => patch({ category: e.target.value as Farm['category'] })}
            >
              {FARM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </Field>
          <div className="form-pair">
            <Field label="Intensidade" hint="Quanta atenção exige.">
              <select
                value={farm.intensity}
                onChange={(e) => patch({ intensity: e.target.value as Farm['intensity'] })}
              >
                {INTENSITIES.map((c) => (
                  <option key={c} value={c}>
                    {INTENSITY_LABELS[c]}
                  </option>
                ))}
              </select>
            </Field>
            <label className="check-field">
              <input
                type="checkbox"
                checked={farm.members}
                onChange={(e) => patch({ members: e.target.checked })}
              />
              Só para VIP
            </label>
          </div>
        </div>
        <details className="more">
          <summary>Descrição, requisitos, prós e contras</summary>
          <div className="form-grid" style={{ marginTop: 12 }}>
            <div className="span-2">
              <Field label="Descrição">
                <textarea
                  rows={2}
                  value={farm.description}
                  onChange={(e) => patch({ description: e.target.value })}
                />
              </Field>
            </div>
            <div className="span-2">
              <Field
                label="Requisitos"
                hint="Níveis, missões, itens. Ex.: 60 Mineração · Missão X · Espírito do Ferro"
              >
                <textarea
                  rows={2}
                  value={farm.requirements}
                  onChange={(e) => patch({ requirements: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Prós">
              <textarea rows={3} value={farm.pros} onChange={(e) => patch({ pros: e.target.value })} />
            </Field>
            <Field label="Contras">
              <textarea rows={3} value={farm.cons} onChange={(e) => patch({ cons: e.target.value })} />
            </Field>
            <div className="span-2">
              <Field label="Notas">
                <textarea rows={3} value={farm.notes} onChange={(e) => patch({ notes: e.target.value })} />
              </Field>
            </div>
          </div>
        </details>
      </Section>

      {/* ritmo */}
      <Section title="Ritmo" hint={RHYTHM_HINT[farm.rhythm.mode]}>
        <Segmented<RhythmMode>
          label="Ritmo"
          value={farm.rhythm.mode}
          onChange={(mode) => rhythm({ mode })}
          options={RHYTHM_MODES.map((m) => ({ value: m, label: RHYTHM_LABELS[m] }))}
        />
        <div className="row-fields" style={{ marginTop: 14 }}>
          {farm.rhythm.mode === 'run' && (
            <ExprInput
              label="Minutos por run"
              value={farm.rhythm.minutes}
              onChange={(minutes) => rhythm({ minutes })}
              result={val(cellKey.minutes)}
              error={err(cellKey.minutes)}
              placeholder="Ex.: 35"
              width="min(100%, 640px)"
            />
          )}
          {farm.rhythm.mode === 'action' && (
            <ExprInput
              label="Ações por hora"
              value={farm.rhythm.actionsPerHour}
              onChange={(actionsPerHour) => rhythm({ actionsPerHour })}
              result={val(cellKey.aph)}
              error={err(cellKey.aph)}
              placeholder="Ex.: 420 kills"
              width="min(100%, 640px)"
            />
          )}
          {farm.rhythm.mode === 'recurring' && (
            <>
              <ExprInput
                label="Duração da atividade (min)"
                value={farm.rhythm.minutes}
                onChange={(minutes) => rhythm({ minutes })}
                result={val(cellKey.minutes)}
                error={err(cellKey.minutes)}
                placeholder="Ex.: 8"
                width={260}
              />
              <ExprInput
                label="Pode repetir a cada (min)"
                value={farm.rhythm.recurrence}
                onChange={(recurrence) => rhythm({ recurrence })}
                result={val(cellKey.recurrence)}
                error={err(cellKey.recurrence)}
                placeholder="Ex.: 80"
                width={260}
              />
            </>
          )}
          {farm.rhythm.mode === 'hour' && (
            <p className="muted small" style={{ margin: 0 }}>
              Nada a preencher: tudo abaixo é por hora.
            </p>
          )}
        </div>
      </Section>

      {/* entradas */}
      <Section
        title="Entradas"
        hint="Números que você ajusta e usa nas fórmulas (ex.: minerio = 2106)."
        actions={
          <Button
            size="sm"
            icon={Plus}
            onClick={() =>
              patch({ inputs: [...farm.inputs, { id: newId(), name: '', label: '', value: '' }] })
            }
          >
            Entrada
          </Button>
        }
      >
        {farm.inputs.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            Nenhuma entrada. Use quando o mesmo número aparece em várias contas.
          </p>
        ) : (
          <div className="rows">
            {farm.inputs.map((i) => (
              <div className="line l-input" key={i.id}>
                <Field label="Nome" error={nameError(i.name) || undefined}>
                  <input
                    className="mono"
                    value={i.name}
                    onChange={(e) => updateList('inputs', i.id, { name: e.target.value.toLowerCase() })}
                    placeholder="minerio"
                  />
                </Field>
                <Field label="Descrição">
                  <input
                    value={i.label}
                    onChange={(e) => updateList('inputs', i.id, { label: e.target.value })}
                    placeholder="Minérios minerados"
                  />
                </Field>
                <ExprInput
                  label="Valor"
                  value={i.value}
                  onChange={(value) => updateList('inputs', i.id, { value })}
                  result={val(cellKey.input(i.id))}
                  error={err(cellKey.input(i.id))}
                  placeholder="0"
                />
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  icon={Trash2}
                  label="Remover entrada"
                  onClick={() => removeFrom('inputs', i.id)}
                  className="line-del"
                />
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* itens */}
      {(['out', 'in'] as const).map((dir) => {
        const list = farm.items.filter((i) => i.direction === dir)
        return (
          <Section
            key={dir}
            title={dir === 'out' ? 'O que o farm produz' : 'O que o farm gasta'}
            hint={
              dir === 'out'
                ? `Quantidades ${period}. Itens vendidos no Mercado pagam 2% de taxa (isentos abaixo de 50 gp). Drops raros: preencha a chance.`
                : `Quantidades ${period}: insumos, poções, runas, reparos…`
            }
            actions={
              <Button size="sm" icon={Plus} onClick={() => patch({ items: [...farm.items, blankItem(dir)] })}>
                {dir === 'out' ? 'Item produzido' : 'Item gasto'}
              </Button>
            }
          >
            {list.length === 0 ? (
              <p className="muted small" style={{ margin: 0 }}>
                {dir === 'out' ? 'Nenhum item produzido.' : 'Este farm não gasta nada.'}
              </p>
            ) : (
              <div className="rows">
                {list.map((it) => (
                  <ItemRow
                    key={it.id}
                    it={it}
                    ev={ev}
                    update={(p) => updateList('items', it.id, p)}
                    remove={() => removeFrom('items', it.id)}
                    nameError={nameError(it.name) || undefined}
                    market={market}
                    limit={limits.find((w) => w.itemId === it.id)}
                  />
                ))}
              </div>
            )}
          </Section>
        )
      })}

      {/* XP */}
      <Section
        title="Experiência"
        hint={`XP ${period} em cada habilidade.`}
        actions={
          <Button
            size="sm"
            icon={Plus}
            onClick={() => patch({ xp: [...farm.xp, { id: newId(), skill: '', amount: '' }] })}
          >
            XP
          </Button>
        }
      >
        {farm.xp.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            Sem XP registrada.
          </p>
        ) : (
          <div className="rows">
            {farm.xp.map((x) => (
              <div className="line l-xp" key={x.id}>
                <Field label="Habilidade">
                  <input
                    value={x.skill}
                    list="farm-skills"
                    onChange={(e) => updateList('xp', x.id, { skill: e.target.value })}
                    placeholder="Mineração"
                  />
                </Field>
                <ExprInput
                  label={`XP ${period}`}
                  value={x.amount}
                  onChange={(amount) => updateList('xp', x.id, { amount })}
                  result={val(cellKey.xp(x.id))}
                  error={err(cellKey.xp(x.id))}
                  placeholder="0"
                />
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  icon={Trash2}
                  label="Remover XP"
                  onClick={() => removeFrom('xp', x.id)}
                  className="line-del"
                />
              </div>
            ))}
            <datalist id="farm-skills">
              {SKILLS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            {r && r.xpBySkill.length > 0 && (
              <p className="muted small" style={{ margin: 0 }}>
                Por hora: {r.xpBySkill.map((s) => `${s.skill} ${full(s.perHour)}`).join(' · ')}
                {r.gpPerXp !== null &&
                  ` · ${r.gpPerXp.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} GP por XP`}
              </p>
            )}
          </div>
        )}
      </Section>

      {/* fórmulas */}
      <Section
        title="Fórmulas"
        hint="Contas intermediárias com nome, como células de uma planilha. Podem usar entradas, itens e resultados (lucro, custo…)."
        actions={
          <>
            <Button size="sm" variant="ghost" icon={HelpCircle} onClick={onHelp}>
              Funções
            </Button>
            <Button
              size="sm"
              icon={Plus}
              onClick={() =>
                patch({ formulas: [...farm.formulas, { id: newId(), name: '', label: '', expr: '' }] })
              }
            >
              Fórmula
            </Button>
          </>
        }
      >
        {farm.formulas.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            Nenhuma fórmula. Exemplo: <code>barras = MÍNIMO(estanho; cobre)</code>.
          </p>
        ) : (
          <div className="rows">
            {farm.formulas.map((x) => (
              <div className="line l-formula" key={x.id}>
                <Field label="Nome" error={nameError(x.name) || undefined}>
                  <input
                    className="mono"
                    value={x.name}
                    onChange={(e) => updateList('formulas', x.id, { name: e.target.value.toLowerCase() })}
                    placeholder="barras"
                  />
                </Field>
                <Field label="Descrição">
                  <input
                    value={x.label}
                    onChange={(e) => updateList('formulas', x.id, { label: e.target.value })}
                    placeholder="Barras de bronze"
                  />
                </Field>
                <ExprInput
                  label="Fórmula"
                  value={x.expr}
                  onChange={(expr) => updateList('formulas', x.id, { expr })}
                  error={err(cellKey.formula(x.id))}
                  showResult={false}
                  placeholder="MÍNIMO(estanho; cobre)"
                />
                <div className="formula-out" aria-live="polite">
                  <span className="field-label">Resultado</span>
                  <b>{err(cellKey.formula(x.id)) ? '—' : fmtValue(val(cellKey.formula(x.id)))}</b>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  icon={Trash2}
                  label="Remover fórmula"
                  onClick={() => removeFrom('formulas', x.id)}
                  className="line-del"
                />
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  )
}

function ItemRow({
  it,
  ev,
  update,
  remove,
  nameError,
  market,
  limit
}: {
  it: FarmItem
  ev: FarmEvaluation
  update: (p: Partial<FarmItem>) => void
  remove: () => void
  nameError?: string
  market: MarketLookup
  limit?: LimitWarning
}) {
  const q = ev.values.get(cellKey.qty(it.id))
  const p = ev.values.get(cellKey.price(it.id))
  const c = it.chance.trim() ? ev.values.get(cellKey.chance(it.id)) : 1
  const sub = typeof q === 'number' && typeof p === 'number' && typeof c === 'number' ? q * p * c : null
  const src = priceSource(it, market)
  const mkt = it.wikiName.trim() ? market(it.wikiName.trim()) : undefined
  return (
    <div className="item-row">
      <div className="line l-item-a">
        <Field
          label="Item (nome na wiki, em inglês)"
          hint={
            !it.wikiName.trim()
              ? 'Sugestões da RuneScape Wiki enquanto digita.'
              : mkt
                ? `Mercado: ${full(mkt.price)} gp${mkt.limit ? ` · limite ${full(mkt.limit)}/4 h` : ''}`
                : 'Sem preço no Mercado (nome igual ao da wiki?).'
          }
        >
          <WikiItemInput
            value={it.wikiName}
            onChange={(wikiName) => update({ wikiName })}
            placeholder="Iron bar"
          />
        </Field>
        <Field label="Nome em português">
          <input
            value={it.label}
            onChange={(e) => update({ label: e.target.value })}
            placeholder="Barra de ferro"
          />
        </Field>
        <Field
          label="Variável (opcional)"
          error={nameError}
          hint={it.name ? `Preço em preco_${it.name}` : 'Para usar a quantidade em fórmulas.'}
        >
          <input
            className="mono"
            value={it.name}
            onChange={(e) => update({ name: e.target.value.toLowerCase() })}
            placeholder={it.direction === 'out' ? 'barras' : 'espiritos'}
          />
        </Field>
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          icon={Trash2}
          label={`Remover ${it.label || it.wikiName || 'item'}`}
          onClick={remove}
          className="line-del"
        />
      </div>
      <div className="line l-item-b">
        <ExprInput
          label="Quantidade"
          value={it.qty}
          onChange={(qty) => update({ qty })}
          result={q}
          error={ev.errors.get(cellKey.qty(it.id))}
          placeholder="0"
        />
        <ExprInput
          label="Preço (gp)"
          value={it.price}
          onChange={(price) => update({ price })}
          result={p}
          error={ev.errors.get(cellKey.price(it.id))}
          placeholder={mkt ? `Mercado: ${full(mkt.price)}` : 'digite o preço'}
          note={src === 'market' ? 'Mercado' : src === 'none' ? 'sem preço' : undefined}
        />
        <ExprInput
          label="Chance"
          value={it.chance}
          onChange={(chance) => update({ chance })}
          result={it.chance.trim() ? ev.values.get(cellKey.chance(it.id)) : undefined}
          error={it.chance.trim() ? ev.errors.get(cellKey.chance(it.id)) : undefined}
          placeholder="sempre"
        />
        {it.direction === 'out' ? (
          <label className="check-field">
            <input type="checkbox" checked={it.sold} onChange={(e) => update({ sold: e.target.checked })} />
            Vendido no Mercado
          </label>
        ) : (
          <span />
        )}
        <div className="formula-out">
          <span className="field-label">{it.chance.trim() ? 'Média' : 'Subtotal'}</span>
          <b className="num">{sub === null ? '—' : full(sub)}</b>
        </div>
      </div>
      {limit && (
        <p className="limit-warn" role="note">
          <Clock size={16} aria-hidden="true" />
          Limite de compra: {full(limit.limit)} a cada 4 h (≈ {full(limit.allowedPerHour)}/h). Este farm usa ≈{' '}
          {full(limit.perHour)}/h, então o estoque comprado acaba em ≈{' '}
          {duration((limit.limit / limit.perHour) * 60)}. Mantenha reserva ou reduza o ritmo.
        </p>
      )}
    </div>
  )
}

function duration(min: number): string {
  const m = Math.max(1, Math.round(min))
  const h = Math.floor(m / 60)
  return h ? `${h}h ${String(m % 60).padStart(2, '0')}min` : `${m} min`
}

/** Farms criados pelo "Descobrir" cujo melhor caminho mudou com os preços de agora. */
function useBestPathChanged(farms: Farm[]): Set<string> {
  const [changed, setChanged] = useState<Set<string>>(new Set())
  const key = farms
    .filter((f) => f.chain?.startItem)
    .map(
      (f) =>
        `${f.id}:${f.chain!.startItem}:${f.chain!.mode}:${terminals(f.chain!)
          .map((t) => t.node.wikiName)
          .join(',')}`
    )
    .join('|')
  useEffect(() => {
    let alive = true
    const check = async () => {
      const out = new Set<string>()
      for (const f of farms) {
        const c = f.chain
        if (!c?.startItem) continue
        try {
          const d = fromDTO(await window.rpl.catalog.discover(c.startItem, c.mode === 'buy'))
          const best = bestNode(d)
          if (!best || best.id === d.rootId) continue
          const mine = terminals(c).map((t) => t.node.wikiName.toLowerCase())
          const bestItem = pathTo(d, best.id).at(-1)!.item.toLowerCase()
          if (!mine.includes(bestItem)) out.add(f.id)
        } catch {
          /* sem receitas ou sem internet: não avisa */
        }
      }
      if (alive) setChanged(out)
    }
    void check()
    const t = setInterval(check, 30 * 60_000)
    return () => {
      alive = false
      clearInterval(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return changed
}
