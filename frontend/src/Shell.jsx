import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { MessageSquare, Plus, Settings as SettingsIcon } from 'lucide-react'
import { api } from './api'
import { ago } from './time'
import './theme.css'

const RAIL_WIDTH = 248

function RailLink({ to, children, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className="ra-rail-item"
      style={{
        display: 'flex', alignItems: 'center', gap: 10, padding: '7px 14px', margin: '1px 8px',
        borderRadius: 'var(--radius-row)', color: 'var(--rail-text)', textDecoration: 'none',
        fontSize: 'var(--t-13-5)', lineHeight: '20px',
      }}
    >
      {children}
    </NavLink>
  )
}

export default function Shell() {
  const navigate = useNavigate()
  const [threads, setThreads] = useState([])
  const [loadError, setLoadError] = useState(null)

  const reloadThreads = useCallback(() => {
    api.threads().then((list) => { setThreads(list); setLoadError(null) }, (e) => setLoadError(e.message))
  }, [])

  useEffect(reloadThreads, [reloadThreads])

  const newThread = async () => {
    const { id } = await api.newThread()
    navigate(`/t/${encodeURIComponent(id)}`)
  }

  return (
    <div className="ra" style={{ display: 'flex', height: '100vh' }}>
      <nav style={{ width: RAIL_WIDTH, flex: '0 0 auto', display: 'flex', flexDirection: 'column', background: 'var(--rail)', color: 'var(--rail-text)' }}>
        <div style={{ padding: '20px 22px 14px', fontFamily: 'var(--font-display)', fontSize: 'var(--t-18)', color: 'var(--rail-ink)' }}>
          Research Assistant
        </div>
        <button
          type="button"
          onClick={newThread}
          className="ra-rail-item"
          style={{
            display: 'flex', alignItems: 'center', gap: 10, margin: '0 8px 10px', padding: '8px 14px',
            border: '1px solid var(--rail-line)', borderRadius: 'var(--radius-row)', color: 'var(--rail-ink)',
            fontSize: 'var(--t-13-5)', cursor: 'pointer', background: 'transparent',
          }}
        >
          <Plus size={15} /> New thread
        </button>

        <div style={{ padding: '8px 22px 6px', fontSize: 'var(--t-12)', textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--rail-dim)' }}>
          Threads
        </div>
        <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 8 }}>
          {loadError && <div style={{ padding: '4px 22px', fontSize: 'var(--t-12-5)', color: 'var(--rail-dim)' }}>Could not load threads: {loadError}</div>}
          {!loadError && threads.length === 0 && (
            <div style={{ padding: '4px 22px', fontSize: 'var(--t-12-5)', color: 'var(--rail-dim)' }}>No threads yet</div>
          )}
          {threads.map((t) => (
            <RailLink key={t.id} to={`/t/${encodeURIComponent(t.id)}`}>
              <MessageSquare size={14} style={{ flex: '0 0 auto' }} />
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.id}</span>
              <span style={{ fontSize: 'var(--t-12)', color: 'var(--rail-dim)' }} title={`${t.message_count} messages`}>
                {ago(t.last_activity)}
              </span>
            </RailLink>
          ))}
        </div>

        <div style={{ borderTop: '1px solid var(--rail-line)', padding: '8px 0' }}>
          <RailLink to="/settings"><SettingsIcon size={15} /> Settings</RailLink>
        </div>
      </nav>

      <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <Outlet context={{ reloadThreads, newThread }} />
      </main>
    </div>
  )
}
