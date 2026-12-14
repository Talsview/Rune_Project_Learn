// Descobrir o que vale a pena.
// 1) Por habilidade (em grupos: produção, coleta, suporte, combate): os guias da wiki que o seu nível
//    permite, recalculados com os preços de agora, e os itens base que você consegue processar.
// 2) Por item: todas as opções a partir dele, com quem limita a velocidade (receita, limite de compra, mercado).
// 3) O caminho escolhido etapa por etapa, e "Criar farm com este caminho".
import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FilePlus2,
  Hammer,
  Languages,
  Lightbulb,
  RefreshCw,
  Sprout,
  Users,
  XCircle
} from 'lucide-react'
import {
  LIMITER_LABELS,
  bestNode,
  fromDTO,
  pathTo,
  rankOptions,
  verdicts,
  type DiscoveryDTO,
  type ItemHit,
  type PathNode,
  type SkillPick
} from '@shared/recipes'
import {
  SKILL_GROUPS,
  planInsight,
  skillGroup,
  skillId,
  type PlanOption,
  type PlannedGuide,
  type SkillPlan
} from '@shared/skillplan'
import { mmgToFarm } from '@shared/mmg'
import { parseSkillReqs } from '@shared/assistant'
import { wikiPageUrl } from '@shared/market'
import { chainFromPath, newChainFarm } from '@shared/chain'
import { RS3_SKILLS } from '@shared/assistant'
import type { Farm } from '@shared/farms'
import type { PriceMode } from '@shared/market'
import type { CatalogStatus } from '@shared/types'
import { Button, Card, Segmented } from './ui'
import { ItemSearch } from './ItemSearch'
import { useItemNames } from '@renderer/lib/items'
import { useMarket, timeAgo } from '@renderer/lib/market'
import { useSettings } from '@renderer/lib/settings'
import { useToast } from './Toast'

const fmt = (n: number | null | undefined): string =>
  n === null || n === undefined || !Number.isFinite(n) ? '—' : Math.round(n).toLocaleString('pt-BR')
