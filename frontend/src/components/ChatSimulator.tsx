import React, { useEffect, useState } from 'react'

interface PhoneOption {
  label: string
  phone: string
  customer_number: string
  edge_case: string
}

interface ChatMessage {
  role: 'caller' | 'agent'
  text: string
}

interface Props {
  adminToken: string | null
}

export const ChatSimulator: React.FC<Props> = ({ adminToken }) => {
  const [market, setMarket] = useState('UK')
  const [phones, setPhones] = useState<PhoneOption[]>([])
  const [selectedPhone, setSelectedPhone] = useState('')
  const [customPhone, setCustomPhone] = useState('')
  const [simDatetime, setSimDatetime] = useState('')
  const [simFailTransfer, setSimFailTransfer] = useState(false)
  const [useFakeLLM, setUseFakeLLM] = useState(false)
  const [showDebug, setShowDebug] = useState(true)

  const [interactionId, setInteractionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const [ended, setEnded] = useState(false)
  const [agentState, setAgentState] = useState('START')
  const [debug, setDebug] = useState<Record<string, any>>({})
  const [events, setEvents] = useState<any[]>([])
  const [rating, setRating] = useState<number | null>(null)

  const [faults, setFaults] = useState({ create_fails: false, update_fails: false, query_fails: false, latency_ms: 0 })

  useEffect(() => {
    fetch(`/api/simulator/phones?market=${market}`)
      .then((r) => r.json())
      .then((data) => {
        setPhones(data)
        if (data.length > 0) setSelectedPhone(data[0].phone)
      })
      .catch(() => {})
  }, [market])

  const refreshEvents = async (id: string) => {
    const res = await fetch(`/api/chat/events/${id}`)
    if (res.ok) setEvents(await res.json())
  }

  const startCall = async () => {
    setTyping(true)
    setMessages([])
    setRating(null)
    setEnded(false)
    const phone = customPhone.trim() || selectedPhone
    const res = await fetch('/api/chat/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        market,
        simulated_caller_phone: phone || null,
        simulated_datetime: simDatetime.trim() || null,
        simulate_transfer_failure: simFailTransfer,
        use_fake_llm: useFakeLLM,
      }),
    })
    const data = await res.json()
    setInteractionId(data.interaction_id)
    setMessages([{ role: 'agent', text: data.text }])
    setAgentState(data.state)
    setDebug(data.metadata || {})
    setEnded(Boolean(data.ended))
    setTyping(false)
    refreshEvents(data.interaction_id)
  }

  const sendTurn = async () => {
    if (!interactionId || !input.trim() || ended) return
    const text = input.trim()
    setInput('')
    setMessages((m) => [...m, { role: 'caller', text }])
    setTyping(true)
    try {
      const res = await fetch('/api/chat/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ interaction_id: interactionId, text, use_fake_llm: useFakeLLM }),
      })
      const raw = await res.text()
      let data: any = {}
      try { data = JSON.parse(raw) } catch { data = { detail: raw } }
      if (!res.ok) {
        setMessages((m) => [...m, { role: 'agent', text: `⚠️ Error (${res.status}): ${data.detail || 'Request failed'}` }])
        return
      }
      setMessages((m) => [...m, { role: 'agent', text: data.text }])
      setAgentState(data.state)
      setDebug(data.metadata || {})
      setEnded(Boolean(data.ended))
      refreshEvents(interactionId)
    } catch (err: any) {
      setMessages((m) => [...m, { role: 'agent', text: `⚠️ Network error: ${err?.message || err}` }])
    } finally {
      setTyping(false)
    }
  }

  const endCall = async () => {
    if (!interactionId || ended) return
    const res = await fetch('/api/chat/end', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ interaction_id: interactionId }),
    })
    const data = await res.json()
    if (!res.ok) {
      setMessages((m) => [...m, { role: 'agent', text: `⚠️ Error (${res.status}): ${data.detail || 'Request failed'}` }])
      setTyping(false)
      return
    }
    setMessages((m) => [...m, { role: 'agent', text: data.text }])
    setAgentState(data.state)
    setDebug(data.metadata || {})
    setEnded(true)
    refreshEvents(interactionId)
  }

  const sendRating = async (stars: number) => {
    if (!interactionId) return
    setRating(stars)
    await fetch('/api/chat/rate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ interaction_id: interactionId, market, rating: stars }),
    })
    refreshEvents(interactionId)
  }

  const toggleFault = async (key: 'create_fails' | 'update_fails' | 'query_fails') => {
    if (!adminToken) return
    const next = { ...faults, [key]: !faults[key] }
    setFaults(next)
    await fetch('/api/backoffice/faults', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify(next),
    })
  }

  return (
    <div className="sim-grid" style={{ gridTemplateColumns: showDebug ? '300px 1fr 370px' : '300px 1fr' }}>
      {/* Left: Call Simulator Controls */}
      <div className="panel">
        <h3 style={{ marginTop: 0 }}>Call Simulator</h3>
        <div className="panel-scroll">
          <div className="field">
            <label>Market</label>
            <select value={market} onChange={(e) => setMarket(e.target.value)}>
              {['UK', 'DE', 'IT', 'PL', 'NL', 'ES', 'SE'].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Seeded Caller Phone (Edge Cases)</label>
            <select value={selectedPhone} onChange={(e) => setSelectedPhone(e.target.value)}>
              {phones.map((p, idx) => (
                <option key={idx} value={p.phone}>{p.label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Override Phone (Free Text)</label>
            <input placeholder="+49 ..." value={customPhone} onChange={(e) => setCustomPhone(e.target.value)} />
          </div>
          <div className="field">
            <label>Simulated Date/Time (ISO, optional)</label>
            <input placeholder="2026-12-25T10:00:00+01:00" value={simDatetime} onChange={(e) => setSimDatetime(e.target.value)} />
          </div>
          <div className="field">
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" style={{ width: 'auto' }} checked={simFailTransfer} onChange={(e) => setSimFailTransfer(e.target.checked)} />
              Simulate Failed Transfer
            </label>
          </div>
          <div className="field">
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" style={{ width: 'auto' }} checked={useFakeLLM} onChange={(e) => setUseFakeLLM(e.target.checked)} />
              Use Deterministic FakeLLM (Offline)
            </label>
          </div>

          <button className="btn" style={{ width: '100%', marginBottom: 8 }} onClick={startCall}>
            {interactionId ? 'Start New Call' : 'Start Inbound Call'}
          </button>
          <button className="btn secondary" style={{ width: '100%', marginBottom: 14 }} onClick={() => setShowDebug((s) => !s)}>
            {showDebug ? 'Hide Debug Panel' : 'Show Debug Panel'}
          </button>

          {adminToken && (
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 10 }}>
              <strong style={{ fontSize: 12 }}>C4C Fault Toggles (Admin)</strong>
              {(['create_fails', 'update_fails', 'query_fails'] as const).map((k) => (
                <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, marginTop: 6 }}>
                  <input type="checkbox" checked={faults[k]} onChange={() => toggleFault(k)} />
                  {k}
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Centre: Chat Window */}
      <div className="panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
          <div>
            <strong>Inbound Call</strong>{' '}
            {interactionId && <span className="badge">{agentState}</span>}
          </div>
          <div>
            <button className="btn danger" disabled={!interactionId || ended} onClick={endCall}>
              End Call
            </button>
          </div>
        </div>

        <div className="chat-messages">
          {messages.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              <div style={{ fontSize: 10, opacity: 0.75, marginBottom: 2 }}>
                {m.role === 'caller' ? 'Caller' : 'AI Agent'}
              </div>
              {m.text}
            </div>
          ))}
          {typing && <div className="msg agent"><em>Agent is typing…</em></div>}
        </div>

        {ended && interactionId && (
          <div style={{ padding: '8px 0', borderTop: '1px solid #e2e8f0', fontSize: 13 }}>
            <span>Rate this call (optional): </span>
            {[1, 2, 3, 4, 5].map((s) => (
              <button
                key={s}
                className="btn secondary"
                style={{ marginRight: 4, padding: '4px 8px', background: rating === s ? '#2563eb' : undefined }}
                onClick={() => sendRating(s)}
              >
                {s} ★
              </button>
            ))}
          </div>
        )}

        <div className="chat-input-row">
          <input
            placeholder={interactionId ? 'Type what the restaurant caller says…' : 'Click "Start Inbound Call" first'}
            value={input}
            disabled={!interactionId || ended}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && sendTurn()}
          />
          <button className="btn" disabled={!interactionId || ended} onClick={sendTurn}>Send</button>
        </div>
      </div>

      {/* Right: Explainability / Debug Panel */}
      {showDebug && (
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Debug &amp; Explainability</h3>
          <div className="panel-scroll">
            <div className="kv"><strong>Interaction ID:</strong> <code>{interactionId || '-'}</code></div>
            <div className="kv"><strong>State:</strong> <span className="badge">{agentState}</span></div>
            <div className="kv"><strong>In Service Hours:</strong> {String(debug.in_service_hours ?? '-')}</div>
            <div className="kv"><strong>ID Status:</strong> {debug.identification_status || '-'} ({debug.confirmed_customer || 'none'})</div>
            <div className="kv"><strong>Intent:</strong> {debug.current_intent || '-'}</div>
            <div className="kv"><strong>Read-back Attempts:</strong> {debug.readback_attempts ?? 0}</div>
            <div className="kv"><strong>Handover Reason:</strong> {debug.handover_reason || '-'}</div>

            <div className="kv" style={{ marginTop: 8 }}>
              <strong>SRs Created / Updated:</strong>
              <div style={{ marginTop: 4 }}>
                {(debug.created_sr_ids || []).map((id: string) => (
                  <a key={id} href={`http://127.0.0.1:8001/ui`} target="_blank" rel="noreferrer" className="badge" style={{ marginRight: 4 }}>
                    SR #{id} ↗
                  </a>
                ))}
                {(debug.updated_sr_ids || []).map((id: string) => (
                  <a key={id} href={`http://127.0.0.1:8001/ui`} target="_blank" rel="noreferrer" className="badge" style={{ marginRight: 4, background: '#fef3c7', color: '#92400e' }}>
                    Updated #{id} ↗
                  </a>
                ))}
              </div>
            </div>

            <div className="kv" style={{ marginTop: 8 }}><strong>Slots:</strong></div>
            <pre>{JSON.stringify(debug.slots || {}, null, 2)}</pre>

            <div className="kv"><strong>Tool Calls (Last Turn):</strong></div>
            <pre>{JSON.stringify(debug.tool_calls || [], null, 2)}</pre>

            <div className="kv"><strong>Events Stream ({events.length}):</strong></div>
            <pre>{JSON.stringify(events.slice(-8), null, 2)}</pre>
          </div>
        </div>
      )}
    </div>
  )
}
