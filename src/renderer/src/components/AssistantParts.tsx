// Peças da tela do assistente: texto formatado, proposta de farm, configuração da chave e uso do dia.
import { useMemo, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  KeyRound,
  PencilLine,
  Replace
} from 'lucide-react'
import {
  PERIOD_LABELS,
  evaluateFarm,
  priceSource,
  sanitizeFarm,
  validateFarm,
  type Farm
} from '@shared/farms'
import type { KeyInfo } from '@shared/assistant'
import { Button } from './ui'
import { useToast } from './Toast'
import { useMarket } from '@renderer/lib/market'
import { notifyFarmsChanged } from '@renderer/lib/farms'
import { useSettings } from '@renderer/lib/settings'
import { openFarmDraft } from '@renderer/pages/Farms'
import { useAssistant } from '@renderer/lib/assistant'
import { gp } from '@renderer/lib/format'

// ---------------- texto (markdown simples, sem HTML) ----------------

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g
  let last = 0
  let i = 0
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push(text.slice(last, m.index))
    const tok = m[0]
    out.push(
      tok.startsWith('**') ? (
        <strong key={keyBase + i++}>{tok.slice(2, -2)}</strong>
      ) : tok.startsWith('`') ? (
        <code key={keyBase + i++}>{tok.slice(1, -1)}</code>
      ) : (
        <em key={keyBase + i++}>{tok.slice(1, -1)}</em>
      )
    )
    last = m.index! + tok.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** Mostra a resposta da IA com títulos, listas, negrito e código — sem nunca interpretar HTML. */
export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  const lines = text.replace(/\r/g, '').split('\n')
  let i = 0
  let k = 0
  while (i < lines.length) {
    const line = lines[i]
    if (line.trim().startsWith('```')) {
      const code: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i++])
      i++
      blocks.push(<pre key={k++}>{code.join('\n')}</pre>)
      continue
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d/.test(line)
      const items: string[] = []
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i]))
        items.push(lines[i++].replace(/^\s*([-*•]|\d+[.)])\s+/, ''))
      const li = items.map((t, j) => <li key={j}>{inline(t, `l${k}-${j}-`)}</li>)
      blocks.push(ordered ? <ol key={k++}>{li}</ol> : <ul key={k++}>{li}</ul>)
      continue
    }
    const h = /^#{1,4}\s+(.*)$/.exec(line)
    if (h) {
      blocks.push(<h4 key={k++}>{inline(h[1], `h${k}-`)}</h4>)
      i++
      continue
    }
    if (!line.trim()) {
      i++
      continue
    }
    const para: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*([-*•]|\d+[.)])\s+/.test(lines[i]) &&
      !/^#{1,4}\s/.test(lines[i]) &&
      !lines[i].trim().startsWith('```')
    )
      para.push(lines[i++])
    blocks.push(<p key={k++}>{inline(para.join(' '), `p${k}-`)}</p>)
  }
  return <div className="md">{blocks}</div>
}

// ---------------- farm proposto pela IA ----------------

