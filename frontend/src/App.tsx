import React, { useState } from 'react'
import { ChatSimulator } from './components/ChatSimulator'
import { BackOffice } from './components/BackOffice'

type Tab = 'chat' | 'queue' | 'transcripts' | 'dashboard' | 'outbox' | 'config'

export function App() {
  const [tab, setTab] = useState<Tab>('chat')
  const [token, setToken] = useState<string | null>(null)
  const [user, setUser] = useState<any>(null)

  return (
    <div>
      <header className="topbar">
        <div>
          <strong>HAVI CS AI</strong> <span style={{ fontSize: 12, color: '#94a3b8' }}>Inbound Voice-Simulated Demo</span>
        </div>
        <nav>
          <button className={tab === 'chat' ? 'active' : ''} onClick={() => setTab('chat')}>Call Simulator</button>
          <button className={tab === 'queue' ? 'active' : ''} onClick={() => setTab('queue')}>CS Live Queue</button>
          <button className={tab === 'transcripts' ? 'active' : ''} onClick={() => setTab('transcripts')}>Transcripts</button>
          <button className={tab === 'dashboard' ? 'active' : ''} onClick={() => setTab('dashboard')}>Dashboard</button>
          <button className={tab === 'outbox' ? 'active' : ''} onClick={() => setTab('outbox')}>Outbox &amp; Purge</button>
          <button className={tab === 'config' ? 'active' : ''} onClick={() => setTab('config')}>Config</button>
          <a href="http://127.0.0.1:4000" target="_blank" rel="noreferrer" style={{ color: '#93c5fd', fontSize: 13, padding: '6px 10px' }}>
            SAP C4C (Fiori) ↗
          </a>
        </nav>
      </header>
      {tab === 'chat' ? (
        <ChatSimulator adminToken={user?.role === 'admin' ? token : null} />
      ) : (
        <BackOffice
          tab={tab}
          token={token}
          user={user}
          onLogin={(t, u) => {
            setToken(t)
            setUser(u)
          }}
        />
      )}
    </div>
  )
}

export default App
