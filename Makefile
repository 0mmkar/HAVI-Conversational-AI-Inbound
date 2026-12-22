PYTHON ?= .venv/bin/python
PIP ?= .venv/bin/pip

.PHONY: setup seed run test eval purge

setup:
	python3 -m venv .venv
	$(PIP) install --upgrade pip
	$(PIP) install -r requirements.txt
	cd frontend && npm install
	cp -n .env.example .env || true

seed:
	$(PYTHON) -m backend.seed.generate_all
	$(PYTHON) -m backend.seed.validate_seed
	$(PYTHON) -m mock_c4c.seed

run:
	@echo "Starting Mock C4C (8001), Backend (8000), and Frontend (5173)..."
	$(PYTHON) -m uvicorn mock_c4c.app:app --port 8001 --reload & \
	$(PYTHON) -m uvicorn backend.api.main:app --port 8000 --reload & \
	cd frontend && npm run dev

test:
	$(PYTHON) -m pytest --cov=backend/agent --cov=backend/adapters --cov-report=term-missing

eval:
	$(PYTHON) -m backend.eval.runner

purge:
	$(PYTHON) -m backend.agent.purge_cli
