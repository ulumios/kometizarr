import { useState, useEffect, useRef } from 'react'

// ── Cron helpers ──────────────────────────────────────────────────────────────

function parseCron(expr) {
  if (!expr) return { freq: 'daily', hour: 3, minute: 0, weekday: '0' }
  const parts = expr.trim().split(/\s+/)
  if (parts.length !== 5) return { freq: 'custom', hour: 3, minute: 0, weekday: '0' }
  const [min, hr, , , dow] = parts
  if (hr === '*') return { freq: 'hourly', hour: 0, minute: 0, weekday: '0' }
  if (dow === '*') return { freq: 'daily', hour: parseInt(hr) || 0, minute: parseInt(min) || 0, weekday: '0' }
  return { freq: 'weekly', hour: parseInt(hr) || 0, minute: parseInt(min) || 0, weekday: dow }
}

function buildCron({ freq, hour, minute, weekday }) {
  const h = parseInt(hour) || 0
  const m = parseInt(minute) || 0
  if (freq === 'hourly') return '0 * * * *'
  if (freq === 'daily') return `${m} ${h} * * *`
  if (freq === 'weekly') return `${m} ${h} * * ${weekday}`
  return null
}

const DAYS = [
  { value: '0', label: 'Sunday' }, { value: '1', label: 'Monday' },
  { value: '2', label: 'Tuesday' }, { value: '3', label: 'Wednesday' },
  { value: '4', label: 'Thursday' }, { value: '5', label: 'Friday' },
  { value: '6', label: 'Saturday' },
]

// ── Toggle switch ─────────────────────────────────────────────────────────────

function Toggle({ checked, onChange, color = 'blue' }) {
  const bg = checked
    ? (color === 'purple' ? 'bg-purple-600' : 'bg-blue-600')
    : 'bg-gray-600'
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${bg}`}
      role="switch"
      aria-checked={checked}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`}
      />
    </button>
  )
}

// ── Warning / Confirm ─────────────────────────────────────────────────────────

function WarningBox({ children }) {
  return (
    <div className="mt-2 p-3 bg-yellow-900/40 border border-yellow-700/60 rounded text-xs text-yellow-300 leading-relaxed">
      ⚠️ {children}
    </div>
  )
}

