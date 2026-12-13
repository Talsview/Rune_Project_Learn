// Escolher um guia de dinheiro da RuneScape Wiki para criar um farm a partir dele.
import { useCallback, useEffect, useState } from 'react'
import { BookOpen, Download, ExternalLink, Search } from 'lucide-react'
import { wikiPageUrl, type GuideStatus, type GuideSummary } from '@shared/market'
import { mmgToFarm } from '@shared/mmg'
import type { Farm } from '@shared/farms'
import { Button, Dialog, EmptyState } from './ui'
import { useToast } from './Toast'
import { timeAgo } from '@renderer/lib/market'
import { gp } from '@renderer/lib/format'

const CATEGORY_PT: [RegExp, string][] = [
  [/combat/i, 'Combate'],
  [/processing/i, 'Processamento'],
  [/collecting/i, 'Coleta'],
  [/gathering/i, 'Coleta de recursos'],
  [/skilling/i, 'Habilidade']
]
const catPt = (c: string) => {
  const hit = CATEGORY_PT.find(([re]) => re.test(c))
  const sub = c.includes('/') ? c.split('/').slice(1).join('/') : ''
  return hit ? hit[1] + (sub ? ` · ${sub}` : '') : c || 'Outro'
}
const intPt = (i: string) =>
  /high/i.test(i) ? 'Alta' : /low/i.test(i) ? 'Baixa' : /moderate/i.test(i) ? 'Moderada' : '—'

export function GuideBrowser({
  open,
  onClose,
  onPick
}: {
  open: boolean
  onClose: () => void
  onPick: (farm: Farm) => void
}) {
  const toast = useToast()
  const [status, setStatus] = useState<GuideStatus | null>(null)
  const [q, setQ] = useState('')
  const [list, setList] = useState<GuideSummary[]>([])
  const [sel, setSel] = useState<GuideSummary | null>(null)

  const loadStatus = useCallback(async () => setStatus(await window.rpl.guides.status()), [])
  useEffect(() => {
    if (!open) return
    void loadStatus()
    return window.rpl.guides.onUpdated(() => void loadStatus())
  }, [open, loadStatus])

  useEffect(() => {
    if (!open || !status?.count) return
    const t = setTimeout(async () => setList(await window.rpl.guides.list(q)), 150)
    return () => clearTimeout(t)
  }, [open, q, status?.count])

  const sync = async () => {
    const s = await window.rpl.guides.sync()
    setStatus(s)
    if (s.error) toast('Não consegui baixar os guias: ' + s.error, { type: 'err', timeout: 9000 })
    else toast(`${s.count} guias da wiki prontos.`, { type: 'ok' })
  }

  const create = async () => {
    if (!sel) return
    try {
      const row = await window.rpl.guides.get(sel.key)
      onPick(mmgToFarm(row))
      onClose()
      toast('Farm criado a partir do guia. Ajuste o que quiser e salve.', { type: 'ok', timeout: 7000 })
    } catch (e) {
      toast('Não foi possível abrir o guia: ' + (e as Error).message, { type: 'err' })
    }
  }

  return (
    <Dialog
      open={open}
      wide
      title="Guias de dinheiro da RuneScape Wiki"
      onClose={onClose}
      footer={
        status?.count ? (
          <>
            <span className="dlg-preview muted small">
              {status.count} guias · atualizados {timeAgo(status.updatedAt)} · Fonte: RuneScape Wiki (Creative
              Commons)
            </span>
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button variant="primary" icon={BookOpen} disabled={!sel} onClick={create}>
              Criar farm deste guia
            </Button>
          </>
        ) : undefined
      }
    >
      {!status ? (
        <p className="muted">Carregando…</p>
      ) : !status.count ? (
        <EmptyState
          icon={Download}
          title="Baixe os guias uma vez"
          action={
            <Button variant="primary" icon={Download} onClick={sync} disabled={status.running}>
              {status.running ? 'Baixando…' : 'Baixar guias da wiki'}
            </Button>
          }
        >
          São cerca de 900 métodos de ganhar dinheiro mantidos pela comunidade. Depois de baixados, ficam no
          seu computador e funcionam sem internet (o app atualiza uma vez por semana).
          {status.error && <span className="field-error"> Último erro: {status.error}</span>}
        </EmptyState>
      ) : (
        <div className="guide-browser">
          <label className="search-box">
            <Search size={18} aria-hidden="true" />
            <span className="sr-only">Buscar guia</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar: dragon, herb, runes, Combat…"
              autoFocus
            />
          </label>
          <ul className="guide-list" role="listbox" aria-label="Guias">
            {list.map((g) => (
              <li key={g.key}>
                <button
                  role="option"
                  aria-selected={sel?.key === g.key}
                  className="guide-item"
                  onClick={() => setSel(g)}
                  onDoubleClick={() => {
                    setSel(g)
                    void create()
                  }}
                >
                  <span>
                    <b>
                      {g.activity}
                      {g.version ? ` (${g.version})` : ''}
                    </b>
                    <span className="muted small">
                      {catPt(g.category)} · intensidade {intPt(g.intensity)}
                      {!g.members && ' · grátis'}
                      {g.recurring && ' · recorrente'}
                    </span>
                  </span>
                  <span className="guide-value">
                    {g.value !== null ? `${gp(g.value)}${g.recurring ? '' : '/h'}` : '—'}
                  </span>
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="muted small">Nenhum guia encontrado.</li>}
          </ul>
          {sel && (
            <p className="muted small" style={{ margin: 0 }}>
              Selecionado: <b>{sel.activity}</b> ·{' '}
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault()
                  void window.rpl.openLink(wikiPageUrl(sel.pageName + (sel.version ? '#' + sel.version : '')))
                }}
              >
                ver na wiki <ExternalLink size={12} aria-hidden="true" />
              </a>
              . O lucro mostrado é o da wiki; no farm, ele é recalculado com os preços atuais e a taxa.
            </p>
          )}
        </div>
      )}
    </Dialog>
  )
}
