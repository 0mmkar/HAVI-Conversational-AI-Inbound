import React, { useEffect, useState } from 'react'

interface Props {
  tab: 'queue' | 'transcripts' | 'dashboard' | 'outbox' | 'config'
  token: string | null
  user: any
  onLogin: (token: string, user: any) => void
}

export const BackOffice: React.FC<Props> = ({ tab, token, user, onLogin }) => {
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('havi-admin')
  const [loginErr, setLoginErr] = useState('')

  const [queue, setQueue] = useState<any[]>([])
  const [sessions, setSessions] = useState<any[]>([])
  const [selectedTranscript, setSelectedTranscript] = useState<any | null>(null)
  const [searchId, setSearchId] = useState('')
  const [dashboard, setDashboard] = useState<any | null>(null)
  const [outbox, setOutbox] = useState<any[]>([])
  const [configData, setConfigData] = useState<any | null>(null)
  const [statusMsg, setStatusMsg] = useState('')

  const doLogin = async () => {
    setLoginErr('')
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    })
    if (!res.ok) {
      setLoginErr('Invalid credentials')
      return
    }
    const data = await res.json()
    onLogin(data.token, data.user)
  }

  const loadTab = async () => {
    if (!token) return
    const headers = { Authorization: `Bearer ${token}` }
    setStatusMsg('')
    if (tab === 'queue') {
      const r = await fetch('/api/backoffice/queue', { headers })
      if (r.ok) setQueue(await r.json())
      else setStatusMsg('Not authorized for CS Queue.')
    } else if (tab === 'transcripts') {
      const q = searchId ? `?interaction_id=${encodeURIComponent(searchId)}` : ''
      const r = await fetch(`/api/backoffice/transcripts${q}`, { headers })
      if (r.ok) setSessions(await r.json())
      else setStatusMsg('Not authorized for Transcripts.')
    } else if (tab === 'dashboard') {
      const r = await fetch('/api/backoffice/dashboard', { headers })
      if (r.ok) setDashboard(await r.json())
    } else if (tab === 'outbox') {
      const r = await fetch('/api/backoffice/outbox', { headers })
      if (r.ok) setOutbox(await r.json())
      else setStatusMsg('Admin role required for Outbox.')
    } else if (tab === 'config') {
      const r = await fetch('/api/backoffice/config', { headers })
      if (r.ok) setConfigData(await r.json())
      else setStatusMsg('Admin role required for Config Viewer.')
    }
  }

  useEffect(() => {
    loadTab()
  }, [tab, token])

  if (!token) {
    return (
      <div style={{ maxWidth: 400, margin: '40px auto', background: '#fff', padding: 20, borderRadius: 10 }}>
        <h3 style={{ marginTop: 0 }}>Back-Office Login (Local RBAC)</h3>
        <p style={{ fontSize: 12, color: '#64748b' }}>
          Demo accounts: <code>admin / havi-admin</code>, <code>analyst / havi-analyst</code>, <code>cs_de / havi-cs-de</code>
        </p>
        <div className="field">
          <label>Username</label>
          <input value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>
        <div className="field">
          <label>Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {loginErr && <p style={{ color: '#dc2626', fontSize: 13 }}>{loginErr}</p>}
        <button className="btn" onClick={doLogin}>Sign In</button>
      </div>
    )
  }

  return (
    <div style={{ padding: 20, maxWidth: 1300, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <strong>Signed in as:</strong> {user?.username} (<span className="badge">{user?.role}</span>)
        </div>
        <button className="btn secondary" onClick={loadTab}>Refresh</button>
      </div>
      {statusMsg && <p style={{ color: '#b45309' }}>{statusMsg}</p>}

      {tab === 'queue' && (
        <table>
          <thead>
            <tr><th>ID</th><th>Market</th><th>Queue</th><th>Customer</th><th>Intent</th><th>Priority</th><th>Reason</th><th>SRs</th><th>Summary</th></tr>
          </thead>
          <tbody>
            {queue.map((q) => (
              <tr key={q.id}>
                <td>{q.id}</td>
                <td>{q.market}</td>
                <td>{q.team_name}</td>
                <td>{q.customer_id} {q.is_dummy_customer && <span className="badge">DUMMY</span>}</td>
                <td>{q.intent}</td>
                <td><span className="badge">{q.priority}</span></td>
                <td>{q.handover_reason}</td>
                <td>{(q.sr_ids || []).join(', ')}</td>
                <td>{q.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {tab === 'transcripts' && (
        <div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input placeholder="Search by interaction_id" value={searchId} onChange={(e) => setSearchId(e.target.value)} style={{ padding: 7, width: 320 }} />
            <button className="btn" onClick={loadTab}>Search</button>
          </div>
          <table>
            <thead>
              <tr><th>Interaction ID</th><th>Market</th><th>Language</th><th>Status</th><th>Created</th><th>Action</th></tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.interaction_id}>
                  <td><code>{s.interaction_id}</code></td>
                  <td>{s.market}</td>
                  <td>{s.language}</td>
                  <td>{s.status}</td>
                  <td>{s.created_at}</td>
                  <td>
                    <button className="btn secondary" onClick={async () => {
                      const r = await fetch(`/api/backoffice/transcripts/${s.interaction_id}`, { headers: { Authorization: `Bearer ${token}` } })
                      if (r.ok) setSelectedTranscript(await r.json())
                    }}>View</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {selectedTranscript && (
            <div style={{ marginTop: 16, background: '#fff', padding: 16, borderRadius: 8 }}>
              <h4>Transcript: {selectedTranscript.interaction_id}</h4>
              <pre>{JSON.stringify(selectedTranscript.turns, null, 2)}</pre>
            </div>
          )}
        </div>
      )}

      {tab === 'dashboard' && dashboard && (
        <div>
          <div className="card-grid">
            <div className="stat-card"><div className="val">{dashboard.total_conversations}</div><div className="lbl">Total Conversations</div></div>
            <div className="stat-card"><div className="val">{dashboard.sr_creation_success_rate_pct}%</div><div className="lbl">SR Creation Success Rate</div></div>
            <div className="stat-card"><div className="val">{dashboard.outbox_backlog}</div><div className="lbl">Outbox Backlog</div></div>
            <div className="stat-card"><div className="val">{dashboard.handover_rate_pct}%</div><div className="lbl">Handover Rate</div></div>
            <div className="stat-card"><div className="val">{dashboard.duplicate_detection_rate_pct}%</div><div className="lbl">Duplicate Detection Rate</div></div>
            <div className="stat-card"><div className="val">{dashboard.after_hours_share_pct}%</div><div className="lbl">After-Hours Share</div></div>
            <div className="stat-card"><div className="val">{dashboard.turn_latency_p50_ms} / {dashboard.turn_latency_p95_ms} ms</div><div className="lbl">Turn Latency (p50 / p95)</div></div>
            <div className="stat-card"><div className="val">{dashboard.business_benefit_automation_rate_pct}%</div><div className="lbl">Automation Rate (Business Benefit Only)</div></div>
          </div>
          <p style={{ fontSize: 12, color: '#475569' }}><strong>Note:</strong> {dashboard.voice_latency_target_note}</p>
          <pre>{JSON.stringify(dashboard, null, 2)}</pre>
        </div>
      )}

      {tab === 'outbox' && (
        <div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <button className="btn" onClick={async () => {
              await fetch('/api/backoffice/outbox/reconcile', { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
              loadTab()
            }}>Reconcile Pending Now</button>
            <button className="btn secondary" onClick={async () => {
              const r = await fetch('/api/backoffice/purge', { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
              setStatusMsg('Purge executed: ' + JSON.stringify(await r.json()))
            }}>Run Retention Purge</button>
          </div>
          <table>
            <thead>
              <tr><th>ID</th><th>Idempotency Key</th><th>Market</th><th>Status</th><th>Attempts</th><th>Created SR</th><th>Last Error</th></tr>
            </thead>
            <tbody>
              {outbox.map((o) => (
                <tr key={o.id}>
                  <td>{o.id}</td>
                  <td><code>{o.idempotency_key}</code></td>
                  <td>{o.market}</td>
                  <td><span className="badge">{o.status}</span></td>
                  <td>{o.attempts}</td>
                  <td>{o.created_sr_id || '-'}</td>
                  <td>{o.last_error}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'config' && configData && (
        <pre>{JSON.stringify(configData, null, 2)}</pre>
      )}
    </div>
  )
}
