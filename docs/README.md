# HAVI Customer Service Conversational AI Agent (Local Demo)

Complete, runnable, **fully local** inbound text-simulated voice agent for HAVI Customer Service across 6 European markets (`DE`, `IT`, `PL`, `NL`, `ES`, `SE`).

## Prerequisites
- Python 3.11+
- Node.js 18+ & npm
- [Ollama](https://ollama.com/) (for live local LLM inference):
  ```bash
  ollama pull qwen2.5:7b-instruct
  ```
  *(Note: unit tests and offline evaluation can also run deterministically using `FakeLLMProvider` without a running Ollama server.)*

## Setup

### macOS / Linux
```bash
make setup
make seed
```

### Windows (PowerShell)
```powershell
.\scripts\havi.ps1 setup
.\scripts\havi.ps1 seed
```

## Run All Services
Starts Mock SAP C4C (`:8001`), Agent Backend (`:8000`), and React UI (`:5173`):
- macOS / Linux: `make run`
- Windows: `.\scripts\havi.ps1 run`

Open:
- **Call Simulator & Back-Office UI:** http://127.0.0.1:5173
- **Mock SAP C4C UI:** http://127.0.0.1:8001/ui

## Demo RBAC Credentials (`REQ-SEC-01`)
| Username | Password | Role | Scope |
|---|---|---|---|
| `admin` | `havi-admin` | `admin` | All markets, config viewer, fault toggles, outbox, purge |
| `analyst` | `havi-analyst` | `analyst` | Dashboard & masked metrics only |
| `cs_de` (or `cs_it`, `cs_pl`, `cs_nl`, `cs_es`, `cs_se`) | `havi-cs-de` (etc.) | `cs_agent` | Own market CS live queue, SRs, transcripts |

## Testing & Evaluation
- Unit & integration tests: `make test` (or `.\scripts\havi.ps1 test`)
- Multilingual evaluation suite: `make eval` (or `.\scripts\havi.ps1 eval`), outputs HTML & JSON reports to `backend/eval/reports/`
- Retention purge job: `make purge` (or `.\scripts\havi.ps1 purge`)
