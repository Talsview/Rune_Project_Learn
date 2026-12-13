// Assistente: conversa com a IA (OpenRouter, chave do próprio usuário), recomendações calculadas
// pelo app a partir dos guias da wiki (funciona sem IA) e o perfil do jogador.
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Bot,
  Compass,
  ExternalLink,
  FilePlus2,
  MessageSquarePlus,
  Paperclip,
  Search,
  Send,
  Square,
  UserRound,
  X
} from 'lucide-react'
import {
  RS3_SKILLS,
  filledLevels,
  skillPt,
  splitReply,
  type PlayerProfile,
  type Recommendation
} from '@shared/assistant'
import { mmgToFarm } from '@shared/mmg'
import { wikiPageUrl, type GuideStatus } from '@shared/market'
import { Button, Card, EmptyState, Segmented } from '@renderer/components/ui'
import { FarmProposal, KeySetup, Markdown, usageText } from '@renderer/components/AssistantParts'
import { useToast } from '@renderer/components/Toast'
import { useAssistant, type UiMessage } from '@renderer/lib/assistant'
import { useSettings } from '@renderer/lib/settings'
import { useFarms } from '@renderer/lib/farms'
import { openFarmDraft } from './Farms'
import { gp } from '@renderer/lib/format'

type Tab = 'chat' | 'recs' | 'profile'

export function Assistente() {
  const { settings } = useSettings()
  const aiOn = settings.assistant.provider !== 'none'
  const [tab, setTab] = useState<Tab>(aiOn ? 'chat' : 'recs')
  return (
    <div className="page assistant-page">
      <div className="toolbar">
        <Segmented<Tab>
          label="Seção do assistente"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'chat', label: 'Conversa', icon: Bot },
            { value: 'recs', label: 'Recomendações', icon: Compass },
            { value: 'profile', label: 'Meu perfil', icon: UserRound }
          ]}
        />
      </div>
      {tab === 'chat' && <Chat />}
      {tab === 'recs' && <Recommendations onProfile={() => setTab('profile')} />}
      {tab === 'profile' && <Profile />}
    </div>
  )
}

// ---------------- conversa ----------------

const SUGGESTIONS = [
  'Qual o melhor jeito de ganhar dinheiro com os meus níveis?',
  'Monte um farm de lobos: mato uns 120 por hora e vendo os ossos e as peles.',
  'Explique as fórmulas do farm anexado e veja se tem algo errado.',
  'O que devo upar primeiro para ganhar mais dinheiro?'
]

