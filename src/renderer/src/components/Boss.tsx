// Boss sazonal do evento: contagem regressiva, configuração e aviso opcional do Windows.
import { useEffect, useRef, useState } from 'react'
import { Bell, Settings2, Skull } from 'lucide-react'
import { DEFAULT_BOSS, nextSpawns, sanitizeBoss, type BossConfig } from '@shared/boss'
import { Button, Card, Dialog, Field } from './ui'
import { useSettings } from '@renderer/lib/settings'
import { useToast } from './Toast'

const hm = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

function useNow(ms: number): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

function left(target: Date, now: Date): string {
  const s = Math.max(0, Math.round((target.getTime() - now.getTime()) / 1000))
  if (s < 60) return 'agora!'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h
    ? `em ${h} h ${String(m).padStart(2, '0')} min`
    : `em ${m} min ${String(s % 60).padStart(2, '0')} s`
}

export function BossCard() {
  const { settings, update } = useSettings()
  const boss = settings.boss
  const now = useNow(1000)
  const [editing, setEditing] = useState(false)
  const spawns = boss.active ? nextSpawns(boss, now, 4) : []

  return (
    <Card
      title={boss.active ? boss.name : 'Boss sazonal'}
      actions={
        <Button variant="ghost" size="sm" icon={Settings2} onClick={() => setEditing(true)}>
          Configurar
        </Button>
      }
    >
      {!boss.active ? (
        <div className="boss-off">
          <Skull size={28} aria-hidden="true" />
          <p className="muted" style={{ margin: 0 }}>
            Nenhum evento ativo. Quando começar um evento com boss, informe o horário e o app mostra quanto
            falta (e avisa, se quiser).
          </p>
          <Button variant="primary" onClick={() => setEditing(true)}>
            Configurar boss
          </Button>
        </div>
      ) : (
        <div className="boss-on" aria-live="polite">
          <span className="muted small">Próximo no seu horário</span>
          <span className="boss-time">{spawns[0] ? hm(spawns[0]) : '—'}</span>
          {spawns[0] && <span className="badge gold">{left(spawns[0], now)}</span>}
          <span className="muted small">
            Depois: {spawns.slice(1).map(hm).join(' · ')}
            <br />A cada {boss.everyHours} h, no minuto :{String(boss.minuteUtc).padStart(2, '0')} UTC
            {boss.notify && (
              <>
                {' '}
                · <Bell size={12} aria-hidden="true" /> aviso {boss.notifyMinutes} min antes
              </>
            )}
          </span>
        </div>
      )}
      {editing && (
        <BossDialog initial={boss} onClose={() => setEditing(false)} onSave={(b) => update({ boss: b })} />
      )}
    </Card>
  )
}

function BossDialog({
  initial,
  onClose,
  onSave
}: {
  initial: BossConfig
  onClose: () => void
  onSave: (b: BossConfig) => void
}) {
  const [b, setB] = useState<BossConfig>(initial)
  const set = (p: Partial<BossConfig>) => setB((x) => ({ ...x, ...p }))
  const preview = nextSpawns(sanitizeBoss({ ...b, active: true }), new Date(), 3)
  const askPermission = async (on: boolean) => {
    if (on && 'Notification' in window && Notification.permission === 'default')
      await Notification.requestPermission()
    set({ notify: on })
  }
  return (
    <Dialog
      open
      title="Configurar boss sazonal"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={() => setB(DEFAULT_BOSS)}>
            Restaurar padrão
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              onSave(sanitizeBoss(b))
              onClose()
            }}
          >
            Salvar
          </Button>
        </>
      }
    >
      <label className="check-field" style={{ marginTop: 0 }}>
        <input type="checkbox" checked={b.active} onChange={(e) => set({ active: e.target.checked })} />
        Evento ativo
      </label>
      <Field label="Nome do boss ou do evento">
        <input value={b.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} />
      </Field>
      <div className="form-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
        <Field label="A cada (horas)">
          <input
            type="number"
            min={1}
            max={24}
            value={b.everyHours}
            onChange={(e) => set({ everyHours: Number(e.target.value) })}
          />
        </Field>
        <Field label="No minuto (UTC)">
          <input
            type="number"
            min={0}
            max={59}
            value={b.minuteUtc}
            onChange={(e) => set({ minuteUtc: Number(e.target.value) })}
          />
        </Field>
        <Field label="A partir da hora (UTC)">
          <input
            type="number"
            min={0}
            max={23}
            value={b.firstHourUtc}
            onChange={(e) => set({ firstHourUtc: Number(e.target.value) })}
          />
        </Field>
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        Os horários vêm da página do evento na RuneScape Wiki (em UTC). Prévia no seu horário:{' '}
        {preview.map(hm).join(' · ')}
      </p>
      <div className="row-fields" style={{ alignItems: 'center' }}>
        <label className="check-field" style={{ marginTop: 0 }}>
          <input type="checkbox" checked={b.notify} onChange={(e) => void askPermission(e.target.checked)} />
          Avisar antes (notificação do Windows)
        </label>
        <Field label="Minutos antes">
          <input
            type="number"
            min={1}
            max={60}
            value={b.notifyMinutes}
            disabled={!b.notify}
            onChange={(e) => set({ notifyMinutes: Number(e.target.value) })}
            style={{ width: 110 }}
          />
        </Field>
      </div>
    </Dialog>
  )
}

/** Mostra a notificação do Windows alguns minutos antes do boss (uma vez por aparecimento). */
export function useBossAlerts(): void {
  const { settings } = useSettings()
  const toast = useToast()
  const notified = useRef<string>('')
  useEffect(() => {
    const check = () => {
      const b = settings.boss
      if (!b.active || !b.notify) return
      const next = nextSpawns(b, new Date(), 1)[0]
      if (!next) return
      const minsLeft = (next.getTime() - Date.now()) / 60_000
      const key = next.toISOString()
      if (minsLeft <= b.notifyMinutes && minsLeft > 0 && notified.current !== key) {
        notified.current = key
        const body = `Aparece às ${hm(next)} (em ${Math.ceil(minsLeft)} min).`
        if ('Notification' in window && Notification.permission === 'granted')
          new Notification(b.name, { body, silent: false })
        toast(`${b.name}: ${body}`, { timeout: 15000 })
      }
    }
    check()
    const t = setInterval(check, 20_000)
    return () => clearInterval(t)
  }, [settings.boss, toast])
}
