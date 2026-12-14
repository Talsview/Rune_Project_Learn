// Editor do farm em cadeia (modo simples): o que você faz → o que cai e para onde vai → o que gasta.
// Só números e escolhas; as contas aparecem explicadas ao lado.
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRightLeft,
  Copy,
  Download,
  FunctionSquare,
  Play,
  Plus,
  Save,
  Square,
  Trash2,
  X
} from 'lucide-react'
import {
  DESTS,
  DEST_LABELS,
  blankNode,
  compileChain,
  evaluateChain,
  type ChainCost,
  type ChainNode,
  type ChainResult,
  type ChainSpec,
  type ChainStep
} from '@shared/chain'
import {
  CATEGORY_LABELS,
  FARM_CATEGORIES,
  newId,
  type Farm,
  type FarmCategory,
  type MarketLookup
} from '@shared/farms'
import { RS3_SKILLS } from '@shared/assistant'
import { fromDTO, type PathNode } from '@shared/recipes'
import type { Run } from '@shared/runs'
import { durationMinutes } from '@shared/runs'
import { Button, Card, Segmented } from './ui'
import { WikiItemInput } from './MarketParts'
import { SessionDialog } from './SessionDialog'
import { ItemName, useItemNames } from '@renderer/lib/items'
import { gp, brDate } from '@renderer/lib/format'
import { useMarket } from '@renderer/lib/market'

const fmt = (n: number | null | undefined): string =>
  n === null || n === undefined || !Number.isFinite(n) ? '—' : Math.round(n).toLocaleString('pt-BR')
const fmt1 = (n: number): string => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const num = (s: string, def = 0): number => {
  const n = parseFloat(s.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : def
}

/** Campo numérico que aceita vírgula e só avisa o valor quando é um número. */
function NumberField({
  label,
  value,
  onChange,
  suffix,
  width = 110
}: {
  label: string
  value: number
  onChange: (n: number) => void
  suffix?: string
  width?: number
}) {
  const [text, setText] = useState(String(value).replace('.', ','))
  useEffect(() => {
    if (num(text, NaN) !== value) setText(String(value).replace('.', ','))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <label className="field chain-num" style={{ width }}>
      <span className="field-label">{label}</span>
      <span className="with-suffix">
        <input
          inputMode="decimal"
          className="num"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            const n = num(e.target.value, NaN)
            if (Number.isFinite(n) && n >= 0) onChange(n)
          }}
        />
        {suffix && <span className="muted small">{suffix}</span>}
      </span>
    </label>
  )
}

/** Sessão em andamento (por farm), guardada enquanto o app está aberto. */
const running = new Map<string, number>()