const fmt1 = (n: number): string => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const short = (n: number | null | undefined): string => {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  const a = Math.abs(n)
  if (a >= 1e6) return (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'M'
  if (a >= 1e4) return (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'K'
  return fmt(n)
}
const signed = (n: number | null): string => (n === null ? '—' : (n > 0 ? '+' : '') + fmt(n))
const secs = (s: number | null): string =>
  s === null ? 'desconhecido' : s <= 0 ? '—' : s < 60 ? `${fmt1(s)} s` : `${fmt1(s / 60)} min`
const skillInfo = (en: string) => RS3_SKILLS.find((s) => s.en.toLowerCase() === en.toLowerCase())
const totalXp = (n: PathNode): number => Object.values(n.xp).reduce((a, b) => a + b, 0)

type View =
  | { kind: 'skill' }
  | { kind: 'item'; start: string; select?: string; from: 'skill' | 'search'; skill?: string; buy?: boolean }

export function Discover({
  onOpen,
  onBlank,
  mine = []
}: {
  onOpen: (farm: Farm) => void
  onBlank: () => void
  mine?: MyFarm[]
}) {
  const { settings, update } = useSettings()
  const [view, setView] = useState<View>({ kind: 'skill' })
  const [buy, setBuy] = useState(true)
  const [status, setStatus] = useState<CatalogStatus | null>(null)

  useEffect(() => {
    const load = () =>
      window.rpl.catalog
        .status()
        .then(setStatus)
        .catch(() => {})
    void load()
    return window.rpl.catalog.onUpdated(() => void load())
  }, [])

  const recipesMissing = status && !status.recipes.count

  return (
    <div className="discover">
      <div className="discover-head">
        <div>
          <h2>Descobrir o que vale a pena</h2>
          <p className="muted">
            Escolha a habilidade ou procure um item. O app mostra o que você consegue fazer, que vende e que
            rende mais por hora.
          </p>
        </div>
        <div className="discover-head-actions">
          <div className="discover-search-top">
            <ItemSearch
              label="Procurar item"
              value=""
              placeholder="Procurar item (português ou inglês)"
              onPick={(h: ItemHit) => setView({ kind: 'item', start: h.en, from: 'search' })}
            />
          </div>
          <Button icon={Hammer} onClick={onBlank}>
            Montar do zero
          </Button>
        </div>
      </div>

      <div className="discover-controls">
        <label className="ctl">
          <span className="field-label">Preço</span>
          <Segmented<PriceMode>
            label="Preço usado nas contas"
            value={settings.priceMode}
            onChange={(priceMode) => void update({ priceMode })}
            options={[
              { value: 'fast', label: 'Rápido' },
              { value: 'patient', label: 'Paciente' }
            ]}
          />
        </label>
        <label className="ctl">
          <span className="field-label">Item base</span>
          <Segmented<'buy' | 'collect'>
            label="Como você consegue o item base"
            value={buy ? 'buy' : 'collect'}
            onChange={(v) => setBuy(v === 'buy')}
            options={[
              { value: 'buy', label: 'Eu compro' },
              { value: 'collect', label: 'Eu coleto' }
            ]}
          />
        </label>
        <p className="muted small" style={{ margin: 0, flex: '1 1 260px' }}>
          {settings.priceMode === 'fast'
            ? 'Rápido: compra pelo preço de compra imediata e vende pelo de venda imediata.'
            : 'Paciente: compra barato e vende caro, esperando as ofertas fecharem.'}{' '}
          Já sem a taxa de 2%.
        </p>
      </div>

      {recipesMissing && (
        <Card>
          <div className="discover-status" role="status">
            <BookOpen size={20} aria-hidden="true" />
            <div>
              <b>
                {status.recipes.running
                  ? 'Baixando as receitas da RuneScape Wiki…'
                  : 'As receitas da RuneScape Wiki ainda não foram baixadas.'}
              </b>
              <p className="muted small" style={{ margin: 0 }}>
                É uma vez só (e uma atualização por semana). Com elas o app sabe em que cada item pode virar.
                {status.recipes.error && (
                  <span className="field-error"> Último erro: {status.recipes.error}</span>
                )}
              </p>
            </div>
            <Button
              icon={RefreshCw}
              disabled={status.recipes.running}
              onClick={() => void window.rpl.catalog.syncRecipes().then(setStatus)}
            >
              {status.recipes.running ? 'Baixando…' : 'Baixar agora'}
            </Button>
          </div>
        </Card>
      )}

      {status && !recipesMissing && status.names.count < 1000 && (
        <Card>
          <div className="discover-status" role="status">
            <Languages size={20} aria-hidden="true" />
            <div>
              <b>
                {status.names.running
                  ? 'Baixando os nomes em português da RuneScape Wiki…'
                  : 'Os nomes em português ainda não foram baixados: os itens aparecem em inglês.'}
              </b>
              <p className="muted small" style={{ margin: 0 }}>
                Vêm da tabela de traduções da wiki (cada item em inglês ligado ao nome do jogo em português).
                Leva alguns segundos.
                {status.names.error && (
                  <span className="field-error"> Último erro: {status.names.error}</span>
                )}
              </p>
            </div>
            <Button
              icon={RefreshCw}
              disabled={status.names.running}
              onClick={() => void window.rpl.catalog.syncNames().then(setStatus)}
            >
              {status.names.running ? 'Baixando…' : 'Baixar agora'}
            </Button>
          </div>
        </Card>
      )}

      {view.kind === 'skill' ? (
        <SkillView
          buy={buy}
          ready={!!status?.recipes.count}
          mine={mine}
          onOpen={onOpen}
          onPick={(p) => {
            if (p.buy !== undefined) setBuy(p.buy)
            setView({ kind: 'item', from: 'skill', ...p })
          }}
        />
      ) : (
        <ItemView
          key={view.start + (view.buy ?? buy) + settings.priceMode}
          start={view.start}
          select={view.select}
          skill={view.skill}
          buy={view.buy ?? buy}
          backLabel={view.from === 'skill' ? 'Voltar para a habilidade' : 'Voltar'}
          onBack={() => setView({ kind: 'skill' })}
          onOpen={onOpen}
        />
      )}
    </div>
  )
}

// ---------------- por habilidade ----------------

let lastSkill = ''

/** Um farm do usuário, com o lucro por hora já calculado (para comparar com as sugestões). */
export interface MyFarm {
  farm: Farm
  gpPerHour: number | null
  /** Abre o farm salvo. */
  open: () => void
}

const EFFORT_PT: Record<string, string> = { low: 'Baixo', moderate: 'Moderado', high: 'Alto' }
const pct = (x: number) => Math.round(x * 100) + '%'

function SkillView({
  buy,
  ready,
  mine,
  onPick,
  onOpen
}: {
  buy: boolean
  ready: boolean
  mine: MyFarm[]
  onPick: (p: { start: string; select?: string; skill?: string; buy?: boolean }) => void
  onOpen: (farm: Farm) => void
}) {
  const { settings } = useSettings()
  const { name, alt } = useItemNames()
  const toast = useToast()
  const [skills, setSkills] = useState<{ skill: string; recipes: number }[]>([])
  const [skill, setSkill] = useState(lastSkill)
  const [plan, setPlan] = useState<SkillPlan | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [syncing, setSyncing] = useState(false)
  const levels = settings.profile.levels

  useEffect(() => {
    if (!ready) return
    window.rpl.catalog
      .skills()
      .then((list) => {
        setSkills(list)
        if (!lastSkill && list.length) {
          // começa pela habilidade de produção ou coleta em que o jogador tem o maior nível
          const usable = list.filter((s) => {
            const si = skillInfo(s.skill)
            return si && skillGroup(si.id) !== 'combate' && (settings.profile.members || !si.members)
          })
          const withLevel = usable
            .map((s) => ({ s: s.skill, lv: levels[skillInfo(s.skill)?.id ?? ''] ?? 0 }))
            .sort((a, b) => b.lv - a.lv)
          lastSkill = withLevel[0]?.lv ? withLevel[0].s : (usable[0]?.skill ?? '')
          setSkill(lastSkill)
        }
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  const [guidesTick, setGuidesTick] = useState(0)
  useEffect(() => window.rpl.guides.onUpdated(() => setGuidesTick((t) => t + 1)), [])

  useEffect(() => {
    if (!skill) return
    lastSkill = skill
    setLoading(true)
    setError('')
    window.rpl.catalog
      .bySkill(skill, buy)
      .then(setPlan)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [skill, buy, settings.priceMode, settings.profile, guidesTick])

  const info = skillInfo(skill)
  const myLevel = info ? levels[info.id] : undefined
  const group = info ? skillGroup(info.id) : 'producao'
  const recipes = plan?.recipes ?? null

  // seus farms que treinam esta habilidade
  const myFarms = useMemo(() => {
    if (!info) return []
    const products = new Set(plan?.products ?? [])
    return mine.filter(
      (m) =>
        m.gpPerHour !== null &&
        (m.farm.xp.some((x) => skillId(x.skill) === info.id) ||
          parseSkillReqs(m.farm.requirements).some((r) => r.skill === info.id) ||
          m.farm.items.some((i) => i.direction === 'out' && products.has(i.wikiName.toLowerCase())))
    )
  }, [mine, info, plan])

  const insight = useMemo(() => {
    if (!plan || !info) return null
    const opts: PlanOption[] = [
      ...plan.guides
        .filter((g) => !g.illiquid.length)
        .map((g) => ({
          kind: 'guide' as const,
          id: g.key,
          title: g.activity + (g.version ? ` (${g.version})` : ''),
          gpPerHour: g.gpPerHour,
          level: g.levelBySkill[info.id] ?? 0,
          effort: g.effort
        })),
      ...(recipes?.rows ?? []).map((r) => ({
        kind: 'recipe' as const,
        id: r.start,
        title: `${name(r.start)} → ${name(r.steps[r.steps.length - 1])}`,
        gpPerHour: r.gpPerHour ?? 0,
        level: r.level,
        effort: null
      })),
      ...myFarms.map((m) => ({
        kind: 'farm' as const,
        id: m.farm.id,
        title: `${m.farm.name} (seu farm)`,
        gpPerHour: m.gpPerHour ?? 0,
        level: parseSkillReqs(m.farm.requirements).find((r) => r.skill === info.id)?.level ?? 0,
        effort: m.farm.intensity
      }))
    ]
    return planInsight(opts)
  }, [plan, recipes, myFarms, info, name])

  const createFromGuide = async (key: string) => {
    try {
      onOpen(mmgToFarm(await window.rpl.guides.get(key)))
      toast('Farm criado a partir do guia da wiki. Ajuste o que quiser e salve.', {
        type: 'ok',
        timeout: 7000
      })
    } catch (e) {
      toast('Não foi possível abrir o guia: ' + (e as Error).message, { type: 'err' })
    }
  }

  const syncGuides = async () => {
    setSyncing(true)
    try {
      await window.rpl.guides.sync()
    } catch (e) {
      toast('Não foi possível baixar os guias: ' + (e as Error).message, { type: 'err' })
    } finally {
      setSyncing(false)
    }
  }

  const reqLabel = (r: { skill: string; level: number }) =>
    r.skill === 'combat'
      ? `Combate ${r.level}`
      : `${skillInfo(r.skill)?.pt ?? RS3_SKILLS.find((s) => s.id === r.skill)?.pt ?? r.skill} ${r.level}`

  return (
    <>
      <Card>
        <div className="skill-head">
          <b>Habilidade</b>
          <span className="muted small">
            Níveis de <a href="#conta">Minha conta</a>
          </span>
        </div>
        {SKILL_GROUPS.map((g) => (
          <div key={g.id} className="skill-group">
            <div className="skill-group-head">
              <b>{g.label}</b>
              <span className="muted small">{g.hint}</span>
            </div>
            <div className="skill-chips" role="group" aria-label={`Habilidades de ${g.label}`}>
              {g.skills.map((id) => {
                const si = RS3_SKILLS.find((s) => s.id === id)
                if (!si) return null
                const lv = levels[si.id]
                const membersOnly = si.members && !settings.profile.members
                const count = skills.find((s) => s.skill === si.en)?.recipes ?? 0
                return (
                  <button
                    key={id}
                    type="button"
                    className={'skill-chip' + (si.en === skill ? ' on' : '')}
                    aria-pressed={si.en === skill}
                    disabled={membersOnly}
                    title={
                      membersOnly
                        ? 'Só para membros (seu perfil está como conta grátis)'
                        : count
                          ? `${count} receitas da wiki + guias de dinheiro`
                          : 'Guias de dinheiro da wiki'
                    }
                    onClick={() => setSkill(si.en)}
                  >
                    {si.pt}
                    <span className="lv num">{lv ?? '?'}</span>
                    {membersOnly && <span className="sr-only"> (só para membros)</span>}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
        {skill && myLevel === undefined && (
          <p className="muted small" style={{ marginBottom: 0 }}>
            Você não informou seu nível de {info?.pt ?? skill}: mostrando tudo. Importe ou informe em Minha
            conta para ver só o que você já consegue fazer.
          </p>
        )}
      </Card>

      {skill && (
        <Card
          title={`Melhores para você agora · ${info?.pt ?? skill}${myLevel ? ' ' + myLevel : ''}`}
          actions={
            recipes ? (
              <span className="muted small">{buy ? 'comprando o item base' : 'coletando o item base'}</span>
            ) : undefined
          }
        >
          {loading && <p className="muted">Calculando com os preços de agora…</p>}
          {error && <p className="field-error">{error}</p>}
          {plan && !loading && (
            <>
              {group === 'combate' && (
                <p className="muted small" style={{ marginTop: 0 }}>
                  Combate: por enquanto, os guias de combate da wiki que o seu nível permite. Os lugares de
                  monstros por nível (onde ir com Ataque, Força…) chegam numa próxima versão.
                </p>
              )}
              {insight?.best ? (
                <div className="verdicts" style={{ marginBottom: 'var(--s4)' }}>
                  <div className="verdict good">
                    <CheckCircle2 size={22} aria-hidden="true" />
                    <span>
                      <b>Melhor agora: {insight.best.title}</b>
                      <span className="num">
                        {short(insight.best.gpPerHour)} gp/h
                        {insight.best.level > 0 ? ` · nível ${insight.best.level}` : ''}
                        {insight.best.effort
                          ? ` · esforço ${EFFORT_PT[insight.best.effort].toLowerCase()}`
                          : ''}
                      </span>
                    </span>
                  </div>
                  {insight.easier && (
                    <div className="verdict warn">
                      <Lightbulb size={22} aria-hidden="true" />
                      <span>
                        <b>Mais fácil e quase o mesmo: {insight.easier.option.title}</b>
                        <span className="num">
                          Rende {pct(insight.easier.share)} do melhor (
                          {short(insight.easier.option.gpPerHour)} gp/h)
                          {insight.easier.option.level < insight.best.level
                            ? ` pedindo nível ${insight.easier.option.level || 'nenhum'} em vez de ${insight.best.level}`
                            : ''}
                          {insight.easier.option.effort &&
                          insight.easier.option.effort !== insight.best.effort
                            ? ` · esforço ${EFFORT_PT[insight.easier.option.effort].toLowerCase()}`
                            : ''}
                          .
                        </span>
                      </span>
                    </div>
                  )}
                  {insight.hardest && (
                    <div className="verdict neutral">
                      <AlertTriangle size={22} aria-hidden="true" />
                      <span>
                        <b>O mais difícil não é o melhor</b>
                        <span className="num">
                          {insight.hardest.option.title} pede nível {insight.hardest.option.level} e rende{' '}
                          {pct(insight.hardest.share)} do melhor ({short(insight.hardest.option.gpPerHour)}{' '}
                          gp/h).
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="muted">
                  Nada desta habilidade dá lucro e vende bem para o seu nível com os preços de agora. Veja
                  abaixo o que pede nível maior ou tem pouca procura.
                </p>
              )}

              <h3 className="section-title">
                <Users size={18} aria-hidden="true" /> O que os jogadores fazem · guias da RuneScape Wiki
              </h3>
              {plan.guidesTotal === 0 ? (
                <div className="discover-status" role="status">
                  <BookOpen size={20} aria-hidden="true" />
                  <p className="muted small" style={{ margin: 0 }}>
                    Os guias de dinheiro da wiki ainda não foram baixados. São os métodos que a comunidade
                    usa, com requisitos e lucro por hora.
                  </p>
                  <Button icon={RefreshCw} disabled={syncing} onClick={() => void syncGuides()}>
                    {syncing ? 'Baixando…' : 'Baixar guias'}
                  </Button>
                </div>
              ) : plan.guides.length === 0 ? (
                <p className="muted small">Nenhum guia desta habilidade dá lucro para o seu nível agora.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data num skill-table">
                    <thead>
                      <tr>
                        <th scope="col">Método</th>
                        <th scope="col">Lucro por hora</th>
                        <th scope="col">Esforço</th>
                        <th scope="col">Requisitos</th>
                        <th scope="col">
                          <span className="sr-only">Ações</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.guides.map((g) => (
                        <GuideRowView
                          key={g.key}
                          g={g}
                          best={insight?.best?.id === g.key}
                          easier={insight?.easier?.option.id === g.key}
                          reqLabel={reqLabel}
                          onCreate={() => void createFromGuide(g.key)}
                          onProcess={(p) => onPick({ start: p.item, select: p.product, buy: false })}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {recipes && (
                <>
                  <h3 className="section-title">
                    <Hammer size={18} aria-hidden="true" /> Pelas receitas · {buy ? 'comprar' : 'coletar'} o
                    item base e processar
                  </h3>
                  {recipes.rows.length === 0 ? (
                    <p className="muted small">
                      Nenhuma receita dá lucro e vende bem para o seu nível agora (veja abaixo as de pouca
                      procura e as que pedem nível maior).
                    </p>
                  ) : (
                    <div className="table-wrap">
                      <table className="data num skill-table">
                        <thead>
                          <tr>
                            <th scope="col">Item base → melhor produto</th>
                            <th scope="col">Lucro por hora</th>
                            <th scope="col">Liquidez</th>
                            <th scope="col">Requisito</th>
                            <th scope="col">
                              <span className="sr-only">Ação</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {recipes.rows.map((r) => (
                            <tr
                              key={r.start}
                              className={
                                insight?.best?.id === r.start
                                  ? 'row-best'
                                  : insight?.easier?.option.id === r.start
                                    ? 'row-easy'
                                    : ''
                              }
                            >
                              <td>
                                <b>{name(r.start)}</b>
                                {alt(r.start) && <span className="item-alt"> · {alt(r.start)}</span>}
                                {r.with && r.with.length > 0 && (
                                  <span className="small"> + {r.with.map(name).join(' + ')}</span>
                                )}
                                <div className="small">→ {r.steps.slice(1).map(name).join(' → ')}</div>
                              </td>
                              <td>
                                <b className="good-text gph">{short(r.gpPerHour)} gp/h</b>
                                <div className="muted small">
                                  {signed(r.profit)} por unidade
                                  {r.rate !== null && ` · ${fmt(r.rate)}/h (${LIMITER_LABELS[r.limiter]})`}
                                </div>
                              </td>
                              <td>
                                {r.volD !== null ? (
                                  <>
                                    ✓ {fmt(r.volD)}
                                    <div className="muted small">negociados por dia</div>
                                  </>
                                ) : (
                                  <span className="muted">sem dado</span>
                                )}
                              </td>
                              <td>{r.level > 0 && <span className="chip req ok">✓ Nível {r.level}</span>}</td>
                              <td style={{ textAlign: 'right' }}>
                                <Button
                                  size="sm"
                                  onClick={() =>
                                    onPick({
                                      start: r.start,
                                      select: r.steps[r.steps.length - 1],
                                      skill: r.skill
                                    })
                                  }
                                >
                                  Ver caminho
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {myFarms.length > 0 && (
                <>
                  <h3 className="section-title">
                    <Sprout size={18} aria-hidden="true" /> Seus farms nesta habilidade
                  </h3>
                  <ul className="mini-list">
                    {myFarms.map((m) => (
                      <li key={m.farm.id}>
                        <button type="button" onClick={m.open}>
                          <span>
                            <b>{m.farm.name}</b>
                            {insight?.easier?.option.id === m.farm.id && (
                              <span className="chip easy">mais fácil, quase o mesmo</span>
                            )}
                          </span>
                          <span className="num">
                            <b className="good-text">{short(m.gpPerHour)} gp/h</b>
                            {insight?.best && insight.best.id !== m.farm.id && insight.best.gpPerHour > 0 && (
                              <span className="muted small">
                                {' '}
                                · {pct((m.gpPerHour ?? 0) / insight.best.gpPerHour)} do melhor
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              <p className="muted small" style={{ marginBottom: 0 }}>
                Os guias são da RuneScape Wiki, recalculados com os preços de agora (o valor da wiki aparece
                menor, para comparar). Lucro alto não é problema: o que importa é se você tem os requisitos e
                se o mercado compra o que você faz. Não conta idas ao banco: suas sessões registradas mostram
                o tempo real.
              </p>
            </>
          )}
        </Card>
      )}

      {plan &&
        (plan.guidesLocked.length > 0 ||
          (recipes && (recipes.illiquid.length > 0 || recipes.locked.length > 0))) && (
          <div className="discover-more">
            {plan.guidesLocked.length > 0 && (
              <details className="card more-card">
                <summary>Guias que pedem nível maior · {plan.guidesLocked.length}</summary>
                <p className="muted small">Os que estão mais perto do seu nível primeiro.</p>
                <ul className="mini-list">
                  {plan.guidesLocked.map((g) => (
                    <li key={g.key}>
                      <a href={wikiPageUrl(g.pageName)} target="_blank" rel="noreferrer">
                        <span>
                          {g.activity}
                          {g.version && <span className="muted"> ({g.version})</span>}
                        </span>
                        <span className="muted small num">
                          {short(g.gpPerHour)} gp/h · falta{' '}
                          {g.check.missing.map((m) => `${reqLabel(m)} (você ${m.have})`).join(', ')}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {recipes && recipes.illiquid.length > 0 && (
              <details className="card more-card">
                <summary>Receitas com pouca liquidez · {recipes.illiquid.length}</summary>
                <p className="muted small">
                  Dariam lucro, mas o mercado negocia por dia menos do que você faria em 1 hora.
                </p>
                <MiniList
                  rows={recipes.illiquid}
                  onPick={(r) =>
                    onPick({ start: r.start, select: r.steps[r.steps.length - 1], skill: r.skill })
                  }
                  extra={(r) =>
                    r.volD === null ? 'sem dados de venda' : `${fmt(r.volD)} negociados por dia`
                  }
                />
              </details>
            )}
            {recipes && recipes.locked.length > 0 && (
              <details className="card more-card">
                <summary>Receitas que pedem nível maior · {recipes.locked.length}</summary>
                <p className="muted small">Aparecem na lista principal quando você subir de nível.</p>
                <MiniList
                  rows={recipes.locked}
                  onPick={(r) =>
                    onPick({ start: r.start, select: r.steps[r.steps.length - 1], skill: r.skill })
                  }
                  extra={(r) => `nível ${r.level}`}
                />
              </details>
            )}
          </div>
        )}
    </>
  )
}

function GuideRowView({
  g,
  best,
  easier,
  reqLabel,
  onCreate,
  onProcess
}: {
  g: PlannedGuide
  best: boolean
  easier: boolean
  reqLabel: (r: { skill: string; level: number }) => string
  onCreate: () => void
  onProcess: (p: NonNullable<PlannedGuide['process']>) => void
}) {
  const { name, alt } = useItemNames()
  const main = [...g.outputs]
    .sort((a, b) => b.perHour * (b.unit ?? 0) - a.perHour * (a.unit ?? 0))
    .slice(0, 2)
  const reqs = g.reqs.filter((r) => !r.optional)
  return (
    <tr className={best ? 'row-best' : easier ? 'row-easy' : ''}>
      <td>
        <b>{g.activity}</b>
        {g.version && <span className="muted"> ({g.version})</span>}
        {easier && <span className="chip easy">mais fácil, quase o mesmo</span>}
        {main.length > 0 && (
          <div className="small">
            Produz:{' '}
            {main.map((o, i) => (
              <span key={o.name}>
                {i > 0 && ', '}
                {name(o.name)}
                {alt(o.name) && <span className="item-alt"> · {alt(o.name)}</span>} ~{fmt(o.perHour)}/h
              </span>
            ))}
          </div>
        )}
        {g.illiquid.length > 0 && (
          <div className="small warn-text">
            Pouca procura: {g.illiquid.map(name).join(', ')} (o mercado negocia por dia menos que 1 hora sua)
          </div>
        )}
        {g.limited.length > 0 && (
          <div className="small warn-text">Limite de compra segura: {g.limited.map(name).join(', ')}</div>
        )}
        {g.process && (
          <div className="small">
            <button type="button" className="link-btn strong" onClick={() => onProcess(g.process!)}>
              Processar: {g.process.steps.slice(1).map(name).join(' → ')} · +{short(g.process.extraPerHour)}{' '}
              por hora de coleta
            </button>
          </div>
        )}
      </td>
      <td>
        <b className="good-text gph">{short(g.gpPerHour)} gp/h</b>
        {g.wikiValue !== null && <div className="muted small">wiki: {short(g.wikiValue)}</div>}
      </td>
      <td>{g.effort ? EFFORT_PT[g.effort] : '—'}</td>
      <td>
        <div className="req-chips">
          {reqs.length === 0 && <span className="muted small">nenhum</span>}
          {reqs.slice(0, 5).map((r, i) => {
            const unknown = g.check.unknown.includes(r.skill)
            return (
              <span key={r.skill + i} className={'chip req ' + (unknown ? 'unk' : 'ok')}>
                {unknown ? '?' : '✓'} {reqLabel(r)}
              </span>
            )
          })}
        </div>
        {g.otherReqs && (
          <div className="muted small clamp-2" title={g.otherReqs}>
            {g.otherReqs}
          </div>
        )}
      </td>
      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
        <Button size="sm" icon={FilePlus2} onClick={onCreate}>
          Criar farm
        </Button>{' '}
        <a
          className="btn ghost sm"
          href={wikiPageUrl(g.pageName + (g.version ? '#' + g.version : ''))}
          target="_blank"
          rel="noreferrer"
        >
          Wiki
        </a>
      </td>
    </tr>
  )
}

function MiniList({
  rows,
  onPick,
  extra
}: {
  rows: SkillPick[]
  onPick: (p: SkillPick) => void
  extra: (r: SkillPick) => string
}) {
  const { name, alt } = useItemNames()
  return (
    <ul className="mini-list">
      {rows.map((r) => (
        <li key={r.start}>
          <button type="button" onClick={() => onPick(r)}>
            <span>
              {name(r.start)} → {name(r.steps[r.steps.length - 1])}
              {alt(r.steps[r.steps.length - 1]) && (
                <span className="item-alt"> · {alt(r.steps[r.steps.length - 1])}</span>
              )}
            </span>
            <span className="muted small num">
              {signed(r.profit)} por unidade · {extra(r)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

// ---------------- por item ----------------

function ItemView({
  start,
  select,
  skill,
  buy,
  backLabel,
  onBack,
  onOpen
}: {
  start: string
  select?: string
  /** Veio de uma habilidade: mostra só as receitas dela (dá para ver todas). */
  skill?: string
  buy: boolean
  backLabel: string
  onBack: () => void
  onOpen: (farm: Farm) => void
}) {
  const toast = useToast()
  const { name, alt } = useItemNames()
  const { lookup } = useMarket()
  const [dto, setDto] = useState<DiscoveryDTO | null>(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [gather, setGather] = useState('')
  const [hours, setHours] = useState('1')
  const [onlySkill, setOnlySkill] = useState(!!skill)
  const skillName = skill ? (skillInfo(skill)?.pt ?? skill) : ''

  useEffect(() => {
    const g = parseFloat(gather.replace(',', '.'))
    const t = setTimeout(
      () =>
        window.rpl.catalog
          .discover(start, buy, {
            gatherRate: Number.isFinite(g) && g > 0 ? g : undefined,
            skill: onlySkill ? skill : undefined
          })
          .then((r) => {
            setDto(r)
            const d = fromDTO(r)
            const wanted = select
              ? [...d.nodes.values()].find((n) => n.item === select && n.id !== d.rootId)
              : null
            // sempre recomeça pelo item pedido (ou pelo melhor): os ids se repetem entre cálculos,
            // então manter a seleção antiga mostraria outro item
            setSelected(wanted?.id ?? bestNode(d)?.id ?? r.rootId)
          })
          .catch((e) => setError((e as Error).message)),
      gather ? 300 : 0
    )
    return () => clearTimeout(t)
  }, [start, buy, select, gather, onlySkill, skill])

  const d = useMemo(() => (dto ? fromDTO(dto) : null), [dto])
  const best = d ? bestNode(d) : null
  const vs = useMemo(() => (d ? verdicts(d, name) : []), [d, name])
  const ranked = useMemo(() => (d ? rankOptions(d) : []), [d])
  const path = d && selected ? pathTo(d, selected) : []
  const sel = d && selected ? d.nodes.get(selected) : null
  const root = d ? d.nodes.get(d.rootId)! : null
  const startName = name(start)
  const m = lookup(start)
  const h = parseFloat(hours.replace(',', '.'))

  const create = () => {
    if (!d || !selected || !sel) return
    const g = parseFloat(gather.replace(',', '.'))
    const rate = buy ? (sel.rate ?? undefined) : Number.isFinite(g) && g > 0 ? g : undefined
    const spec = chainFromPath(d, selected, name, rate ? Math.floor(rate) : undefined)
    const title = path.length > 1 ? `${name(sel.item)} (de ${startName})` : startName
    onOpen(newChainFarm(spec, title, lookup))
    toast('Farm criado a partir do caminho. Ajuste os números e salve.', { type: 'ok' })
  }

  const verdictText = (n: (typeof ranked)[number]) => {
    if (n.group === 'locked') return 'Pede nível maior'
    if (n.group === 'loss') return n.profit === 0 ? 'Sem lucro' : 'Dá prejuízo'
    if (n.group === 'illiquid')
      return n.volD === null ? 'Sem dados de venda' : `Pouca procura (${fmt(n.volD)}/dia)`
    if (best && n.id === best.id) return '✓ Melhor por hora'
    if (n.gpPerHour === null) return 'Tempo desconhecido'
    if (best?.gpPerHour && n.gpPerHour >= best.gpPerHour * 0.75) return 'Boa alternativa'
    return 'Rende menos por hora'
  }

  return (
    <>
      <div className="item-head">
        <div>
          <button type="button" className="link-btn" onClick={onBack}>
            <ArrowLeft size={14} aria-hidden="true" /> {backLabel}
          </button>
          <h2>
            {startName}
            {alt(start) && <span className="item-alt"> · {alt(start)}</span>}
          </h2>
          <p className="muted small num" style={{ margin: 0 }}>
            {m ? `compra ${fmt(m.buy)} · venda ${fmt(m.sell)}` : 'sem preço no Mercado'}
            {m?.limit ? ` · limite ${fmt(m.limit)} a cada 4 h` : ''}
            {m?.volD != null ? ` · ${fmt(m.volD)} negociados por dia` : ''}
            {dto?.pricesAt && ` · preços de ${timeAgo(dto.pricesAt)}`}
          </p>
        </div>
        <div className="item-head-ctl">
          {!buy && (
            <label className="field" style={{ width: 170 }}>
              <span className="field-label">Quantos você coleta por hora</span>
              <input
                inputMode="decimal"
                className="num"
                value={gather}
                placeholder="opcional"
                onChange={(e) => setGather(e.target.value)}
              />
            </label>
          )}
          <label className="field" style={{ width: 150 }}>
            <span className="field-label">Quanto tempo vai jogar</span>
            <span className="with-suffix">
              <input
                inputMode="decimal"
                className="num"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
              />
              <span className="muted small">horas</span>
            </span>
          </label>
        </div>
      </div>

      {skill && (
        <label className="check-field" style={{ marginTop: 0 }}>
          <input type="checkbox" checked={onlySkill} onChange={(e) => setOnlySkill(e.target.checked)} />
          Só receitas de {skillName} (desmarque para ver o que outras habilidades fazem com este item)
        </label>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {dto?.pricesError && (
        <p className="muted small" role="status">
          A última atualização de preços falhou ({dto.pricesError}). Usando os últimos guardados.
        </p>
      )}

      {d && root && (
        <>
          <div className="verdicts">
            {vs.map((v) => (
              <button
                key={v.kind + v.title}
                type="button"
                className={'verdict ' + v.kind}
                onClick={() => setSelected(v.nodeId)}
              >
                {v.kind === 'good' ? (
                  <CheckCircle2 size={22} aria-hidden="true" />
                ) : v.kind === 'bad' ? (
                  <XCircle size={22} aria-hidden="true" />
                ) : (
                  <AlertTriangle size={22} aria-hidden="true" />
                )}
                <span>
                  <b>{v.title}</b>
                  <span>{v.text}</span>
                </span>
              </button>
            ))}
            {sel && sel.rate !== null && Number.isFinite(h) && h > 0 && sel.profit !== null && (
              <div className="verdict neutral">
                <span>
                  <b>
                    Em {fmt1(h)} {h === 1 ? 'hora' : 'horas'} fazendo {name(sel.item)}
                  </b>
                  <span className="num">
                    {fmt(sel.rate * h)} {startName} → {fmt(sel.units * sel.rate * h)} {name(sel.item)}: lucro
                    de {short(sel.profit * sel.rate * h)}
                    {totalXp(sel) > 0 && ` e ${fmt(totalXp(sel) * sel.rate * h)} XP`}.
                  </span>
                </span>
              </div>
            )}
          </div>

          {root.children.length === 0 ? (
            <Card>
              <p style={{ margin: 0 }}>
                Nenhuma receita da wiki usa <b>{startName}</b>. O melhor é vender
                {root.profit !== null ? ` (${fmt(root.profit)} gp cada, já sem a taxa)` : ''}.
              </p>
            </Card>
          ) : (
            <Card title={`${ranked.length} opções · ranking por lucro por hora`}>
              <div className="table-wrap">
                <table className="data num options-table">
                  <thead>
                    <tr>
                      <th scope="col">Produto</th>
                      <th scope="col">Lucro por {startName}</th>
                      <th scope="col">Quantas por hora · quem limita</th>
                      <th scope="col">Lucro por hora</th>
                      <th scope="col">Veredito</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranked.slice(0, 15).map((n) => {
                      const steps = pathTo(d, n.id).slice(1, -1)
                      return (
                        <tr
                          key={n.id}
                          className={
                            (n.id === selected ? 'row-sel ' : '') + (best?.id === n.id ? 'row-best' : '')
                          }
                        >
                          <td>
                            <button
                              type="button"
                              className="link-btn strong"
                              onClick={() => setSelected(n.id)}
                            >
                              {name(n.item)}
                            </button>
                            {steps.length > 0 && (
                              <div className="muted small">
                                via {steps.map((s) => name(s.item)).join(' → ')}
                              </div>
                            )}
                          </td>
                          <td>{signed(n.profit)}</td>
                          <td>
                            {n.rate !== null ? fmt(n.rate) : '—'}
                            <div className="muted small">{LIMITER_LABELS[n.limiter]}</div>
                          </td>
                          <td>
                            <b className={n.group === 'ok' ? 'good-text' : ''}>{short(n.gpPerHour)}</b>
                          </td>
                          <td className={n.group === 'ok' ? '' : 'muted'}>{verdictText(n)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {path.length > 1 && sel && (
            <>
              <Card
                title="O caminho"
                actions={<span className="muted small">preços por unidade · venda já sem a taxa</span>}
              >
                <div className="path-flow">
                  {path.map((n, i) => {
                    const isBest = best?.id === n.id
                    const parent = n.parentId ? d.nodes.get(n.parentId) : null
                    const worse =
                      parent && n.profit !== null && parent.profit !== null && n.profit < parent.profit
                    return (
                      <div key={n.id} className="path-step-wrap">
                        {i > 0 && <ArrowRight size={18} className="path-arrow" aria-hidden="true" />}
                        <div className={'path-step' + (isBest ? ' best' : worse ? ' worse' : '')}>
                          <b>{name(n.item)}</b>
                          {alt(n.item) && <span className="item-alt">{alt(n.item)}</span>}
                          <span className="muted small">
                            {i === 0
                              ? buy
                                ? 'comprado no Mercado'
                                : 'coletado por você'
                              : `×${fmt1(n.units)}${n.extras.length ? ' · + ' + n.extras.map((e) => name(e.name)).join(', ') : ''}`}
                          </span>
                          <span className="small num">
                            {n.price !== null ? `venda ${fmt(n.price)}` : 'sem preço'}
                            {n.volD !== null ? ` · ~${fmt(n.volD)}/dia` : ' · sem dados de venda'}
                          </span>
                          <span className="path-value num">{signed(n.profit)}</span>
                          <span className="muted small">
                            {n.gpPerHour !== null ? `${short(n.gpPerHour)} gp/h` : ' '}
                            {isBest && ' · melhor'}
                          </span>
                          <span className="chips">
                            {n.recipe?.skills.map((s) => (
                              <span key={s.name} className={'chip req ' + (n.locked ? 'miss' : 'ok')}>
                                {n.locked ? '✗' : '✓'} Nível {s.level} {skillInfo(s.name)?.pt ?? s.name}
                              </span>
                            ))}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Card>

              <div className="discover-bottom">
                <Card title="Quanto rende parar em cada etapa">
                  <div className="table-wrap">
                    <table className="data num">
                      <thead>
                        <tr>
                          <th scope="col">Se você…</th>
                          <th scope="col">Lucro por {startName}</th>
                          <th scope="col">Lucro por hora</th>
                          <th scope="col">Liquidez do produto</th>
                          <th scope="col">XP</th>
                          <th scope="col">Tempo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {path.map((n, i) => (
                          <tr key={n.id} className={best?.id === n.id ? 'row-best' : undefined}>
                            <td>
                              {i === 0
                                ? `${buy ? 'Revender' : 'Vender'} ${name(n.item)}`
                                : i === path.length - 1
                                  ? `Ir até ${name(n.item)}`
                                  : `Parar em ${name(n.item)}`}
                              {best?.id === n.id && <b className="best-tag"> ✓ melhor</b>}
                            </td>
                            <td>{signed(n.profit)}</td>
                            <td>{short(n.gpPerHour)}</td>
                            <td>
                              {n.volD === null
                                ? 'sem dados'
                                : `~${fmt(n.volD)}/dia ${n.liquid ? '✓' : '(pouca)'}`}
                            </td>
                            <td>{totalXp(n) > 0 ? fmt1(totalXp(n)) : '—'}</td>
                            <td>{secs(n.seconds)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="muted small" style={{ marginBottom: 0 }}>
                    Tempo e XP das receitas da RuneScape Wiki. Não conta idas ao banco nem deslocamento:
                    registre sessões do farm para o app aprender o seu tempo real.
                  </p>
                </Card>
                <Card title="Transformar em farm">
                  <p style={{ marginTop: 0 }}>
                    Cria o farm em cadeia com todas as contas prontas
                    {sel.rate !== null && buy ? `, no ritmo de ${fmt(sel.rate)} ${startName} por hora` : ''}.
                    Depois, as sessões registradas ajustam o ritmo ao seu tempo real.
                  </p>
                  <Button variant="primary" icon={FilePlus2} onClick={create}>
                    Criar farm com este caminho
                  </Button>
                </Card>
              </div>
            </>
          )}
        </>
      )}
    </>
  )
}
