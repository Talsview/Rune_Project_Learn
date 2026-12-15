// Peças da tela do assistente: texto formatado, proposta de farm e preparação da IA local.
import { useMemo, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FilePlus2,
  PencilLine,
  RefreshCw,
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

// ---------------- modelo local (Ollama) ----------------

const OLLAMA_DOWNLOAD = 'https://ollama.com/download'

/** "4,6 GB" */
export const sizeText = (bytes: number | null): string =>
  bytes ? (bytes / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' GB' : ''

/** "respondeu em 3,2 s · 48 tokens/s" */
export function speedText(seconds: number | null | undefined, tps: number | null | undefined): string {
  const parts: string[] = []
  if (seconds) parts.push(`respondeu em ${seconds.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`)
  if (tps) parts.push(`${Math.round(tps)} tokens/s`)
  return parts.join(' · ')
}

export function PullBar() {
  const { pull } = useAssistant()
  if (!pull || pull.done) return null
  return (
    <div className="pull-progress" role="status">
      <progress max={100} value={pull.percent ?? undefined} aria-label="Progresso do download" />
      <span className="muted small num">
        {pull.percent !== null ? `${pull.percent}% · ` : ''}
        {pull.status}
      </span>
      <Button size="sm" variant="ghost" onClick={() => void window.rpl.assistant.cancelPull()}>
        Pausar
      </Button>
    </div>
  )
}

/**
 * O que falta para conversar: baixar o modelo do app (uma vez) ou, no modo Ollama, abrir o Ollama e
 * baixar o modelo. Mostra só o que falta; some quando está tudo pronto.
 */
export function AiSetup() {
  const { settings, update } = useSettings()
  const { ai, refreshAi, pull, startPull } = useAssistant()
  const [checking, setChecking] = useState(false)
  const a = settings.assistant
  if (!ai || ai.ready) return null
  const downloading = !!pull && !pull.done

  if (ai.provider === 'local')
    return (
      <div className="key-setup">
        <p style={{ marginTop: 0 }}>
          O modelo <b>{ai.modelName}</b> roda no seu computador. Ele é baixado <b>uma vez só</b>
          {ai.downloadGb ? ` (${ai.downloadGb.toLocaleString('pt-BR')} GB)` : ''} e depois funciona sem
          internet, sem chave e sem limite. A placa de vídeo só é usada enquanto ele escreve a resposta.
        </p>
        <p className="muted small">
          Se preferir não usar IA, o Descobrir, as recomendações, os preços e os farms continuam funcionando
          normalmente.
        </p>
        {downloading ? (
          <PullBar />
        ) : (
          <div className="row-actions">
            <Button variant="primary" icon={Download} onClick={() => void startPull('')}>
              {pull?.error ? 'Continuar o download' : 'Baixar e ativar'}
              {ai.downloadGb ? ` (${ai.downloadGb.toLocaleString('pt-BR')} GB)` : ''}
            </Button>
            <Button variant="ghost" onClick={() => void update({ assistant: { ...a, provider: 'none' } })}>
              Não usar IA
            </Button>
          </div>
        )}
        {pull?.error && (
          <p className="field-error" role="alert">
            {pull.error}
          </p>
        )}
      </div>
    )

  // Ollama
  const o = ai.ollama
  const check = async () => {
    setChecking(true)
    await refreshAi()
    setChecking(false)
  }
  return (
    <div className="key-setup">
      <ol className="steps">
        <li className={o?.running ? 'done' : ''}>
          <b>Instale e abra o Ollama.</b>{' '}
          {o?.running ? (
            <span className="good-text">
              <CheckCircle2 size={14} aria-hidden="true" /> Aberto{o.version ? ` (versão ${o.version})` : ''}
            </span>
          ) : (
            <a href="#" onClick={(e) => (e.preventDefault(), void window.rpl.openLink(OLLAMA_DOWNLOAD))}>
              Baixar o Ollama <ExternalLink size={13} aria-hidden="true" />
            </a>
          )}
        </li>
        <li className={ai.installed ? 'done' : ''}>
          <b>Baixe o modelo {ai.modelName}.</b>
        </li>
      </ol>
      {downloading ? (
        <PullBar />
      ) : (
        <div className="row-actions">
          {!o?.running ? (
            <Button variant="primary" icon={RefreshCw} onClick={() => void check()} disabled={checking}>
              {checking ? 'Conferindo…' : 'Já abri, conferir de novo'}
            </Button>
          ) : (
            <Button variant="primary" icon={Download} onClick={() => void startPull(ai.modelName)}>
              Baixar modelo
            </Button>
          )}
          <Button variant="ghost" onClick={() => void update({ assistant: { ...a, provider: 'local' } })}>
            Usar o modelo do app (sem Ollama)
          </Button>
        </div>
      )}
      {pull?.error && (
        <p className="field-error" role="alert">
          {pull.error}
        </p>
      )}
    </div>
  )
}