export function ChainEditor({
  farm,
  setFarm,
  market,
  dirty,
  isSaved,
  onSave,
  onDuplicate,
  onExport,
  onDelete,
  onClose,
  onAdvanced
}: {
  farm: Farm
  setFarm: (f: Farm) => void
  market: MarketLookup
  dirty: boolean
  isSaved: boolean
  onSave: () => Promise<boolean>
  onDuplicate: () => void
  onExport: () => void
  onDelete: () => void
  onClose: () => void
  onAdvanced: () => void
}) {
  const spec = farm.chain!
  const [tab, setTab] = useState<'build' | 'sessions'>('build')
  const [sessionOpen, setSessionOpen] = useState(false)
  const [startedAt, setStartedAt] = useState<number | null>(running.get(farm.id) ?? null)
  const [, tick] = useState(0)
  const [runs, setRuns] = useState<Run[]>([])
  const result = useMemo(() => evaluateChain(spec, market), [spec, market])

  useEffect(() => {
    if (!isSaved) return setRuns([])
    let alive = true
    const load = () =>
      window.rpl.runs
        .list({ farmId: farm.id })
        .then((r) => alive && setRuns(r))
        .catch(() => {})
    void load()
    const t = setInterval(load, 15_000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [farm.id, isSaved, sessionOpen])

  useEffect(() => {
    if (!startedAt) return
    const t = setInterval(() => tick((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [startedAt])

  const update = (patch: Partial<ChainSpec>) => setFarm(compileChain(farm, { ...spec, ...patch }, market))
  const setMeta = (patch: Partial<Farm>) => setFarm({ ...farm, ...patch })

  // média real das sessões (ações por hora)
  const real = useMemo(() => {
    let actions = 0
    let minutes = 0
    let profit = 0
    let profitMin = 0
    for (const r of runs) {
      const m = durationMinutes(r.start, r.end)
      if (m > 0) {
        profit += r.value - r.cost
        profitMin += m
        if (r.items?.actions) {
          actions += r.items.actions
          minutes += m
        }
      }
    }
    // média por hora de jogo → ações por hora de ação (descontando o tempo de processamento)
    const perGameHour = minutes > 0 ? (actions / minutes) * 60 : null
    const procPerAction = spec.perHour > 0 ? result.extraMinutes / 60 / spec.perHour : 0
    const perActionHour =
      perGameHour && 1 / perGameHour - procPerAction > 0 ? 1 / (1 / perGameHour - procPerAction) : perGameHour
    return {
      perHour: perActionHour,
      perGameHour,
      gpPerHour: profitMin > 0 ? (profit / profitMin) * 60 : null,
      count: runs.length
    }
  }, [runs, spec.perHour, result.extraMinutes])

  const elapsed = startedAt ? Math.floor((Date.now() - startedAt) / 1000) : 0
  const clock = `${Math.floor(elapsed / 3600)}:${String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`

  return (
    <div className="chain-editor">
      <div className="chain-head">
        <div className="chain-title">
          <label className="sr-only" htmlFor="farm-name">
            Nome do farm
          </label>
          <input
            id="farm-name"
            className="title-input"
            value={farm.name}
            onChange={(e) => setMeta({ name: e.target.value })}
          />
          <div className="chain-meta">
            <select
              aria-label="Categoria"
              value={farm.category}
              onChange={(e) => setMeta({ category: e.target.value as FarmCategory })}
            >
              {FARM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
            {dirty && <span className="badge gold">Alterações não salvas</span>}
          </div>
        </div>
        <div className="chain-actions">
          {startedAt ? (
            <>
              <span className="session-clock num" role="timer" aria-label="Tempo da sessão">
                {clock}
              </span>
              <Button
                icon={Square}
                onClick={() => setSessionOpen(true)}
                disabled={!isSaved}
                title={isSaved ? undefined : 'Salve o farm antes'}
              >
                Parar e registrar
              </Button>
            </>
          ) : (
            <Button
              icon={Play}
              onClick={() => {
                const t = Date.now()
                running.set(farm.id, t)
                setStartedAt(t)
              }}
              disabled={!isSaved}
              title={
                isSaved ? 'Começa o cronômetro; ao parar, você registra o que pegou' : 'Salve o farm antes'
              }
            >
              Iniciar sessão
            </Button>
          )}
          <Button variant="primary" icon={Save} onClick={() => void onSave()} disabled={!dirty && isSaved}>
            Salvar
          </Button>
          <Button variant="ghost" iconOnly icon={Copy} label="Duplicar farm" onClick={onDuplicate} />
          <Button
            variant="ghost"
            iconOnly
            icon={Download}
            label="Exportar arquivo .rplfarm"
            onClick={onExport}
            disabled={!isSaved}
          />
          <Button variant="ghost" iconOnly icon={Trash2} label="Excluir farm" onClick={onDelete} />
          <Button variant="ghost" iconOnly icon={X} label="Fechar farm" onClick={onClose} />
        </div>
      </div>

      <Segmented<'build' | 'sessions'>
        label="Seção do farm"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'build', label: 'Montar' },
          { value: 'sessions', label: `Sessões (${runs.length})` }
        ]}
      />

      {tab === 'build' ? (
        <div className="chain-grid">
          <div className="chain-main">
            <Card>
              <StepTitle n={1} title="O que você faz" />
              <div className="chain-row">
                <label className="field" style={{ flex: '2 1 220px' }}>
                  <span className="field-label">Ação</span>
                  <input
                    value={spec.action}
                    placeholder="Ex.: Matar lobo, Cortar tora de teixo"
                    onChange={(e) => update({ action: e.target.value })}
                  />
                </label>
                <NumberField
                  label="Quantas por hora"
                  value={spec.perHour}
                  onChange={(perHour) => {
                    update({
                      perHour,
                      // no modo "compro", a compra acompanha o ritmo
                      costs:
                        spec.mode === 'buy'
                          ? spec.costs.map((c, i) => (i === 0 ? { ...c, qty: perHour } : c))
                          : spec.costs
                    })
                  }}
                  width={150}
                />
                {real.perHour !== null && (
                  <p className="muted small chain-real">
                    Sua média real: <b className="num">{fmt1(real.perHour)}/h</b>
                    {real.perGameHour !== null && Math.abs(real.perGameHour - (real.perHour ?? 0)) >= 1 && (
                      <> ({fmt1(real.perGameHour)} por hora de jogo, contando o processamento)</>
                    )}{' '}
                    em {real.count} {real.count === 1 ? 'sessão' : 'sessões'} ·{' '}
                    <a
                      href="#"
                      onClick={(e) => (e.preventDefault(), update({ perHour: Math.round(real.perHour!) }))}
                    >
                      usar
                    </a>
                  </p>
                )}
              </div>
            </Card>

            <Card>
              <StepTitle n={2} title="O que cai e para onde vai" />
              <p className="muted small chain-sub">
                Cada produto pode virar dinheiro, XP ou outro item. Quantidades por ação.
              </p>
              {spec.products.map((p, i) => (
                <NodeCard
                  key={p.id}
                  node={p}
                  root
                  result={result}
                  onChange={(n) => update({ products: spec.products.map((x, j) => (j === i ? n : x)) })}
                  onRemove={
                    spec.products.length > 1
                      ? () => update({ products: spec.products.filter((_, j) => j !== i) })
                      : undefined
                  }
                />
              ))}
              <Button
                variant="ghost"
                icon={Plus}
                onClick={() => update({ products: [...spec.products, blankNode()] })}
              >
                Produto
              </Button>
            </Card>

            <Card>
              <StepTitle n={3} title="O que você gasta" />
              {spec.costs.length === 0 && (
                <p className="muted small">Nada por enquanto (poções, comida, runas…).</p>
              )}
              {spec.costs.map((c, i) => (
                <CostRow
                  key={c.id}
                  cost={c}
                  market={market}
                  onChange={(nc) => update({ costs: spec.costs.map((x, j) => (j === i ? nc : x)) })}
                  onRemove={() => update({ costs: spec.costs.filter((_, j) => j !== i) })}
                />
              ))}
              <Button
                variant="ghost"
                icon={Plus}
                onClick={() =>
                  update({
                    costs: [...spec.costs, { id: newId(), wikiName: '', label: '', qty: 1, price: '' }]
                  })
                }
              >
                Gasto
              </Button>
            </Card>

            <p className="muted small">
              Prefere fórmulas?{' '}
              <Button variant="ghost" size="sm" icon={FunctionSquare} onClick={onAdvanced}>
                Editar com fórmulas (avançado)
              </Button>
            </p>
          </div>

          <aside className="chain-side">
            <Results result={result} real={real.gpPerHour} />
          </aside>
        </div>
      ) : (
        <Sessions
          runs={runs}
          result={result}
          real={real}
          onRegister={() => setSessionOpen(true)}
          isSaved={isSaved}
        />
      )}

      <SessionDialog
        open={sessionOpen}
        onClose={(saved) => {
          setSessionOpen(false)
          if (saved) {
            running.delete(farm.id)
            setStartedAt(null)
          }
        }}
        farm={farm}
        spec={spec}
        result={result}
        startedAt={startedAt}
      />
    </div>
  )
}

function StepTitle({ n, title }: { n: number; title: string }) {
  return (
    <div className="step-title">
      <span className="step-n" aria-hidden="true">
        {n}
      </span>
      <h3>{title}</h3>
    </div>
  )
}

// ---------------- produto ----------------

function PriceField({
  wikiName,
  value,
  onChange,
  market,
  side = 'sell'
}: {
  wikiName: string
  value: string
  onChange: (v: string) => void
  market: MarketLookup
  /** Venda para o que sai do farm; compra para gastos. */
  side?: 'buy' | 'sell'
}) {
  const m = wikiName ? market(wikiName) : undefined
  const shown = m ? ((side === 'buy' ? m.buy : m.sell) ?? m.price) : null
  return (
    <label className="field chain-num" style={{ width: 130 }}>
      <span className="field-label">Preço</span>
      <input
        inputMode="decimal"
        className="num"
        value={value}
        placeholder={shown !== null ? `${side === 'buy' ? 'Compra' : 'Venda'}: ${fmt(shown)}` : 'sem preço'}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))}
      />
    </label>
  )
}

function ItemField({
  value,
  onChange,
  label = 'Item'
}: {
  value: string
  onChange: (en: string, pt: string | null) => void
  label?: string
}) {
  const { pt } = useItemNames()
  return (
    <label className="field" style={{ flex: '2 1 220px' }}>
      <span className="field-label">{label}</span>
      <WikiItemInput
        value={value}
        onChange={(v) => onChange(v, pt(v))}
        placeholder="Busque em português ou inglês"
      />
      {value && pt(value) && <span className="field-hint">{pt(value)}</span>}
    </label>
  )
}

function NodeCard({
  node,
  root,
  result,
  onChange,
  onRemove,
  depth = 0
}: {
  node: ChainNode
  root?: boolean
  result: ChainResult
  onChange: (n: ChainNode) => void
  onRemove?: () => void
  depth?: number
}) {
  const { name } = useItemNames()
  const { lookup } = useMarket()
  const r = result.nodes.get(node.id)
  const set = (patch: Partial<ChainNode>) => onChange({ ...node, ...patch })
  const [picking, setPicking] = useState(false)

  return (
    <>
      <div className={'node-card' + (depth ? ' nested' : '')}>
        <div className="chain-row">
          <ItemField
            value={node.wikiName}
            label={root ? 'Produto' : 'Vira'}
            onChange={(en, pt) => set({ wikiName: en, label: pt ?? en })}
          />
          {root && (
            <>
              <NumberField label="Por ação" value={node.qty} onChange={(qty) => set({ qty })} width={96} />
              <NumberField
                label="Chance"
                value={node.chance}
                suffix="%"
                onChange={(chance) => set({ chance: Math.min(chance, 100) })}
                width={96}
              />
            </>
          )}
          <PriceField
            wikiName={node.wikiName}
            value={node.price}
            onChange={(price) => set({ price })}
            market={lookup}
          />
          {onRemove && (
            <Button
              variant="ghost"
              iconOnly
              icon={Trash2}
              label={`Remover ${node.label || 'produto'}`}
              onClick={onRemove}
            />
          )}
        </div>

        <div className="node-dest">
          <span className="muted small num">
            {r ? `${fmt1(r.flow)} por hora` : ''}
            {r?.price != null && ` · ${fmt(r.price)} gp`}
          </span>
          <Segmented<(typeof DESTS)[number]>
            label={`Destino de ${node.label || 'produto'}`}
            value={node.dest}
            onChange={(dest) => {
              if (dest === 'process' && !node.step) setPicking(true)
              set({ dest: dest === 'process' && !node.step ? node.dest : dest })
            }}
            options={DESTS.map((d) => ({ value: d, label: DEST_LABELS[d] }))}
          />
        </div>

        {node.dest === 'xp' && (
          <div className="node-detail">
            <div className="chain-row">
              <label className="field" style={{ width: 200 }}>
                <span className="field-label">Habilidade</span>
                <select value={node.xpSkill} onChange={(e) => set({ xpSkill: e.target.value })}>
                  <option value="">Escolha…</option>
                  {RS3_SKILLS.map((s) => (
                    <option key={s.id} value={s.en}>
                      {s.pt}
                    </option>
                  ))}
                </select>
              </label>
              <NumberField
                label="XP cada"
                value={node.xpEach}
                onChange={(xpEach) => set({ xpEach })}
                width={100}
              />
              <NumberField
                label="Multiplicador"
                value={node.xpMult}
                onChange={(xpMult) => set({ xpMult })}
                suffix="×"
                width={120}
              />
            </div>
            {r && (
              <p className="muted small num" style={{ margin: 0 }}>
                <span className="good-text">+{fmt(r.flow * node.xpEach * (node.xpMult || 1))} XP/h</span>
                {r.gpPerXp !== null && (
                  <> · Custo do XP: {fmt1(r.gpPerXp)} gp por XP (o que deixa de vender)</>
                )}
              </p>
            )}
          </div>
        )}

        {node.dest === 'keep' && (
          <p className="muted small node-detail" style={{ margin: 0 }}>
            Fica guardado: não entra no lucro
            {r?.price != null && r ? ` (vale ${fmt(r.flow * r.price)} gp por hora no Mercado)` : ''}.
          </p>
        )}

        {node.dest === 'process' && node.step && (
          <ProcessEditor
            node={node}
            step={node.step}
            gain={r?.processGain ?? null}
            onChange={(step) => set({ step })}
            onRepick={() => setPicking(true)}
          />
        )}

        {picking && (
          <RecipePicker
            item={node.wikiName}
            itemName={name(node.wikiName) || node.label}
            onCancel={() => setPicking(false)}
            onPick={(step) => {
              set({ dest: 'process', step })
              setPicking(false)
            }}
          />
        )}
      </div>
      {node.dest === 'process' && node.step && (
        <>
          <div className="chain-link" aria-hidden="true">
            ↓ vira
          </div>
          <NodeCard
            node={node.step.product}
            result={result}
            depth={depth + 1}
            onChange={(product) => set({ step: { ...node.step!, product } })}
          />
        </>
      )}
    </>
  )
}

function ProcessEditor({
  node,
  step,
  gain,
  onChange,
  onRepick
}: {
  node: ChainNode
  step: ChainStep
  gain: number | null
  onChange: (s: ChainStep) => void
  onRepick: () => void
}) {
  const { lookup } = useMarket()
  const set = (patch: Partial<ChainStep>) => onChange({ ...step, ...patch })
  return (
    <div className="node-detail process">
      <div className="chain-row">
        <NumberField
          label="Entram por ação"
          value={step.input}
          onChange={(input) => set({ input: Math.max(input, 0.0001) })}
          width={130}
        />
        <NumberField
          label="Saem por ação"
          value={step.output}
          onChange={(output) => set({ output })}
          width={120}
        />
        <NumberField
          label="Acerto"
          value={step.success}
          suffix="%"
          onChange={(success) => set({ success: Math.min(success, 100) })}
          width={96}
        />
        <label className="field" style={{ width: 170 }}>
          <span className="field-label">XP em</span>
          <select value={step.skill} onChange={(e) => set({ skill: e.target.value })}>
            <option value="">Nenhuma</option>
            {RS3_SKILLS.map((s) => (
              <option key={s.id} value={s.en}>
                {s.pt}
              </option>
            ))}
          </select>
        </label>
        <NumberField
          label="XP por ação"
          value={step.xpPerAction}
          onChange={(xpPerAction) => set({ xpPerAction })}
          width={110}
        />
        <Button variant="ghost" size="sm" icon={ArrowRightLeft} onClick={onRepick}>
          Trocar
        </Button>
      </div>
      {step.extras.length > 0 && (
        <div className="extras">
          <span className="muted small">Também gasta, por ação:</span>
          {step.extras.map((e, i) => (
            <div key={e.id} className="chain-row">
              <ItemField
                value={e.wikiName}
                label="Material"
                onChange={(en, pt) =>
                  set({
                    extras: step.extras.map((x, j) => (j === i ? { ...x, wikiName: en, label: pt ?? en } : x))
                  })
                }
              />
              <NumberField
                label="Quantidade"
                value={e.qty}
                onChange={(qty) => set({ extras: step.extras.map((x, j) => (j === i ? { ...x, qty } : x)) })}
                width={110}
              />
              <PriceField
                wikiName={e.wikiName}
                value={e.price}
                market={lookup}
                side="buy"
                onChange={(price) =>
                  set({ extras: step.extras.map((x, j) => (j === i ? { ...x, price } : x)) })
                }
              />
              <Button
                variant="ghost"
                iconOnly
                icon={Trash2}
                label="Remover material"
                onClick={() => set({ extras: step.extras.filter((_, j) => j !== i) })}
              />
            </div>
          ))}
        </div>
      )}
      <Button
        variant="ghost"
        size="sm"
        icon={Plus}
        onClick={() =>
          set({ extras: [...step.extras, { id: newId(), wikiName: '', label: '', qty: 1, price: '' }] })
        }
      >
        Material extra
      </Button>
      {gain !== null && (
        <p className={'small num ' + (gain >= 0 ? 'good-text' : 'bad-text')} style={{ margin: '4px 0' }}>
          {gain >= 0
            ? `Processar rende +${fmt(gain)} gp/h a mais que vender ${node.label || 'cru'}.`
            : `Atenção: processar rende ${fmt(-gain)} gp/h a menos que vender ${node.label || 'cru'}.`}
        </p>
      )}
    </div>
  )
}

/** Escolhe em que o item vira, a partir das receitas da wiki. */
function RecipePicker({
  item,
  itemName,
  onPick,
  onCancel
}: {
  item: string
  itemName: string
  onPick: (s: ChainStep) => void
  onCancel: () => void
}) {
  const { name } = useItemNames()
  const [options, setOptions] = useState<PathNode[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!item) {
      setOptions([])
      return
    }
    window.rpl.catalog
      .discover(item, false)
      .then((dto) => {
        const d = fromDTO(dto)
        const root = d.nodes.get(d.rootId)!
        setOptions(
          root.children
            .map((id) => d.nodes.get(id)!)
            .sort((a, b) => (b.profit ?? -Infinity) - (a.profit ?? -Infinity))
        )
      })
      .catch((e) => setError((e as Error).message))
  }, [item])

  const manual = () =>
    onPick({
      recipeKey: '',
      input: 1,
      output: 1,
      success: 100,
      ticks: 0,
      skill: '',
      xpPerAction: 0,
      extras: [],
      product: blankNode()
    })

  return (
    <div className="recipe-picker" role="group" aria-label={`Em que ${itemName} vira`}>
      <b>Em que {itemName || 'o item'} vira?</b>
      {error && <p className="field-error">{error}</p>}
      {options === null ? (
        <p className="muted small">Procurando receitas…</p>
      ) : options.length === 0 ? (
        <p className="muted small">
          {item ? 'Nenhuma receita da wiki usa este item.' : 'Escolha o item primeiro.'} Você pode digitar o
          processo.
        </p>
      ) : (
        <ul className="recipe-options">
          {options.map((o) => {
            const r = o.recipe!
            const mat = r.materials.find((m) => m.name.toLowerCase() === item.toLowerCase())!
            return (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() =>
                    onPick({
                      recipeKey: r.key,
                      input: mat.qty,
                      output: r.outputQty,
                      success: 100,
                      ticks: r.ticks ?? 0,
                      skill: r.skills[0]?.name ?? '',
                      xpPerAction: r.skills[0]?.xp ?? 0,
                      extras: r.materials
                        .filter((m) => m !== mat)
                        .map((m) => ({
                          id: newId(),
                          wikiName: m.name,
                          label: name(m.name),
                          qty: m.qty,
                          price: ''
                        })),
                      product: blankNode({ wikiName: r.output, label: name(r.output) })
                    })
                  }
                >
                  <b>
                    <ItemName en={r.output} />
                  </b>
                  <span className="muted small num">
                    {fmt1(mat.qty)} → {fmt1(r.outputQty)}
                    {r.materials.length > 1 &&
                      ` · + ${r.materials
                        .filter((m) => m !== mat)
                        .map((m) => name(m.name))
                        .join(', ')}`}
                    {r.skills[0] && ` · nível ${r.skills[0].level}`}
                  </span>
                  <span className="num">
                    {o.profit !== null ? `${fmt(o.profit)} por unidade` : 'sem preço'}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <div className="chain-row">
        <Button variant="ghost" size="sm" onClick={manual}>
          Digitar o processo
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}

function CostRow({
  cost,
  market,
  onChange,
  onRemove
}: {
  cost: ChainCost
  market: MarketLookup
  onChange: (c: ChainCost) => void
  onRemove: () => void
}) {
  return (
    <div className="chain-row cost-row">
      <ItemField
        value={cost.wikiName}
        label="Item"
        onChange={(en, pt) => onChange({ ...cost, wikiName: en, label: pt ?? en })}
      />
      <NumberField
        label="Por hora"
        value={cost.qty}
        onChange={(qty) => onChange({ ...cost, qty })}
        width={110}
      />
      <PriceField
        wikiName={cost.wikiName}
        value={cost.price}
        market={market}
        side="buy"
        onChange={(price) => onChange({ ...cost, price })}
      />
      <Button variant="ghost" iconOnly icon={Trash2} label="Remover gasto" onClick={onRemove} />
    </div>
  )
}

// ---------------- resultado ----------------

function Results({ result, real }: { result: ChainResult; real: number | null }) {
  const diff = result.sellAll - result.gpPerHour
  const xpTotal = result.xp.reduce((a, b) => a + b.perHour, 0)
  const skill = (en: string) => RS3_SKILLS.find((s) => s.en.toLowerCase() === en.toLowerCase())?.pt ?? en
  return (
    <>
      <Card title="Resultado por hora">
        <div className="plan main">
          <span className="plan-label">SEU PLANO</span>
          <span className="plan-value num">{gp(result.gpPerHour)} gp/h</span>
          <span className="muted small num">
            {result.xp.length
              ? result.xp.map((x) => `${skill(x.skill)} ${fmt(x.perHour)} XP`).join(' · ')
              : 'Sem XP'}
          </span>
          {real !== null && (
            <span className="small num">
              Real nas suas sessões: <b>{gp(real)} gp/h</b>
            </span>
          )}
        </div>
        {Math.abs(diff) >= 1 && (
          <div className="plan">
            <span className="plan-label">VENDER TUDO</span>
            <span className="plan-value small-v num">{gp(result.sellAll)} gp/h</span>
            <span className="muted small">Sem XP</span>
          </div>
        )}
        {diff >= 1 && xpTotal > 0 && (
          <p className="small num" style={{ margin: '8px 0 0' }}>
            Seu plano troca <b>{gp(diff)} gp/h</b> por <b>{fmt(xpTotal)} XP/h</b> ({fmt1(diff / xpTotal)} gp
            por XP).
          </p>
        )}
        {diff <= -1 && (
          <p className="small good-text num" style={{ margin: '8px 0 0' }}>
            Seu plano rende {gp(-diff)} gp/h a mais que vender tudo cru.
          </p>
        )}
        {result.extraMinutes > 0.05 && (
          <p className="muted small num" style={{ margin: '8px 0 0' }}>
            Inclui {fmt1(result.extraMinutes)} min de processamento por hora de ação.
          </p>
        )}
        {result.missing.length > 0 && (
          <p className="field-error small" style={{ margin: '8px 0 0' }}>
            Sem preço: {result.missing.join(', ')}. Preencha o preço ou aguarde o Mercado.
          </p>
        )}
      </Card>
      <Card title="Como foi calculado">
        {result.lines.length === 0 ? (
          <p className="muted small">Adicione produtos para ver as contas.</p>
        ) : (
          <ul className="calc-lines num">
            {result.lines.map((l, i) => (
              <li key={i}>{l.text}</li>
            ))}
            <li>
              <b>Total por hora de ação: {fmt(result.gpPerActionHour)} gp</b>
            </li>
          </ul>
        )}
        <p className="muted small" style={{ marginBottom: 0 }}>
          Preços reais do Mercado (modo escolhido no Descobrir): venda para o que sai, compra para os gastos,
          já sem a taxa de 2%.
        </p>
      </Card>
    </>
  )
}

function Sessions({
  runs,
  result,
  real,
  onRegister,
  isSaved
}: {
  runs: Run[]
  result: ChainResult
  real: { perHour: number | null; perGameHour: number | null; gpPerHour: number | null; count: number }
  onRegister: () => void
  isSaved: boolean
}) {
  return (
    <Card
      title="Sessões deste farm"
      actions={
        <Button icon={Plus} onClick={onRegister} disabled={!isSaved}>
          Registrar sessão
        </Button>
      }
    >
      {!isSaved ? (
        <p className="muted">Salve o farm para registrar sessões.</p>
      ) : runs.length === 0 ? (
        <p className="muted">
          Nenhuma sessão ainda. Use <b>Iniciar sessão</b> quando for jogar: ao parar, você diz o que pegou e o
          app compara com o estimado.
        </p>
      ) : (
        <>
          <p className="num">
            Estimado: <b>{gp(result.gpPerHour)} gp/h</b> · Real:{' '}
            <b>{real.gpPerHour !== null ? gp(real.gpPerHour) : '—'} gp/h</b>
            {real.perGameHour !== null && <> · Média de {fmt1(real.perGameHour)} ações por hora de jogo</>}
          </p>
          <div className="table-wrap">
            <table className="data num">
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col">Duração</th>
                  <th scope="col">Ações</th>
                  <th scope="col">Lucro</th>
                  <th scope="col">GP/h</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => {
                  const m = durationMinutes(r.start, r.end)
                  const profit = r.value - r.cost
                  return (
                    <tr key={r.id}>
                      <td>{brDate(r.date)}</td>
                      <td>{m ? `${Math.floor(m / 60)} h ${m % 60} min` : '—'}</td>
                      <td>{r.items?.actions ?? r.qty ?? '—'}</td>
                      <td>{fmt(profit)}</td>
                      <td>{m ? gp((profit / m) * 60) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  )
}
