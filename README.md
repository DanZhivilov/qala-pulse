# 🏛 Qala Pulse — AI platform for city feedback

**AI-powered platform for the Pavlodar city administration (akimat).** It collects posts and requests from residents, uses AI to route each one to the right department, scores sentiment, urgency and priority, groups similar messages into city problems, and tracks every request to resolution, right up to the reply to the resident in Telegram.

Not a chatbot and not a generic CRM: it turns unstructured public feedback into structured data with a map, dashboards, an AI digest and a full audit trail.

![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white) ![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white) ![Gemini](https://img.shields.io/badge/Gemini_API-8E75B2?logo=googlegemini&logoColor=white) ![Telegram](https://img.shields.io/badge/Telegram_Bot-26A5E4?logo=telegram&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black) ![Leaflet](https://img.shields.io/badge/Leaflet-199900?logo=leaflet&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

UI: **Russian · Kazakh · English**. Text analysis supports Russian and Kazakh.

![Qala Pulse workspace](docs/images/full-redesign-workspace.png)

## The problem

Residents report city issues everywhere: news comments, messengers, official accounts. Staff can't track it all by hand, so messages get lost, duplicated or reach the right department too late, and management has no single picture of what hurts most and where.

## What it does

| Need | How Qala Pulse handles it |
|---|---|
| Collecting feedback | Hourly RSS from Pavlodar media and the akimat, a Telegram bot for residents, an online reception, CSV/XLSX import, JSON and Telegram connectors |
| Routing | Gemini + a local classifier: 11 departments, multiple topics, confidence 0–1 and a rationale |
| Sentiment | Label and score from −1 to +1, request type (complaint, question, suggestion, thanks, info) |
| Organizing | Problem clusters, automatic priority from 5 factors, statuses, SLAs, assignees, history |
| Workflow | New → Assigned → In progress → Resolved → Closed, with Telegram notifications to the resident |
| Analytics | Dashboards, heat-map, AI digest, AI assistant, export to CSV/XLSX/DOCX/PDF |
| Privacy | Encryption, masking of IDs, phones, addresses and names, restricted access, view log, short retention |

## Highlights

- **Telegram bot** talks to residents in free text, asks only for what's missing (address, details), never invents an address, and registers a numbered request. Residents get a message when the status changes.
- **Gemini AI** analyzes public posts (department, sentiment, sarcasm, Kazakh text, urgency) and writes assistant answers and digests. Tested on a real key.
- **AI assistant** answers questions about the data with links to records and guides staff through the app based on their role.
- **Real data:** four Pavlodar RSS feeds, 159 publications collected as of Nov 1, 2026.
- **City map:** addresses geocoded via OpenStreetMap, with a negativity heat-map layer.
- **Full workflow** with accounts for each of 11 departments, roles and an action log.
- **Tests:** 14 Python suites, 12 frontend suites in CI, plus a 45-check live system test.

## Tech stack

| Layer | Technologies |
|---|---|
| Backend | Python 3.11+, standard library (`http.server`, `sqlite3`, `threading`, `urllib`) |
| Database | SQLite, private data encrypted with `cryptography` (Fernet) |
| AI | Gemini API (structured JSON), Claude via `anthropic` SDK, local Naive Bayes and TF-IDF |
| Integrations | Telegram Bot API (polling/webhook), RSS/Atom, OpenStreetMap Nominatim |
| Documents | `openpyxl`, `python-docx`, `reportlab` |
| Frontend | HTML, CSS, vanilla JavaScript, Leaflet; i18n RU/KK/EN |
| Deploy | Docker, docker-compose, one-click launchers for macOS/Windows |
| CI | `unittest`, Node.js UI tests, GitHub Actions |

Zero external services: everything runs in one process with one command, and modules are split so moving to PostgreSQL and a task queue doesn't change the logic.

## Quick start

Requires Python 3.11+.

| OS | How |
|---|---|
| macOS | Double-click `start.command` (or `./start.sh`) |
| Linux | `./start.sh` |
| Windows | Double-click `Start.cmd` |

The script creates a virtualenv, installs dependencies, reads `.env` (or `.env.example`), starts the server and opens **http://127.0.0.1:8765/workspace/**. Demo login: `admin` / `demo-2026`.

Manual:

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env            # add your Gemini / Telegram keys
set -a && . ./.env && set +a
.venv/bin/python backend/app.py
```

## Team

Built by team **legion** at Pavlodar AI Hackathon Fest 2026 (city feedback track).

| Member | Role |
|---|---|
| **Daniil Zhivilov** ([@ZhivilovDaniil](https://github.com/ZhivilovDaniil)) | Backend development |
| [@RomarioDeveloper](https://github.com/RomarioDeveloper) | Project author, full-stack |
| [@aexhex](https://github.com/aexhex) | Development |
| [@evilgothlab](https://github.com/evilgothlab) | Development |

> Portfolio copy published with the team's permission.

## Documentation (Russian)

Full documentation: [README.ru.md](README.ru.md) · [Acceptance mapping](ACCEPTANCE.md) · [Telegram bot](docs/TELEGRAM.md) · [Operations](docs/OPERATIONS.md) · [API](CONTRACT.md)
