// Busca de itens em português ou inglês, com lista de sugestões navegável pelo teclado.
import { useEffect, useId, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import type { ItemHit } from '@shared/recipes'

export function ItemSearch({
  value,
  onPick,
  placeholder,
  label,
  autoFocus
}: {
  /** Nome exibido no campo. */
  value: string
  /** Item escolhido (nome da wiki em inglês). */
  onPick: (hit: ItemHit) => void
  placeholder?: string
  label: string
  autoFocus?: boolean
}) {
  const id = useId()
  const [text, setText] = useState(value)
  const [hits, setHits] = useState<ItemHit[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const seq = useRef(0)

  useEffect(() => setText(value), [value])

  useEffect(() => {
    const q = text.trim()
    if (!open || q.length < 2) {
      setHits([])
      return
    }
    const my = ++seq.current
    const t = setTimeout(async () => {
      try {
        const r = await window.rpl.catalog.search(q)
        if (my === seq.current) {
          setHits(r)
          setActive(0)
        }
      } catch {
        /* sem sugestões */
      }
    }, 150)
    return () => clearTimeout(t)
  }, [text, open])

  const pick = (h: ItemHit) => {
    onPick(h)
    setText(h.pt ?? h.en)
    setOpen(false)
  }

  return (
    <div className="item-search">
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <div className="item-search-box">
        <Search size={18} aria-hidden="true" />
        <input
          id={id}
          role="combobox"
          aria-expanded={open && hits.length > 0}
          aria-controls={id + '-list'}
          aria-activedescendant={open && hits[active] ? `${id}-o${active}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((a) => Math.min(a + 1, hits.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(a - 1, 0))
            } else if (e.key === 'Enter' && hits[active]) {
              e.preventDefault()
              pick(hits[active])
            } else if (e.key === 'Escape') setOpen(false)
          }}
        />
      </div>
      {open && hits.length > 0 && (
        <ul className="item-search-list" role="listbox" id={id + '-list'}>
          {hits.map((h, i) => (
            <li
              key={h.en}
              id={`${id}-o${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(h)
              }}
              onMouseEnter={() => setActive(i)}
            >
              <b>{h.pt ?? h.en}</b>
              {h.pt && <span className="muted"> · {h.en}</span>}
              {!h.ge && (
                <span className="badge" style={{ marginLeft: 8 }}>
                  fora do Mercado
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
