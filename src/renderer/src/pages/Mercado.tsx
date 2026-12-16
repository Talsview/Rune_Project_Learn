// Mercado Geral: itens acompanhados, preços ao vivo, variação, limite de compra e histórico de 90 dias.
import { useEffect, useMemo, useState } from 'react'
import { ExternalLink, Trash2, TrendingUp, Calculator, RefreshCw } from 'lucide-react'
import { priceChange, wikiExchangeUrl, wikiPageUrl, type PricePoint } from '@shared/market'
import { Button, Card, EmptyState } from '@renderer/components/ui'
import { ChangeBadge, PriceChart } from '@renderer/components/MarketParts'
import { ItemSearch } from '@renderer/components/ItemSearch'
import { useItemNames } from '@renderer/lib/items'
import { useToast } from '@renderer/components/Toast'
import { timeAgo, useMarket } from '@renderer/lib/market'
import { full, gp } from '@renderer/lib/format'

interface Row {
  name: string
  label: string
  watched: boolean
}

export function Mercado() {
  const { state, byName, addWatch, removeWatch, refresh } = useMarket()
  const { pt } = useItemNames()
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const [searchKey, setSearchKey] = useState(0)
  /** Nome exibido: o que o usuário digitou, senão o nome em português da wiki, senão o inglês. */
  const shown = (r: { name: string; label: string }) => r.label || pt(r.name) || r.name
  const [selected, setSelected] = useState<string | null>(null)

  const rows = useMemo<Row[]>(() => {
    if (!state) return []
    const watched = state.watch.map((w) => ({ name: w.name, label: w.label, watched: true }))
    const seen = new Set(watched.map((w) => w.name.toLowerCase()))
    const fromFarms = state.farmItems
      .filter((n) => !seen.has(n.toLowerCase()))
      .map((n) => ({ name: n, label: '', watched: false }))
    return [...watched, ...fromFarms]
  }, [state])

  const current = selected && rows.some((r) => r.name === selected) ? selected : (rows[0]?.name ?? null)

  const add = async (en: string) => {
    const n = en.trim()
    if (!n) return
    setAdding(true)
    try {
      await addWatch(n, '')
      const p =
        byName(n) ??
        (await window.rpl.market.state()).prices.find((x) => x.name.toLowerCase() === n.toLowerCase())
      const title = pt(n) ?? n
      if (!p) toast(`Adicionado, mas ainda não há preço para “${title}”.`, { type: 'err', timeout: 9000 })
      else toast(`“${title}” adicionado.`, { type: 'ok' })
      setSelected(n)
      setSearchKey((k) => k + 1)
    } catch (err) {
      toast('Não foi possível adicionar: ' + (err as Error).message, { type: 'err' })
    } finally {
      setAdding(false)
    }
  }

  const remove = async (r: Row) => {
    await removeWatch(r.name)
    toast(`“${shown(r)}” saiu da lista.`, {
      action: 'Desfazer',
      timeout: 8000,
      onAction: () => void addWatch(r.name, r.label)
    })
  }

  if (!state) return <p className="muted">Carregando…</p>

  return (
    <div className="page">
      <Card title="Acompanhar um item">
        <div className="market-add">
          <ItemSearch
            key={searchKey}
            label="Item"
            value=""
            placeholder={
              adding ? 'Adicionando…' : 'Procure em português ou inglês (ex.: Barra de ferro ou Iron bar)'
            }
            onPick={(h) => void add(h.en)}
          />
          <p className="muted small" style={{ margin: '6px 0 0' }}>
            Escolha na lista: o app guarda o item certo da wiki e mostra o nome em português e em inglês.
          </p>
        </div>
      </Card>

      {state.status.error && (
        <div className="error-box" role="alert">
          <b>Os preços não foram atualizados.</b> {state.status.error} Por enquanto, você vê os preços salvos
          ({timeAgo(state.status.updatedAt)}); o app tenta de novo sozinho.
        </div>
      )}

      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={TrendingUp} title="Nenhum item acompanhado">
            Adicione itens acima. Os itens usados nos seus farms também aparecem aqui automaticamente, com
            preço atualizado.
          </EmptyState>
        </Card>
      ) : (
        <div className="market-layout">
          <Card
            title="Preços"
            actions={
              <Button
                size="sm"
                icon={RefreshCw}
                onClick={() => void refresh()}
                disabled={state.status.running}
              >
                {state.status.running ? 'Atualizando…' : 'Atualizar'}
              </Button>
            }
          >
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="n">Preço</th>
                    <th className="n">Variação</th>
                    <th className="n">Volume</th>
                    <th className="n" title="Quantos você pode comprar a cada 4 horas">
                      Limite (4 h)
                    </th>
                    <th>
                      <span className="sr-only">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const p = byName(r.name)
                    return (
                      <tr
                        key={r.name}
                        className={'click' + (current === r.name ? ' sel' : '')}
                        onClick={() => setSelected(r.name)}
                        onKeyDown={(e) =>
                          (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setSelected(r.name))
                        }
                        tabIndex={0}
                        aria-selected={current === r.name}
                      >
                        <td>
                          <b>{shown(r)}</b>
                          <button
                            type="button"
                            className="wiki-link"
                            title={`Abrir ${shown(r)} na RuneScape Wiki`}
                            aria-label={`Abrir ${shown(r)} na RuneScape Wiki`}
                            onClick={(e) => {
                              e.stopPropagation()
                              window.rpl.openLink(wikiPageUrl(r.name))
                            }}
                            onKeyDown={(e) => e.stopPropagation()}
                          >
                            <ExternalLink size={14} aria-hidden="true" />
                          </button>
                          <span className="sub">
                            {shown(r) !== r.name ? r.name : ''}
                            {!r.watched && (
                              <span className="badge" style={{ marginLeft: shown(r) !== r.name ? 6 : 0 }}>
                                <Calculator size={12} aria-hidden="true" /> usado em farm
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="n">
                          {p ? full(p.price) + ' gp' : <span className="muted">sem preço</span>}
                        </td>
                        <td className="n">
                          <ChangeBadge pct={priceChange(p)} />
                        </td>
                        <td className="n">{p?.volume != null ? gp(p.volume) : '—'}</td>
                        <td className="n">{p?.limit ? full(p.limit) : '—'}</td>
                        <td>
                          <div className="actions">
                            {r.watched && (
                              <Button
                                variant="ghost"
                                size="sm"
                                iconOnly
                                icon={Trash2}
                                label={`Parar de acompanhar ${shown(r)}`}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  void remove(r)
                                }}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="muted small" style={{ margin: '10px 0 0' }}>
              Variação: comparada ao último preço diferente registrado. Fonte: RuneScape Wiki. Venda no
              Mercado paga 2% de taxa (isento abaixo de 50 gp).
            </p>
          </Card>
          {current && (
            <ItemDetail
              name={current}
              label={(() => {
                const r = rows.find((x) => x.name === current)
                return r ? shown(r) : ''
              })()}
            />
          )}
        </div>
      )}
    </div>
  )
}

function ItemDetail({ name, label }: { name: string; label: string }) {
  const { byName } = useMarket()
  const p = byName(name)
  const [hist, setHist] = useState<PricePoint[] | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let alive = true
    setHist(null)
    setErr('')
    window.rpl.market
      .history(name)
      .then((h) => alive && setHist(h))
      .catch((e: Error) => alive && (setErr(e.message), setHist([])))
    return () => {
      alive = false
    }
  }, [name])

  const stats = useMemo(() => {
    if (!hist || !hist.length) return null
    const ys = hist.map((h) => h.price)
    return { min: Math.min(...ys), max: Math.max(...ys), avg: ys.reduce((s, x) => s + x, 0) / ys.length }
  }, [hist])

  return (
    <Card
      title={label || name}
      actions={
        <Button
          variant="ghost"
          size="sm"
          icon={ExternalLink}
          onClick={() => window.rpl.openLink(wikiExchangeUrl(name))}
        >
          Wiki
        </Button>
      }
    >
      {label && label !== name && (
        <p className="muted small" style={{ marginTop: -8 }}>
          {name}
        </p>
      )}
      <div className="stats">
        <div className="hl">
          <span>Preço atual</span>
          <b>{p ? full(p.price) : '—'}</b>
        </div>
        <div>
          <span>Mínimo 90 dias</span>
          <b>{stats ? full(stats.min) : '…'}</b>
        </div>
        <div>
          <span>Máximo 90 dias</span>
          <b>{stats ? full(stats.max) : '…'}</b>
        </div>
        <div>
          <span>Média 90 dias</span>
          <b>{stats ? full(stats.avg) : '…'}</b>
        </div>
      </div>
      {hist === null ? (
        <p className="muted">Carregando histórico…</p>
      ) : (
        <PriceChart points={hist} label={`Histórico de 90 dias de ${label || name}`} />
      )}
      {err && <p className="muted small">Histórico indisponível agora: {err}</p>}
      {p && (
        <p className="muted small" style={{ margin: 0 }}>
          Preço registrado pela wiki {timeAgo(p.priceTs)}
          {p.limit ? ` · limite de compra: ${full(p.limit)} a cada 4 h` : ''}
        </p>
      )}
    </Card>
  )
}
