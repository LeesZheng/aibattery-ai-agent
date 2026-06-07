# AIBattery AI Agent

Scenario-aware battery material recommendation platform built with a FastAPI backend and a vanilla HTML/CSS/JavaScript frontend.

This repository is a curated public version of an independent project completed from October 2025 to January 2026. The goal was to convert application requirements such as cycle life, rate capability, safety, temperature range and cost into explainable battery-material recommendations.

## Highlights

- Built an end-to-end recommendation workflow: scenario input -> objective weighting -> material scoring -> visualization -> recommendation narrative.
- Supports 16 preset battery application scenarios, including AI data centers, eVTOL, grid frequency regulation and mining vehicles.
- Provides REST API endpoints for scenario lists, preset recommendations and custom scenario analysis.
- Integrates DeepSeek-compatible LLM analysis through environment variables, with rule-based fallback when no API key is configured.
- Includes radar and comparison views for explaining scenario weights and material tradeoffs.
- Verification record: 36 UI/UX checks, 34 passed, 94.4% pass rate.

## Why This Project Matters

The system is structurally similar to decision-support workflows in finance:

1. Parse a scenario and its constraints.
2. Infer weighted objectives.
3. Score alternatives under multi-factor tradeoffs.
4. Explain why a recommendation is reasonable.

This pattern can transfer to investor profiling, risk preference extraction, portfolio alternatives and explainable product suitability analysis.

## Repository Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── models/       # Pydantic request/response models
│   │   ├── routes/       # FastAPI routes
│   │   └── services/     # recommendation, scenario and LLM logic
│   ├── tests/
│   ├── main.py
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── js/
│   ├── styles/
│   └── libs/
└── evidence/
    └── ui_ux_verification_report.json
```

## Quick Start

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python main.py
```

Then open:

- API docs: `http://localhost:8000/docs`
- Frontend: open `frontend/index.html` in a browser, or serve the folder with a local static server.

## Environment Variables

The system can run without an LLM API key because it includes a rule-based fallback path.

```bash
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
DEEPSEEK_MODEL=deepseek-chat
```

## Example API

```http
GET /api/battery/scenarios
POST /api/battery/scenario/recommend
POST /api/custom-scenario/analyze
```

## Technical Stack

- Python, FastAPI, Pydantic
- REST APIs
- DeepSeek-compatible LLM API integration
- HTML, CSS, JavaScript
- Chart.js

## Notes

No private API keys or proprietary data are included. This public version keeps the core project code and selected verification evidence, while excluding local environments, generated caches and oversized presentation files.