function ConfirmModal({ title, warning, confirmLabel, onConfirm, onCancel, requireTyped }) {
  const [typed, setTyped] = useState('')
  const inputRef = useRef(null)
  useEffect(() => { if (requireTyped && inputRef.current) inputRef.current.focus() }, [requireTyped])
  const ready = requireTyped ? typed === requireTyped : true
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80" onClick={onCancel}>
      <div className="bg-gray-900 border border-red-700 rounded-xl p-6 max-w-md w-full mx-4" onClick={e => e.stopPropagation()}>
        <h3 className="text-white font-semibold text-lg mb-3">{title}</h3>
        <div className="p-3 bg-red-900/40 border border-red-700/60 rounded text-sm text-red-300 leading-relaxed mb-4">
          ⚠️ {warning}
        </div>
        {requireTyped && (
          <div className="mb-4">
            <p className="text-gray-400 text-sm mb-1">Type <span className="font-mono text-white">{requireTyped}</span> to confirm:</p>
            <input ref={inputRef} type="text" value={typed} onChange={e => setTyped(e.target.value)}
              className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded text-white text-sm font-mono"
              placeholder={requireTyped} />
          </div>
        )}
        <div className="flex gap-3">
          <button onClick={onCancel} className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded text-sm text-white transition">
            Cancel
          </button>
          <button onClick={() => ready && onConfirm()} disabled={!ready}
            className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-gray-700 disabled:cursor-not-allowed rounded text-sm text-white font-semibold transition">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Cron card ─────────────────────────────────────────────────────────────────

function CronCard({ label, desc, color, cron, libraries, onChange }) {
  const initialParsed = parseCron(cron.schedule)
  const [showAdvanced, setShowAdvanced] = useState(initialParsed.freq === 'custom')
  const [customExpr, setCustomExpr] = useState(cron.schedule || '')

  const parsed = parseCron(cron.schedule)
  const timeValue = `${String(parsed.hour).padStart(2, '0')}:${String(parsed.minute).padStart(2, '0')}`

  const update = (patch) => {
    const newParsed = { ...parsed, ...patch }
    const newSchedule = buildCron(newParsed) || cron.schedule
    onChange({ ...cron, schedule: newSchedule })
  }

  const borderColor = cron.enabled
    ? (color === 'purple' ? 'border-purple-800/60' : 'border-blue-800/60')
    : 'border-gray-700'

  return (
    <div className={`bg-gray-900 border ${borderColor} rounded-xl p-5 transition-colors`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-white">{label}</h3>
          <p className="text-xs text-gray-500 mt-0.5">{desc}</p>
        </div>
        <Toggle checked={cron.enabled || false} onChange={v => onChange({ ...cron, enabled: v })} color={color} />
      </div>

      {cron.enabled && (
        <label className="mt-4 flex items-center gap-2 text-sm text-gray-300">
          <input type="checkbox" checked={!!cron.include_episodes}
            onChange={e => onChange({ ...cron, include_episodes: e.target.checked })} />
          Episoden mit bearbeiten <span className="text-xs text-gray-500">(nur Serien-Bibliotheken)</span>
        </label>
      )}

      {cron.enabled && (
        <div className="mt-4 space-y-3">
          {/* Library checkboxes */}
          <div>
            <label className="text-xs text-gray-400 block mb-1.5">
              Libraries <span className="text-gray-600">(none selected = all)</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {libraries.map(lib => {
                const checked = (cron.libraries || []).includes(lib.name)
                return (
                  <button
                    key={lib.name}
                    type="button"
                    onClick={() => {
                      const libs = cron.libraries || []
                      const next = checked ? libs.filter(l => l !== lib.name) : [...libs, lib.name]
                      onChange({ ...cron, libraries: next })
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition border ${
                      checked
                        ? (color === 'purple'
                            ? 'bg-purple-700/60 border-purple-500 text-purple-200'
                            : 'bg-blue-700/60 border-blue-500 text-blue-200')
                        : 'bg-gray-800 border-gray-600 text-gray-400 hover:border-gray-500'
                    }`}
                  >
                    {checked ? '✓ ' : ''}{lib.name}
                  </button>
                )
              })}
              {libraries.length === 0 && <span className="text-xs text-gray-500">No libraries loaded</span>}
            </div>
            {(cron.libraries || []).length === 0 && (
              <p className="text-xs text-gray-600 mt-1">All libraries will be processed</p>
            )}
          </div>

          {/* Schedule: simple or advanced */}
          {!showAdvanced ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={parsed.freq}
                onChange={e => update({ freq: e.target.value })}
                className="px-2 py-1.5 bg-gray-800 border border-gray-700 rounded text-sm text-white"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="hourly">Every hour</option>
              </select>

              {parsed.freq === 'weekly' && (
                <>
                  <span className="text-gray-400 text-sm">on</span>
                  <select
                    value={parsed.weekday}
                    onChange={e => update({ weekday: e.target.value })}
                    className="px-2 py-1.5 bg-gray-800 border border-gray-700 rounded text-sm text-white"
                  >
                    {DAYS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                </>
              )}

              {parsed.freq !== 'hourly' && (
                <>
                  <span className="text-gray-400 text-sm">at</span>
                  <input
                    type="time"
                    value={timeValue}
                    onChange={e => {
                      const [h, m] = e.target.value.split(':').map(Number)
                      update({ hour: h, minute: m })
                    }}
                    className="px-2 py-1.5 bg-gray-800 border border-gray-700 rounded text-sm text-white"
                  />
                </>
              )}
            </div>
          ) : (
            <div>
              <input
                type="text"
                value={customExpr}
                onChange={e => {
                  setCustomExpr(e.target.value)
                  onChange({ ...cron, schedule: e.target.value })
                }}
                placeholder="0 3 * * *  (min hour day month weekday)"
                className="w-full px-3 py-1.5 bg-gray-800 border border-gray-700 rounded text-sm text-white font-mono"
              />
            </div>
          )}

          {/* Footer: advanced toggle + next run */}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-xs text-gray-600 hover:text-gray-400 transition"
            >
              {showAdvanced ? '← Simple mode' : 'Advanced (cron expression)'}
            </button>
            {cron.next_run && (
              <p className="text-xs text-gray-500">
                Next: <span className={color === 'purple' ? 'text-purple-400' : 'text-blue-400'}>
                  {new Date(cron.next_run).toLocaleString()}
                </span>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Connections: Plex server and API keys ─────────────────────────────────────

const CONNECTION_FIELDS = [
  ['plex_url', 'Plex-Server-URL', 'http://192.168.1.20:32400'],
  ['plex_token', 'Plex-Token', ''],
  ['tmdb_api_key', 'TMDB API-Key', ''],
  ['omdb_api_key', 'OMDb API-Key (optional)', ''],
  ['mdblist_api_key', 'MDBList API-Key (optional)', ''],
  ['jellyfin_url', 'Jellyfin-URL (optional)', 'http://jellyfin:8096'],
  ['jellyfin_api_key', 'Jellyfin API-Key (optional)', ''],
]
const SECRET_FIELDS = ['plex_token', 'tmdb_api_key', 'omdb_api_key', 'mdblist_api_key', 'jellyfin_api_key']

function Connections({ connections, info, onChange }) {
  const [checks, setChecks] = useState(null)
  const [testing, setTesting] = useState(false)
  const test = async () => {
    setTesting(true)
    try {
      const response = await fetch('/api/connections/test', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(connections),
      })
      setChecks((await response.json()).checks || [])
    } catch (e) { setChecks([{ name: 'Verbindung', state: 'error', detail: e.message }]) }
    finally { setTesting(false) }
  }
  const colors = { ok: 'text-green-400', missing: 'text-gray-400', warning: 'text-yellow-300', error: 'text-red-400' }
  return (
    <section className="bg-gray-800 border border-gray-700 rounded-xl p-6 space-y-4">
      <div>
        <h2 className="text-white font-semibold text-base">🔌 Verbindungen</h2>
        <p className="text-xs text-gray-400 mt-1">Hier eingetragene Werte gelten vor den Umgebungsvariablen aus docker-compose. Schlüssel werden nicht wieder angezeigt; ein leeres Feld behält den gespeicherten Wert.</p>
      </div>
      {CONNECTION_FIELDS.map(([name, label, example]) => {
        const secret = SECRET_FIELDS.includes(name)
        const meta = info?.[name] || {}
        const value = connections?.[name]
        const removing = secret && value === ''
        const source = meta.source === 'settings' ? 'im Webinterface gespeichert'
          : meta.source === 'env' ? `aus Umgebungsvariable ${meta.env}` : 'nicht gesetzt'
        return (
          <div key={name}>
            <label className="text-xs text-gray-400 block mb-1" htmlFor={`connection-${name}`}>{label}</label>
            <div className="flex gap-2">
              <input id={`connection-${name}`} type={secret ? 'password' : 'text'} autoComplete="off"
                value={value || ''} disabled={removing}
                placeholder={secret ? (meta.hint ? `gesetzt (${meta.hint})` : 'nicht gesetzt') : (meta.source === 'env' ? meta.hint : example)}
                onChange={e => onChange({ ...connections, [name]: secret && !e.target.value ? null : e.target.value })}
                className="flex-1 min-w-0 px-3 py-1.5 bg-gray-900 border border-gray-700 rounded text-sm text-white font-mono disabled:opacity-50" />
              {secret && meta.source === 'settings' && (
                <button type="button" onClick={() => onChange({ ...connections, [name]: removing ? null : '' })}
                  className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-xs text-white">
                  {removing ? 'Behalten' : 'Entfernen'}
                </button>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-1">{removing ? `Wird beim Speichern entfernt${meta.env ? `, danach gilt ${meta.env}` : ''}` : source}</p>
          </div>
        )
      })}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={test} disabled={testing}
          className="px-4 py-2 bg-gray-700 hover:bg-gray-600 disabled:opacity-40 rounded text-sm text-white">
          {testing ? 'Prüfe…' : 'Verbindung testen'}
        </button>
        <span className="text-xs text-gray-500">Testet die eingetragenen Werte, auch ungespeichert.</span>
      </div>
      {checks && <ul className="space-y-1 text-sm">{checks.map(check => (
        <li key={check.name} className="flex gap-2"><span className={`w-20 shrink-0 ${colors[check.state] || 'text-gray-300'}`}>{check.name}</span>
          <span className="text-gray-300 min-w-0 break-words">{check.detail}</span></li>
      ))}</ul>}
    </section>
  )
}

// Everything the save bar stores; next_run is shown, not saved
const EDITABLE = ['connections', 'media_overlay', 'cron_normal', 'cron_force', 'imdb_direct',
  'kometa_conflicts', 'kometa', 'lost_overlay', 'webhook', 'jellyfin']
const editable = settings => JSON.stringify(EDITABLE.map(key => settings?.[key] ?? null),
  (key, value) => key === 'next_run' ? undefined : value)

// ── Main Settings component ───────────────────────────────────────────────────

export default function Settings() {
  const [libraries, setLibraries] = useState([])
  const [settings, setSettings] = useState(null)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [baseline, setBaseline] = useState('')  // editable part as last saved
  const [imdbSync, setImdbSync] = useState(null)
  const [imdbError, setImdbError] = useState('')

  // Fresh posters
  const [freshLibs, setFreshLibs] = useState([])
  const [freshStatus, setFreshStatus] = useState(null)
  const [showFreshConfirm, setShowFreshConfirm] = useState(false)

  // Delete backups
  const [deleteLibs, setDeleteLibs] = useState([])
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteResult, setDeleteResult] = useState(null)
  const [scanLibs, setScanLibs] = useState([])
  const [scanStates, setScanStates] = useState({})
  useEffect(() => {
    const load = () => fetch('/api/library-scan/status').then(r => r.json()).then(d => setScanStates(d.scans || {})).catch(() => {})
    load(); const timer = setInterval(load, 1200); return () => clearInterval(timer)
  }, [])
  const startLibraryScan = async () => {
    await fetch('/api/library-scan', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ libraries: scanLibs }) })
  }

  // Poll fresh posters status while running
  useEffect(() => {
    let interval
    if (freshStatus?.is_running) {
      interval = setInterval(async () => {
        const res = await fetch('/api/fetch-fresh-posters/status')
        const data = await res.json()
        setFreshStatus(data)
      }, 1000)
    }
    return () => clearInterval(interval)
  }, [freshStatus?.is_running])

  useEffect(() => {
    fetch('/api/libraries').then(r => r.json()).then(d => setLibraries(d.libraries || []))
    fetch('/api/imdb-sync/status').then(r => r.json()).then(setImdbSync).catch(() => {})
    fetch('/api/settings').then(r => r.json()).then(data => {
      setSettings(data)
      setBaseline(editable(data))
    })
  }, [])

  useEffect(() => {
    const timer = setInterval(() => fetch('/api/imdb-sync/status').then(r => r.json()).then(setImdbSync).catch(() => {}), 1500)
    return () => clearInterval(timer)
  }, [])

  const refreshImdb = async mode => {
    setImdbError('')
    try {
      await saveSettings({ imdb_direct: settings.imdb_direct })
      const response = await fetch('/api/imdb-sync', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode }),
      })
      const data = await response.json()
      if (!response.ok) throw Error(data.detail || 'IMDb refresh could not start')
      setImdbSync(s => ({ ...s, is_running: false, phase: `Aufgabe #${data.task_id} wartet` }))
    } catch (e) { setImdbError(e.message) }
  }

  const saveSettings = async (patch) => {
    setSaving(true)
    // Merge into the stored settings, not this tab's copy: the dashboard saves designs meanwhile.
    const stored = await fetch('/api/settings').then(r => r.json()).catch(() => settings)
    const merged = { ...stored, ...patch }
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(merged),
    })
    const data = await res.json()
    setSaving(false)
    if (!res.ok) {
      setSavedMsg('✗ Speichern fehlgeschlagen')
      setTimeout(() => setSavedMsg(''), 4000)
      return false
    }
    // Keep unsaved edits of other sections; only the saved part comes from the server.
    const apply = s => ({
      ...s,
      ...patch,
      cron_normal: { ...(patch.cron_normal || s.cron_normal), next_run: data.cron_normal_next_run },
      cron_force: { ...(patch.cron_force || s.cron_force), next_run: data.cron_force_next_run },
      ...(patch.connections ? { connections: data.connections, connections_info: data.connections_info } : {}),
    })
    setSettings(apply)
    setBaseline(previous => editable(apply(previous ? Object.fromEntries(
      EDITABLE.map((key, i) => [key, JSON.parse(previous)[i]])) : {})))
    setSavedMsg('✓ Einstellungen gespeichert')
    setTimeout(() => setSavedMsg(''), 2500)
    return true
  }

  const saveAll = () => saveSettings(Object.fromEntries(EDITABLE.map(key => [key, settings[key]])))

  const startFreshPosters = async () => {
    setShowFreshConfirm(false)
    for (const lib of freshLibs) {
      const res = await fetch('/api/fetch-fresh-posters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ library_name: lib }),
      })
      const data = await res.json()
      if (data.status === 'started') {
        setFreshStatus({ is_running: true, library: lib, progress: 0, total: 0, restored: 0, failed: 0, current_item: null })
        // Wait for this library to finish before starting the next
        await new Promise(resolve => {
          const poll = setInterval(async () => {
            const status = await fetch('/api/fetch-fresh-posters/status')
            const s = await status.json()
            setFreshStatus(s)
            if (!s.is_running) { clearInterval(poll); resolve() }
          }, 1000)
        })
      }
    }
  }

  const deleteBackups = async () => {
    setShowDeleteConfirm(false)
    let totalItems = 0
    let lastError = null
    for (const lib of deleteLibs) {
      const res = await fetch(`/api/backups?library_name=${encodeURIComponent(lib)}&confirm=DELETE`, { method: 'DELETE' })
      const data = await res.json()
      if (data.error) lastError = data.error
      else totalItems += data.items || 0
    }
    setDeleteResult(lastError ? { error: lastError } : { items: totalItems })
  }

  // The optional token is part of the URL so Plex, Sonarr and Radarr can all send it.
  const tokenQuery = settings?.webhook?.token ? `?token=${encodeURIComponent(settings.webhook.token)}` : ''
  const webhookUrl = `${window.location.origin}/webhook/plex${tokenQuery}`
  const arrWebhookUrl = `${window.location.origin}/webhook/arr${tokenQuery}`
  const [copied, setCopied] = useState('')
  const copyWebhookUrl = (url) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url)
    } else {
      const el = document.createElement('textarea')
      el.value = url
      document.body.appendChild(el)
      el.select()
      document.execCommand('copy')
      document.body.removeChild(el)
    }
    setCopied(url)
    setTimeout(() => setCopied(''), 2000)
  }
  const generateToken = () => {
    const bytes = new Uint8Array(18)
    crypto.getRandomValues(bytes)
    const token = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
    setSettings(s => ({ ...s, webhook: { ...s.webhook, token } }))
  }

  const dirty = settings ? editable(settings) !== baseline : false
  useEffect(() => {
    if (!dirty) return undefined
    const warn = event => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  if (!settings) return <div className="text-gray-400 text-center py-12">Loading settings…</div>


  return (
    <div className="max-w-2xl mx-auto space-y-8">

      <Connections connections={settings.connections} info={settings.connections_info}
        onChange={connections => setSettings(s => ({ ...s, connections }))} />

      <section className="bg-gray-800 border border-gray-700 rounded-xl p-6 space-y-4">
        <h2 className="text-white font-semibold">Media overlays</h2>
        <p className="text-xs text-gray-400">BluRay from the filename; PreRelease for CAM, TS, TC, screener or R5. Other sources display no label. Episode audio languages come from Plex streams.</p>
        {[['source', 'Source label (bottom left)'], ['languages', 'Episode languages (bottom right)']].map(([key, label]) => (
          <label key={key} className="flex items-center gap-3 text-sm text-white">
            <input type="checkbox" checked={settings.media_overlay?.[key] ?? true}
              onChange={e => setSettings(s => ({ ...s, media_overlay: { ...s.media_overlay, [key]: e.target.checked } }))} />
            {label}
          </label>
        ))}
        <label className="block text-sm text-gray-300">Text badge size (% of poster width)
          <input type="number" min="1" max="12" step="0.1"
            value={settings.media_overlay?.label_size_percent ?? settings.media_overlay?.font_percent ?? 4}
            onChange={e => setSettings(s => ({ ...s, media_overlay: { ...s.media_overlay, label_size_percent: Number(e.target.value) } }))}
            className="block mt-1 w-24 px-2 py-1 bg-gray-900 border border-gray-600 rounded" />
        </label>
      </section>

      {/* ── Scheduled Processing ──────────────────────────────────── */}
      <section className="bg-gray-800 border border-gray-700 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-white font-semibold text-base">🕐 Scheduled Processing</h2>
          <p className="text-xs text-gray-400 mt-1">Two independent schedules. The normal run only uploads posters whose ratings, design or original changed; the force run re-renders everything.</p>
        </div>

        <CronCard
          label="Normal run"
          desc="New items plus posters whose ratings or design changed"
          color="blue"
          cron={settings.cron_normal || {}}
          libraries={libraries}
          onChange={val => setSettings(s => ({ ...s, cron_normal: val }))}
        />

        <CronCard
          label="Force run"
          desc="Re-renders every poster and takes over Kometa posters (reset to Kometa's original or the Plex agent poster)"
          color="purple"
          cron={settings.cron_force || {}}
          libraries={libraries}
          onChange={val => setSettings(s => ({ ...s, cron_force: val }))}
        />
      </section>

      <section className="bg-gray-800 border border-gray-700 rounded-xl p-6 space-y-4">
        <h2 className="text-white font-semibold">IMDb-Wertungen direkt aktualisieren</h2>
        <p className="text-sm text-gray-400">IMDb-Werte lokal speichern oder zusätzlich Poster aktualisieren. Ein Cache-Lauf verändert keine Poster. Episoden ohne eigene IMDb-ID werden übersprungen.</p>
        <label className="flex gap-3 items-center text-sm"><input type="checkbox" checked={!!settings.imdb_direct?.enabled} onChange={e => setSettings(s => ({ ...s, imdb_direct: { ...s.imdb_direct, enabled: e.target.checked } }))} />IMDb-Datensatz für neue Overlays verwenden</label>
        <label className="flex gap-3 items-center text-sm"><input type="checkbox" checked={!!settings.imdb_direct?.auto_fetch} onChange={e => setSettings(s => ({ ...s, imdb_direct: { ...s.imdb_direct, auto_fetch: e.target.checked, auto_render: e.target.checked ? s.imdb_direct?.auto_render : false } }))} />Täglich IMDb-Wertungen im Cache aktualisieren</label>
        <label className="flex gap-3 items-center text-sm"><input type="checkbox" checked={!!settings.imdb_direct?.auto_render} onChange={e => setSettings(s => ({ ...s, imdb_direct: { ...s.imdb_direct, auto_fetch: e.target.checked || s.imdb_direct?.auto_fetch, auto_render: e.target.checked } }))} />Danach Poster bei geänderter oder noch nie angewendeter Wertung aktualisieren</label>
        {(settings.imdb_direct?.auto_fetch || settings.imdb_direct?.auto_render) && <label className="text-sm flex items-center gap-3">Stunde (Serverzeit) <input type="number" min="0" max="23" value={settings.imdb_direct?.hour ?? 4} onChange={e => setSettings(s => ({ ...s, imdb_direct: { ...s.imdb_direct, hour: Number(e.target.value) } }))} className="bg-gray-900 border border-gray-600 rounded p-1 w-16" /></label>}
        <div className="text-sm text-gray-300">Bibliotheken (keine Auswahl = alle):</div>
        <div className="flex flex-wrap gap-2">{libraries.filter(l => ['show', 'movie'].includes(l.type)).map(lib => {
          const selected = (settings.imdb_direct?.libraries || []).includes(lib.name)
          return <button key={lib.name} type="button" onClick={() => setSettings(s => {
            const previous = s.imdb_direct?.libraries || []
            return { ...s, imdb_direct: { ...s.imdb_direct, libraries: selected ? previous.filter(name => name !== lib.name) : [...previous, lib.name] } }
          })} className={`rounded px-3 py-1 border text-xs ${selected ? 'bg-blue-700 border-blue-500' : 'border-gray-600'}`}>{selected ? '✓ ' : ''}{lib.name}</button>
        })}</div>
        <div className="flex gap-3 flex-wrap">
          <button disabled={!settings.imdb_direct?.enabled || imdbSync?.is_running || saving} onClick={() => refreshImdb('ratings')} className="bg-violet-700 disabled:opacity-40 rounded px-4 py-2 text-sm">Nur Wertungen in Cache schreiben</button>
          <button disabled={!settings.imdb_direct?.enabled || imdbSync?.is_running || saving} onClick={() => refreshImdb('both')} className="bg-blue-600 disabled:opacity-40 rounded px-4 py-2 text-sm">Wertungen und Poster aktualisieren</button>
        </div>
        {imdbSync && <p className="text-sm text-gray-300">{imdbSync.phase} · {imdbSync.scanned} Plex-Einträge mit IMDb-ID · {imdbSync.matched} IMDb-Werte · {imdbSync.changed} Wertänderungen · {imdbSync.pending || 0} Poster ausstehend · {imdbSync.rendered} gerendert · {imdbSync.failed} fehlgeschlagen{imdbSync.updated_at ? ` · Datenstand ${new Date(imdbSync.updated_at).toLocaleString()}` : ''}</p>}
        {imdbSync?.is_running && <div role="progressbar" aria-valuenow={imdbSync.percent || 0} aria-valuemin="0" aria-valuemax="100" className="bg-gray-900 rounded h-5 relative overflow-hidden">
          <div className="bg-blue-600 h-full" style={{ width: `${imdbSync.percent || 0}%` }} />
          <span className="absolute inset-0 text-center text-xs text-white">{imdbSync.percent || 0}%</span>
        </div>}
        {(imdbError || imdbSync?.error) && <p role="alert" className="text-red-300 text-sm">{imdbError || imdbSync.error}</p>}
        <p className="text-xs text-gray-500">IMDb stellt den Datensatz für nicht kommerzielle Nutzung bereit; der Download kann entsprechend lange dauern.</p>
      </section>

      <section className="bg-gray-800 border border-gray-700 rounded-xl p-6 space-y-3">
        <h2 className="text-white font-semibold">Kometa-Übergang</h2>
        <p className="text-sm text-gray-400">Einträge mit dem Plex-Label „Overlay“ werden vor dem ersten Kometizarr-Render geschützt. Im Reiter „Konflikte“ kannst du sie einzeln prüfen.</p>
        <label className="text-sm flex gap-3 items-center"><input type="checkbox" checked={!!settings.kometa_conflicts?.auto_reset}
          onChange={e => setSettings(s => ({ ...s, kometa_conflicts: { ...s.kometa_conflicts, auto_reset: e.target.checked } }))} />
          Agent-Poster beim ersten Kometizarr-Lauf automatisch wählen
        </label>
        <p className="text-xs text-gray-500">Ist kein Agent-Poster vorhanden, wird das Item übersprungen. Das Kometa-Label wird erst nach erfolgreichem Rendern entfernt.</p>
        <label className="text-sm block">Kometa-Ordner mit Originalen (schreibgeschützt eingebunden, leer = automatisch /kometa/overlays):
          <input value={settings.kometa?.originals_dir || ''} placeholder="/kometa/overlays"
            onChange={e => setSettings(s => ({ ...s, kometa: { ...s.kometa, originals_dir: e.target.value } }))}
            className="mt-1 block w-full bg-gray-700 border border-gray-600 rounded px-2 py-1 text-sm" />
        </label>
        <label className="text-sm block">Abweichende Bibliotheksnamen in Kometa (eine Zeile pro Bibliothek: <code>Plex-Name = Kometa-Name</code>):
          <textarea rows={2} defaultValue={Object.entries(settings.kometa?.library_map || {}).map(([k, v]) => `${k} = ${v}`).join('\n')}
            onBlur={e => {
              const map = Object.fromEntries(e.target.value.split('\n').map(line => line.split('=').map(part => part.trim()))
                .filter(([k, v]) => k && v))
              setSettings(s => ({ ...s, kometa: { ...s.kometa, library_map: map } }))
            }}
            className="mt-1 block w-full bg-gray-700 border border-gray-600 rounded px-2 py-1 text-sm" />
        </label>
        <p className="text-xs text-gray-500">Bei einem Kometa-Konflikt wird zuerst Kometas gespeichertes Original verwendet, erst danach das Plex-Agent-Poster.</p>
        <label className="text-sm block">Wenn ein Overlay in Plex verloren geht (Metadaten aufgefrischt oder Poster gewechselt):
          <select value={settings.lost_overlay || 'adopt'} onChange={e => setSettings(s => ({ ...s, lost_overlay: e.target.value }))}
            className="mt-1 block w-full max-w-full bg-gray-700 border border-gray-600 rounded px-2 py-1 text-sm">
            <option value="adopt">Neues Poster übernehmen</option>
            <option value="restore">Altes Original behalten</option>
            <option value="report">Nur melden</option>
          </select>
        </label>
        <p className="text-xs text-gray-500">{{ adopt: 'Das neue Plex-Poster wird zum Original, dann wird das Overlay neu gerendert.', restore: 'Das gesicherte Original bleibt, das Overlay wird erneut hochgeladen.', report: 'Der Titel wird nur im Ergebnis gemeldet und nicht verändert.' }[settings.lost_overlay || 'adopt']}</p>
      </section>

      {/* ── Jellyfin ──────────────────────────────────────────────── */}
      <section className="bg-gray-800 border border-gray-700 rounded-xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-white font-semibold text-base">🪼 Auch in Jellyfin setzen</h2>
            <p className="text-xs text-gray-400 mt-1">Nach jedem Upload zu Plex bekommt der passende Jellyfin-Titel dasselbe Bild (Zuordnung über IMDb-, TMDB- oder TVDB-ID, Episoden über Staffel und Folge). Beim Wiederherstellen geht auch das Original an Jellyfin. Einmal eingeschaltet, überträgt der nächste Lauf alle vorhandenen Overlays, ohne Plex erneut hochzuladen. URL und API-Key stehen oben unter Verbindungen.</p>
          </div>
          <Toggle checked={!!settings.jellyfin?.enabled} onChange={v => setSettings(s => ({ ...s, jellyfin: { ...s.jellyfin, enabled: v } }))} />
        </div>
        {settings.jellyfin?.enabled && (
          <div className="space-y-3">
            {!settings.connections_info?.jellyfin_url?.source && <p className="text-xs text-amber-300">Jellyfin-URL und API-Key fehlen noch (Verbindungen).</p>}
            <label className="flex items-center gap-2 text-sm text-gray-300">
              <input type="checkbox" checked={settings.jellyfin?.episodes ?? true}
                onChange={e => setSettings(s => ({ ...s, jellyfin: { ...s.jellyfin, episodes: e.target.checked } }))} />
              Auch Episodenbilder
            </label>
            <div>
              <label className="text-xs text-gray-400 block mb-1.5">Bibliotheken <span className="text-gray-600">(angehakt = wird nach Jellyfin übertragen)</span></label>
              <div className="flex flex-wrap gap-2">
                {libraries.filter(lib => ['movie', 'show'].includes(lib.type)).map(lib => {
                  const excluded = (settings.jellyfin?.excluded_libraries || []).includes(lib.name)
                  return (
                    <button key={lib.name} type="button"
                      onClick={() => setSettings(s => {
                        const current = s.jellyfin?.excluded_libraries || []
                        return { ...s, jellyfin: { ...s.jellyfin, excluded_libraries: excluded ? current.filter(name => name !== lib.name) : [...current, lib.name] } }
                      })}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition border ${excluded ? 'bg-gray-800 border-gray-600 text-gray-500 line-through' : 'bg-blue-700/60 border-blue-500 text-blue-200'}`}>
                      {excluded ? '' : '✓ '}{lib.name}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ── Plex Webhook ──────────────────────────────────────────── */}
      <section className="bg-gray-800 border border-gray-700 rounded-xl p-6 space-y-4">
        <h2 className="text-white font-semibold text-base">🔗 Webhooks (Plex, Sonarr, Radarr)</h2>
        <p className="text-xs text-gray-400">
          Automatically trigger processing when new items are added.
          Plex: <strong className="text-gray-300">Settings → Webhooks</strong>.
          Sonarr/Radarr: <strong className="text-gray-300">Settings → Connect → Webhook</strong>, trigger „On Import“ and „On Upgrade“, method POST.
          Sonarr/Radarr report an import before Plex has scanned it; Kometizarr waits and retries for about half an hour.
        </p>

        {[['Plex', webhookUrl], ['Sonarr / Radarr', arrWebhookUrl]].map(([label, url]) => <div key={label}>
          <label className="text-xs text-gray-400 block mb-1">{label} URL</label>
          <div className="flex gap-2">
            <input readOnly value={url}
              className="flex-1 min-w-0 px-3 py-1.5 bg-gray-900 border border-gray-700 rounded text-sm text-gray-300 font-mono" />
            <button onClick={() => copyWebhookUrl(url)} aria-label={`${label} URL kopieren`}
              className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-sm text-white transition min-w-[2.5rem]">
              {copied === url ? '✓' : '📋'}
            </button>
          </div>
        </div>)}

        <div>
          <label className="text-xs text-gray-400 block mb-1" htmlFor="webhook-token">Token (optional; wenn gesetzt, muss es in der URL stehen)</label>
          <div className="flex gap-2">
            <input id="webhook-token" value={settings.webhook?.token || ''} placeholder="kein Token"
              onChange={e => setSettings(s => ({ ...s, webhook: { ...s.webhook, token: e.target.value.trim() } }))}
              className="flex-1 min-w-0 px-3 py-1.5 bg-gray-900 border border-gray-700 rounded text-sm text-gray-300 font-mono" />
            <button onClick={generateToken} className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-sm text-white">Erzeugen</button>
          </div>
          <p className="text-xs text-gray-500 mt-1">Nach dem Ändern speichern und die URLs in Plex, Sonarr und Radarr aktualisieren.</p>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-white">Enable webhook processing</p>
            <p className="text-xs text-gray-500 mt-0.5">Trigger overlay processing when new items are added</p>
          </div>
          <Toggle
            checked={settings.webhook?.enabled || false}
            onChange={v => setSettings(s => ({ ...s, webhook: { ...s.webhook, enabled: v } }))}
          />
        </div>

        {settings.webhook?.enabled && (
          <div>
            <label className="text-xs text-gray-400 block mb-1.5">
              Libraries <span className="text-gray-600">(none selected = all)</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {libraries.map(lib => {
                const checked = (settings.webhook?.libraries || []).includes(lib.name)
                return (
                  <button
                    key={lib.name}
                    type="button"
                    onClick={() => {
                      const libs = settings.webhook?.libraries || []
                      const next = checked ? libs.filter(l => l !== lib.name) : [...libs, lib.name]
                      setSettings(s => ({ ...s, webhook: { ...s.webhook, libraries: next } }))
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition border ${
                      checked
                        ? 'bg-blue-700/60 border-blue-500 text-blue-200'
                        : 'bg-gray-800 border-gray-600 text-gray-400 hover:border-gray-500'
                    }`}
                  >
                    {checked ? '✓ ' : ''}{lib.name}
                  </button>
                )
              })}
              {libraries.length === 0 && <span className="text-xs text-gray-500">No libraries loaded</span>}
            </div>
            {(settings.webhook?.libraries || []).length === 0 && (
              <p className="text-xs text-gray-600 mt-1">All libraries will be monitored</p>
            )}
          </div>
        )}
      </section>

      {/* ── Library Maintenance ───────────────────────────────────── */}
      <section className="bg-gray-800 border border-gray-700 rounded-xl p-6 space-y-6">
        <h2 className="text-white font-semibold text-base">🔧 Library Maintenance</h2>

        <div>
          <h3 className="text-sm font-medium text-gray-300 mb-2">Lokalen Bibliotheksindex aktualisieren</h3>
          <p className="text-xs text-gray-400 mb-3">Nur die ausgewählten Bibliotheken werden von Plex gelesen. Der Fortschritt bleibt auch unter „Aufgaben“ sichtbar.</p>
          <div className="flex flex-wrap gap-2 mb-3">{libraries.map(lib => { const checked = scanLibs.includes(lib.name); const s = scanStates[lib.name]; return <button key={lib.name} type="button" onClick={() => setScanLibs(p => checked ? p.filter(x => x !== lib.name) : [...p, lib.name])} className={`px-3 py-1 rounded-full text-xs border ${checked ? 'bg-blue-700/60 border-blue-500 text-blue-200' : 'bg-gray-800 border-gray-600 text-gray-400'}`}>{checked ? '✓ ' : ''}{lib.name}{s?.is_running ? ' ⏳' : ''}</button> })}</div>
          <button onClick={startLibraryScan} disabled={!scanLibs.length} className="px-4 py-1.5 bg-blue-600 disabled:bg-gray-700 rounded text-sm text-white">Bibliotheken scannen</button>
          {scanLibs.map(name => { const s = scanStates[name]; if (!s) return null; const pct = s.total ? Math.round((s.scanned / s.total) * 100) : 0; return <div key={name} className="mt-3 text-xs text-gray-300"><div className="flex justify-between"><span>{name}</span><span>{s.scanned || 0} / {s.total || '…'} ({pct}%)</span></div><div className="h-1.5 bg-gray-700 rounded mt-1"><div className="h-1.5 bg-blue-500 rounded" style={{width: `${pct}%`}} /></div>{s.error && <div className="text-red-400 mt-1">{s.error}</div>}</div> })}
        </div>

        <hr className="border-gray-700" />

        {/* Fetch Fresh Posters */}
        <div>
          <h3 className="text-sm font-medium text-gray-300 mb-2">Fetch Fresh Posters</h3>
          <p className="text-xs text-gray-400 mb-3">
            Resets each item's active poster to the original TMDB/agent poster (same as "Reset Plex" in the library browser):
            the clean poster is saved as the new backup original, the Kometa <code>Overlay</code> label is removed and
            the item is rendered again on the next run. Runs as a queued task.
          </p>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-gray-400 block mb-1.5">Libraries</label>
              <div className="flex flex-wrap gap-2">
                {libraries.map(lib => {
                  const checked = freshLibs.includes(lib.name)
                  return (
                    <button
                      key={lib.name}
                      type="button"
                      onClick={() => {
                        setFreshLibs(prev => checked ? prev.filter(l => l !== lib.name) : [...prev, lib.name])
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition border ${
                        checked
                          ? 'bg-amber-700/60 border-amber-500 text-amber-200'
                          : 'bg-gray-800 border-gray-600 text-gray-400 hover:border-gray-500'
                      }`}
                    >
                      {checked ? '✓ ' : ''}{lib.name}
                    </button>
                  )
                })}
                {libraries.length === 0 && <span className="text-xs text-gray-500">No libraries loaded</span>}
              </div>
            </div>
            <button onClick={() => setShowFreshConfirm(true)} disabled={freshLibs.length === 0 || freshStatus?.is_running}
              className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-sm font-semibold rounded transition">
              {freshStatus?.is_running ? '⏳ Running…' : '↺ Fetch Fresh Posters'}
            </button>
          </div>

          {freshStatus?.is_running && (
            <div className="mt-3 space-y-1">
              <div className="flex justify-between text-xs text-gray-400">
                <span>{freshStatus.current_item || '…'}</span>
                <span>{freshStatus.progress}/{freshStatus.total}</span>
              </div>
              <div className="w-full bg-gray-700 rounded-full h-1.5">
                <div className="bg-amber-500 h-1.5 rounded-full transition-all"
                  style={{ width: freshStatus.total ? `${(freshStatus.progress / freshStatus.total) * 100}%` : '0%' }} />
              </div>
            </div>
          )}

          {freshStatus && !freshStatus.is_running && freshStatus.total > 0 && (
            <p className="text-xs text-green-400 mt-2">✓ Done — {freshStatus.restored} reset, {freshStatus.failed} failed</p>
          )}

          <WarningBox>
            Previously uploaded original backups are replaced by the current agent poster. Use this when posters in Plex
            are broken or still show Kometa artwork.
          </WarningBox>
        </div>

        <hr className="border-gray-700" />

        {/* Delete Backups */}
        <div>
          <h3 className="text-sm font-medium text-gray-300 mb-2">Delete Backups</h3>
          <p className="text-xs text-gray-400 mb-3">
            Permanently deletes all backed-up original posters for the selected library.
          </p>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-gray-400 block mb-1.5">Libraries</label>
              <div className="flex flex-wrap gap-2">
                {libraries.map(lib => {
                  const checked = deleteLibs.includes(lib.name)
                  return (
                    <button
                      key={lib.name}
                      type="button"
                      onClick={() => {
                        setDeleteLibs(prev => checked ? prev.filter(l => l !== lib.name) : [...prev, lib.name])
                        setDeleteResult(null)
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition border ${
                        checked
                          ? 'bg-red-700/60 border-red-500 text-red-200'
                          : 'bg-gray-800 border-gray-600 text-gray-400 hover:border-gray-500'
                      }`}
                    >
                      {checked ? '✓ ' : ''}{lib.name}
                    </button>
                  )
                })}
                {libraries.length === 0 && <span className="text-xs text-gray-500">No libraries loaded</span>}
              </div>
            </div>
            <button onClick={() => setShowDeleteConfirm(true)} disabled={deleteLibs.length === 0}
              className="px-4 py-1.5 bg-red-700 hover:bg-red-600 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-sm font-semibold rounded transition">
              🗑 Delete Backups
            </button>
          </div>

          {deleteResult && (
            <p className={`text-xs mt-2 ${deleteResult.error ? 'text-red-400' : 'text-green-400'}`}>
              {deleteResult.error ? `✗ ${deleteResult.error}` : `✓ Deleted ${deleteResult.items} backup(s)`}
            </p>
          )}

          <WarningBox>
            Deleting backups while overlays are active on your posters will cause <strong className="text-yellow-200">double overlays</strong> if
            you re-process without fetching fresh posters first. Only use this in case of problems, and always combine with
            <strong className="text-yellow-200"> Fetch Fresh Posters</strong>.
          </WarningBox>
        </div>
      </section>

      {/* One save for every setting above; actions (scans, resets) run on their own buttons */}
      <div className="sticky bottom-0 z-30 -mx-4 sm:mx-0 bg-gray-900/95 border-t sm:border border-gray-700 sm:rounded-xl px-4 py-3 flex flex-wrap items-center gap-3 shadow-lg">
        <span className={`text-sm mr-auto ${savedMsg.startsWith('✗') ? 'text-red-400' : savedMsg ? 'text-green-400' : dirty ? 'text-amber-300' : 'text-gray-500'}`} role="status">
          {savedMsg || (dirty ? 'Ungespeicherte Änderungen' : 'Alle Änderungen gespeichert')}
        </span>
        {dirty && <button type="button" disabled={saving} onClick={() => {
          setSettings(s => ({ ...s, ...Object.fromEntries(EDITABLE.map((key, i) => [key, JSON.parse(baseline)[i]])) }))
        }} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 disabled:opacity-40 rounded text-sm text-white">Verwerfen</button>}
        <button type="button" onClick={saveAll} disabled={saving || !dirty}
          className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:text-gray-400 rounded text-sm text-white font-semibold transition">
          {saving ? 'Speichere…' : 'Einstellungen speichern'}
        </button>
      </div>

      {/* Confirmation modals */}
      {showFreshConfirm && (
        <ConfirmModal
          title={`Fetch Fresh Posters — ${freshLibs.join(', ')}`}
          warning="Fetching fresh posters while backups are present will cause Kometizarr to skip those items on the next run. Only use this in case of problems, and always combine with Delete Backups. Proceed anyway?"
          confirmLabel="Fetch Fresh Posters"
          onConfirm={startFreshPosters}
          onCancel={() => setShowFreshConfirm(false)}
        />
      )}

      {showDeleteConfirm && (
        <ConfirmModal
          title={`Delete Backups — ${deleteLibs.join(', ')}`}
          warning="Deleting backups while overlays are active will cause double overlays if you re-process without fetching fresh posters first. Only use this in case of problems, and always combine with Fetch Fresh Posters. Proceed anyway?"
          confirmLabel="Delete Backups"
          requireTyped="DELETE"
          onConfirm={deleteBackups}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}
    </div>
  )
}
