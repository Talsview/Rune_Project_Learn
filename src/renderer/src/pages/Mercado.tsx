// Mercado Geral: itens acompanhados, preços ao vivo, variação, limite de compra e histórico de 90 dias.
import { useEffect, useMemo, useState } from 'react'
import { ExternalLink, Plus, Trash2, TrendingUp, Calculator, RefreshCw } from 'lucide-react'
import { priceChange, wikiExchangeUrl, type PricePoint } from '@shared/market'
import { Button, Card, EmptyState, Field } from '@renderer/components/ui'
import { ChangeBadge, PriceChart, WikiItemInput } from '@renderer/components/MarketParts'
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
  const toast = useToast()
  const [name, setName] = useState('')
  const [label, setLabel] = useState('')
  const [nameErr, setNameErr] = useState('')
  const [adding, setAdding] = useState(false)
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

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n) {
      setNameErr('Digite o nome do item, em inglês, como na RuneScape Wiki.')
      return
    }
    setNameErr('')
    setAdding(true)
    try {
      await addWatch(n, label)
      const p =
        byName(n) ??
        (await window.rpl.market.state()).prices.find((x) => x.name.toLowerCase() === n.toLowerCase())
      if (!p)
        toast(
          `Adicionado, mas a wiki não devolveu preço para “${n}”. Confira o nome (maiúsculas e minúsculas contam).`,
          { type: 'err', timeout: 9000 }
        )
      else toast(`“${label || n}” adicionado.`, { type: 'ok' })
      setSelected(n)
      setName('')
      setLabel('')
    } catch (err) {
      toast('Não foi possível adicionar: ' + (err as Error).message, { type: 'err' })
    } finally {
      setAdding(false)
    }
  }

  const remove = async (r: Row) => {
    await removeWatch(r.name)
    toast(`“${r.label || r.name}” saiu da lista.`, {
      action: 'Desfazer',
      timeout: 8000,
      onAction: () => void addWatch(r.name, r.label)
    })
  }

  if (!state) return <p className="muted">Carregando…</p>

  return (
    <div className="page">
      <Card title="Acompanhar um item">
        <form className="toolbar" onSubmit={add} noValidate>
          <div className="field grow">
            <Field
              label="Item (nome em inglês, como na wiki)"
              error={nameErr}
              hint="Comece a digitar: as sugestões vêm da RuneScape Wiki."
            >
              <WikiItemInput
                value={name}
                onChange={setName}
                placeholder="Ex.: Rune bar"
                ariaInvalid={!!nameErr}
              />
            </Field>
          </div>
          <Field label="Nome em português (opcional)" hint=" ">
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Barra de runita"
              maxLength={120}
            />
          </Field>
          <div style={{ paddingBottom: 22 }}>
            <Button variant="primary" type="submit" icon={Plus} disabled={adding}>
              {adding ? 'Adicionando…' : 'Adicionar'}
            </Button>
          </div>
        </form>
      </Card>

      {state.status.error && (
        <div className="error-box" role="alert">
          Não consegui atualizar os preços: {state.status.error} Mostrando os últimos preços guardados (
          {timeAgo(state.status.updatedAt)}).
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
                          <b>{r.label || r.name}</b>
                          <span className="sub">
                            {r.label ? r.name : ''}
                            {!r.watched && (
                              <span className="badge" style={{ marginLeft: r.label ? 6 : 0 }}>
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
                                label={`Parar de acompanhar ${r.label || r.name}`}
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
          {current && <ItemDetail name={current} label={rows.find((r) => r.name === current)?.label ?? ''} />}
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
      {label && (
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