function Chat() {
  const { settings } = useSettings()
  const { farms } = useFarms()
  const { messages, busy, send, cancel, reset, key, usage, attachedId, setAttachedId } = useAssistant()
  const [text, setText] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const attached = farms.find((f) => f.id === attachedId) ?? null
  const lastModel = [...messages].reverse().find((m) => m.model)?.model ?? ''

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  if (settings.assistant.provider === 'none')
    return (
      <Card>
        <EmptyState
          icon={Bot}
          title="Assistente com IA desligado"
          action={
            <Button variant="primary" onClick={() => (location.hash = 'configuracoes')}>
              Abrir Configurações
            </Button>
          }
        >
          Você escolheu usar o app sem IA. As <b>Recomendações</b> continuam funcionando. Para conversar com a
          IA, escolha o OpenRouter em Configurações → Assistente.
        </EmptyState>
      </Card>
    )

  if (key && !key.hasKey)
    return (
      <Card title="Conecte o assistente (grátis)">
        <p className="muted" style={{ marginTop: 0 }}>
          O assistente usa modelos de IA gratuitos do OpenRouter, com uma chave sua. Cada pessoa tem o próprio
          limite (50 perguntas por dia no plano grátis) e nada passa pelo criador do app.
        </p>
        <KeySetup />
        <p className="muted small" style={{ marginBottom: 0 }}>
          Privacidade: ao perguntar, sua pergunta, seu perfil e um resumo dos seus farms e registros vão para
          o OpenRouter e para o provedor do modelo. Alguns provedores de modelos gratuitos podem guardar as
          conversas. Você pode desligar o envio dos registros em Configurações.
        </p>
      </Card>
    )

  const submit = () => {
    if (!text.trim() || busy) return
    void send(text)
    setText('')
    inputRef.current?.focus()
  }

  return (
    <div className="chat">
      <div className="chat-log" ref={listRef} aria-live="polite" aria-busy={busy}>
        {messages.length === 0 && (
          <div className="chat-empty">
            <Bot size={30} aria-hidden="true" />
            <b>Pergunte sobre dinheiro, leveling ou peça um farm pronto.</b>
            <span className="muted small">
              O assistente usa os guias da RuneScape Wiki, seus níveis, seus farms e seus registros.
            </span>
            <div className="chat-sugs">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="sug" onClick={() => void send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => (
          <Message key={m.id} m={m} attached={attached} />
        ))}
        {busy && (
          <div className="msg ai thinking" role="status">
            <span className="spin" aria-hidden="true" /> Pensando… (modelos gratuitos podem levar até um
            minuto)
          </div>
        )}
      </div>

      <div className="chat-input">
        {attached && (
          <span className="chip attached">
            <Paperclip size={14} aria-hidden="true" /> {attached.name}
            <button type="button" aria-label="Tirar o farm anexado" onClick={() => setAttachedId(null)}>
              <X size={14} aria-hidden="true" />
            </button>
          </span>
        )}
        <label className="sr-only" htmlFor="chat-text">
          Sua pergunta
        </label>
        <textarea
          id="chat-text"
          ref={inputRef}
          rows={2}
          value={text}
          placeholder="Escreva sua pergunta… (Enter envia, Shift+Enter quebra a linha)"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
        />
        <div className="chat-actions">
          <label className="attach">
            <Paperclip size={16} aria-hidden="true" />
            <span className="sr-only">Anexar um farm à pergunta</span>
            <select
              value={attachedId ?? ''}
              onChange={(e) => setAttachedId(e.target.value || null)}
              aria-label="Anexar um farm à pergunta"
            >
              <option value="">Anexar farm…</option>
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <span className="muted small chat-usage">
            {(settings.assistant.model || lastModel || 'modelo automático').replace(/:free$/, ' (grátis)')}
            {usageText(usage) && ` · ${usageText(usage)}`}
          </span>
          <Button
            variant="ghost"
            icon={MessageSquarePlus}
            onClick={reset}
            disabled={busy || !messages.length}
          >
            Nova conversa
          </Button>
          {busy ? (
            <Button icon={Square} onClick={cancel}>
              Cancelar
            </Button>
          ) : (
            <Button variant="primary" icon={Send} onClick={submit} disabled={!text.trim()}>
              Enviar
            </Button>
          )}
        </div>
        <p className="muted small chat-note">
          A IA pode errar. Confira os números no farm antes de investir.
        </p>
      </div>
    </div>
  )
}

function Message({ m, attached }: { m: UiMessage; attached: import('@shared/farms').Farm | null }) {
  const parts = useMemo(() => (m.role === 'assistant' && !m.error ? splitReply(m.content) : null), [m])
  if (m.role === 'user')
    return (
      <div className="msg user">
        <p>{m.content}</p>
      </div>
    )
  if (m.error)
    return (
      <div className="msg ai err" role="alert">
        <p>{m.content}</p>
      </div>
    )
  return (
    <div className="msg ai">
      {parts!.map((p, i) =>
        p.type === 'text' ? (
          <Markdown key={i} text={p.text} />
        ) : p.error ? (
          <p key={i} className="proposal-warn">
            {p.error}
          </p>
        ) : (
          <FarmProposal
            key={i}
            raw={p.raw}
            question={m.question ?? ''}
            model={m.model ?? ''}
            attached={attached}
          />
        )
      )}
      {(m.model || m.guides?.length) && (
        <details className="msg-meta">
          <summary>
            {m.model?.replace(/:free$/, ' (grátis)')}
            {m.guides?.length ? ` · ${m.guides.length} guias da wiki consultados` : ''}
          </summary>
          <p className="muted small">{m.guides?.join(' · ')}</p>
        </details>
      )}
    </div>
  )
}

// ---------------- recomendações (sem IA) ----------------

function Recommendations({ onProfile }: { onProfile: () => void }) {
  const toast = useToast()
  const { settings } = useSettings()
  const [status, setStatus] = useState<GuideStatus | null>(null)
  const [q, setQ] = useState('')
  const [onlyEligible, setOnlyEligible] = useState(true)
  const [list, setList] = useState<Recommendation[]>([])
  const levels = filledLevels(settings.profile)

  useEffect(() => {
    const load = () =>
      window.rpl.guides
        .status()
        .then(setStatus)
        .catch(() => {})
    void load()
    return window.rpl.guides.onUpdated(() => void load())
  }, [])

  useEffect(() => {
    if (!status?.count) return
    const t = setTimeout(
      () =>
        void window.rpl.assistant
          .recommend({ query: q, onlyEligible: onlyEligible && levels > 0 })
          .then(setList)
          .catch(() => {}),
      150
    )
    return () => clearTimeout(t)
  }, [q, onlyEligible, status?.count, settings.profile, levels])

  const sync = async () => {
    const s = await window.rpl.guides.sync()
    setStatus(s)
    if (s.error) toast('Não consegui baixar os guias: ' + s.error, { type: 'err', timeout: 9000 })
  }

  const toFarm = async (r: Recommendation) => {
    try {
      const farm = mmgToFarm(await window.rpl.guides.get(r.guide.key))
      if (!openFarmDraft(farm, false))
        toast('Você tem alterações não salvas no editor de farms. Salve ou descarte antes.', { type: 'err' })
    } catch (e) {
      toast((e as Error).message, { type: 'err' })
    }
  }

  if (status && !status.count)
    return (
      <Card>
        <EmptyState
          icon={BookOpen}
          title="Baixe os guias da RuneScape Wiki"
          action={
            <Button variant="primary" icon={BookOpen} onClick={sync} disabled={status.running}>
              {status.running ? 'Baixando…' : 'Baixar guias'}
            </Button>
          }
        >
          As recomendações vêm dos guias de dinheiro da wiki, cruzados com os seus níveis. Funciona sem IA e
          sem chave.
        </EmptyState>
      </Card>
    )

  return (
    <Card>
      <div className="recs-toolbar">
        <div className="search-box">
          <Search size={16} aria-hidden="true" />
          <input
            aria-label="Filtrar recomendações"
            placeholder="Filtrar: ervas, dragões, mineração, boss…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <label className="check-field" style={{ marginTop: 0 }}>
          <input
            type="checkbox"
            checked={onlyEligible}
            disabled={levels === 0}
            onChange={(e) => setOnlyEligible(e.target.checked)}
          />
          Só o que eu já posso fazer
        </label>
      </div>
      {levels === 0 && (
        <p className="muted small">
          Preencha seus níveis em{' '}
          <a href="#" onClick={(e) => (e.preventDefault(), onProfile())}>
            Meu perfil
          </a>{' '}
          para ver só o que você já consegue fazer.
        </p>
      )}
      {list.length === 0 ? (
        <p className="muted">Nada encontrado com esse filtro.</p>
      ) : (
        <ul className="recs">
          {list.map((r) => (
            <li key={r.guide.key} className="rec">
              <div className="rec-main">
                <b>
                  {r.guide.activity}
                  {r.guide.version && <span className="muted"> · {r.guide.version}</span>}
                </b>
                <span className="muted small">
                  {r.guide.category || 'Sem categoria'} · intensidade {r.guide.intensity || '?'} ·{' '}
                  {r.guide.members ? 'membros' : 'grátis'}
                </span>
                {r.guide.reqs.length > 0 && (
                  <span className="chips">
                    {r.guide.reqs.map((x) => {
                      const miss = r.missing.find((mm) => mm.skill === x.skill)
                      const unk = r.unknown.includes(x.skill)
                      return (
                        <span key={x.skill} className={'chip req ' + (miss ? 'miss' : unk ? 'unk' : 'ok')}>
                          {miss ? '✗' : unk ? '?' : '✓'} {x.level} {skillPt(x.skill)}
                          {miss && ` (você: ${miss.have})`}
                        </span>
                      )
                    })}
                  </span>
                )}
              </div>
              <div className="rec-value">
                <b className="num">{r.guide.value !== null ? gp(r.guide.value) : '—'}</b>
                <span className="muted small">{r.guide.recurring ? 'por execução' : 'por hora'}</span>
              </div>
              <div className="rec-actions">
                <Button size="sm" icon={FilePlus2} onClick={() => void toFarm(r)}>
                  Criar farm
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  iconOnly
                  icon={ExternalLink}
                  label="Abrir o guia na RuneScape Wiki"
                  onClick={() => void window.rpl.openLink(wikiPageUrl(r.guide.key))}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="muted small" style={{ marginBottom: 0 }}>
        Lucros calculados pela RuneScape Wiki (licença Creative Commons). Ao criar o farm, o app recalcula com
        os preços atuais do Mercado.
      </p>
    </Card>
  )
}

// ---------------- perfil ----------------

function Profile() {
  const { settings, update } = useSettings()
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(settings.profile.levels).map(([k, v]) => [k, String(v)]))
  )

  const commit = (next: Record<string, string>, members = settings.profile.members) => {
    const levels: PlayerProfile['levels'] = {}
    for (const s of RS3_SKILLS) {
      const v = Math.floor(Number(next[s.id]))
      if (next[s.id] && Number.isFinite(v) && v >= 1) levels[s.id] = Math.min(v, s.max)
    }
    void update({ profile: { members, levels } })
  }

  const total = RS3_SKILLS.reduce((sum, s) => sum + (settings.profile.levels[s.id] ?? 0), 0)

  return (
    <Card title="Meu perfil">
      <div className="settings-row">
        <div>
          <b>Tipo de conta</b>
          <p className="muted small" style={{ margin: 0 }}>
            Contas grátis só recebem métodos para não membros.
          </p>
        </div>
        <Segmented<'m' | 'f'>
          label="Tipo de conta"
          value={settings.profile.members ? 'm' : 'f'}
          onChange={(v) => commit(draft, v === 'm')}
          options={[
            { value: 'm', label: 'Membro' },
            { value: 'f', label: 'Grátis' }
          ]}
        />
      </div>
      <p className="muted small">
        Digite seus níveis (deixe em branco o que não quiser informar). Eles ficam só no seu computador e
        ajudam as recomendações e a IA. Nível total informado: <b className="num">{total}</b>.
      </p>
      <div className="skills-grid">
        {RS3_SKILLS.map((s) => (
          <label key={s.id} className="skill-field">
            <span>{s.pt}</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={s.max}
              value={draft[s.id] ?? ''}
              placeholder="—"
              onChange={(e) => setDraft((d) => ({ ...d, [s.id]: e.target.value }))}
              onBlur={() => commit(draft)}
            />
          </label>
        ))}
      </div>
    </Card>
  )
}