export function FarmProposal({
  raw,
  question,
  model,
  attached
}: {
  raw: unknown
  question: string
  model: string
  attached: Farm | null
}) {
  const toast = useToast()
  const { lookup } = useMarket()
  const { settings } = useSettings()
  const [done, setDone] = useState<string | null>(null)

  const farm = useMemo(
    () => sanitizeFarm({ ...(raw as object), origin: 'ai', id: undefined }, { newId: true }),
    [raw]
  )
  const problems = useMemo(() => validateFarm(farm), [farm])
  const ev = useMemo(() => evaluateFarm(farm, lookup), [farm, lookup])
  const r = ev.results
  const noPrice = useMemo(
    () => farm.items.filter((it) => priceSource(it, lookup) === 'none').map((it) => it.label || it.wikiName),
    [farm, lookup]
  )

  const remember = (f: Farm) => {
    if (settings.assistant.saveExamples)
      void window.rpl.assistant.saveExample(question, JSON.stringify(f), model).catch(() => {})
  }

  const create = async () => {
    try {
      const saved = await window.rpl.farms.save(farm)
      notifyFarmsChanged()
      remember(saved)
      setDone(`Criado como “${saved.name}”.`)
      toast(`Farm “${saved.name}” criado.`, {
        type: 'ok',
        action: 'Desfazer',
        onAction: () =>
          void window.rpl.farms.remove(saved.id).then(() => {
            notifyFarmsChanged()
            setDone(null)
          })
      })
    } catch (e) {
      toast('Não consegui salvar: ' + (e as Error).message, { type: 'err' })
    }
  }

  const replace = async () => {
    if (!attached) return
    const previous = attached
    try {
      const saved = await window.rpl.farms.save({ ...farm, id: previous.id, createdAt: previous.createdAt })
      notifyFarmsChanged()
      remember(saved)
      setDone(`“${previous.name}” foi atualizado.`)
      toast(`Farm “${previous.name}” atualizado com a sugestão da IA.`, {
        type: 'ok',
        action: 'Desfazer',
        timeout: 8000,
        onAction: () =>
          void window.rpl.farms.save(previous).then(() => {
            notifyFarmsChanged()
            setDone(null)
          })
      })
    } catch (e) {
      toast('Não consegui salvar: ' + (e as Error).message, { type: 'err' })
    }
  }

  const edit = () => {
    if (!openFarmDraft(farm, false))
      toast('Você tem alterações não salvas no editor de farms. Salve ou descarte antes.', { type: 'err' })
  }

  return (
    <div className="proposal" role="group" aria-label={`Farm sugerido: ${farm.name}`}>
      <div className="proposal-h">
        <FilePlus2 size={18} aria-hidden="true" />
        <b>{farm.name}</b>
        <span className="badge">{PERIOD_LABELS[farm.rhythm.mode]}</span>
      </div>
      <div className="proposal-nums">
        <span>
          Lucro/h <b className="num">{r ? gp(r.profitPerHour) : '—'}</b>
        </span>
        {r && r.xpPerHour > 0 && (
          <span>
            XP/h <b className="num">{Math.round(r.xpPerHour).toLocaleString('pt-BR')}</b>
          </span>
        )}
        <span>
          {farm.items.length} itens · {farm.formulas.length + farm.inputs.length} campos
        </span>
      </div>
      {problems.length > 0 ? (
        <p className="proposal-warn">
          <AlertTriangle size={16} aria-hidden="true" /> {problems[0]} Peça para a IA corrigir ou abra no
          editor.
        </p>
      ) : ev.errorCount > 0 ? (
        <p className="proposal-warn">
          <AlertTriangle size={16} aria-hidden="true" /> {ev.errorCount} fórmula(s) com erro. Dá para criar e
          corrigir no editor.
        </p>
      ) : (
        <p className="proposal-ok">
          <CheckCircle2 size={16} aria-hidden="true" /> Todas as fórmulas funcionam. Preços dos itens vêm do
          Mercado Geral.
        </p>
      )}
      {noPrice.length > 0 && problems.length === 0 && (
        <p className="muted small" style={{ margin: 0 }}>
          Ainda sem preço: {noPrice.join(', ')}. O app busca no Mercado assim que o farm for criado.
        </p>
      )}
      {done ? (
        <p className="muted small">{done}</p>
      ) : (
        <div className="proposal-actions">
          <Button
            variant="primary"
            size="sm"
            icon={FilePlus2}
            onClick={create}
            disabled={problems.length > 0}
          >
            Criar farm
          </Button>
          {attached && (
            <Button size="sm" icon={Replace} onClick={replace} disabled={problems.length > 0}>
              Substituir “{attached.name}”
            </Button>
          )}
          <Button size="sm" variant="ghost" icon={PencilLine} onClick={edit}>
            Abrir no editor
          </Button>
        </div>
      )}
    </div>
  )
}

// ---------------- chave do OpenRouter ----------------

const OR_KEYS = 'https://openrouter.ai/settings/keys'

export function KeySetup({ compact }: { compact?: boolean }) {
  const toast = useToast()
  const { refreshKey } = useAssistant()
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      const info = await window.rpl.assistant.saveKey(value)
      setValue('')
      await refreshKey()
      toast(
        info.freeLimit !== null
          ? `Chave conectada · ${info.freeRemaining ?? '?'} de ${info.freeLimit} pedidos grátis restantes hoje.`
          : 'Chave conectada.',
        { type: 'ok' }
      )
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="key-setup">
      {!compact && (
        <ol className="steps">
          <li>
            <b>Crie uma conta grátis no OpenRouter.</b>{' '}
            <a
              href="#"
              onClick={(e) => (e.preventDefault(), void window.rpl.openLink('https://openrouter.ai'))}
            >
              Abrir openrouter.ai <ExternalLink size={13} aria-hidden="true" />
            </a>
          </li>
          <li>
            <b>Em “Keys”, clique em “Create Key”</b> e copie a chave (começa com <code>sk-or-</code>).{' '}
            <a href="#" onClick={(e) => (e.preventDefault(), void window.rpl.openLink(OR_KEYS))}>
              Abrir página de chaves <ExternalLink size={13} aria-hidden="true" />
            </a>
          </li>
          <li>
            <b>Cole aqui.</b> O app testa a chave e guarda criptografada pelo Windows, só neste computador.
          </li>
        </ol>
      )}
      <form
        className="key-form"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label className="sr-only" htmlFor="or-key">
          Chave do OpenRouter
        </label>
        <input
          id="or-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="sk-or-v1-…"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? 'or-key-err' : undefined}
        />
        <Button type="submit" variant="primary" icon={KeyRound} disabled={busy || !value.trim()}>
          {busy ? 'Testando…' : 'Salvar e testar'}
        </Button>
      </form>
      {error && (
        <p id="or-key-err" className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/** "38 de 50 pedidos grátis hoje" — IHC: status sempre visível. */
export function usageText(u: KeyInfo | null): string {
  if (!u || u.freeLimit === null) return ''
  return `${u.freeRemaining ?? '?'} de ${u.freeLimit} pedidos grátis restantes hoje`
}
