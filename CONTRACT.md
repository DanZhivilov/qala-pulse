# API and data contract — Qala Pulse MVP

> **Частично устарело.** Основные маршруты актуальны; с 31.10.2026 добавлены `/api/resident/*`, `/api/resident-admin`, `/api/telegram/*`, `/api/ai/reanalyze`, ИИ-поля записей (`ai_status`, `ai_result`, `analysis_engine`), координаты (`latitude`, `longitude`, `location_precision`) и поля обращений жителей (`category`, `title`, `telegram_user_id`, `sentiment`, `urgency`). Сводка — [README → Архитектура](README.md#16-архитектура).


The reference below describes the local Python API unless stated otherwise. The interface supports Russian, Kazakh and English. The local demo contains synthetic citizen messages; the separate cloud API accepts public news only. Python uses the standard library HTTP server and SQLite, with cryptography/openpyxl/python-docx/reportlab for encryption and exports. Frontend assets are in dist/; the local backend is in backend/; the Worker/D1 implementation is in cloud/. See README.md and docs/OPERATIONS.md for the three delivery modes.

GET /api/bootstrap -> {user,items,departments,sources,logs,settings,mode}. GET /api/health -> {ok:true}. POST /api/login {username,password} -> {user}; POST /api/logout. Demo users admin, analyst, department, viewer with password demo-2026 only in DEMO_MODE. Production must require configured credentials.

Item fields: id, text (masked), source_id, source_name, source_type ('rss','telegram','portal','direct'), url, published_at (ISO), author_hash, language ('ru','kk','mixed'), district, address, object, problem_type, reactions, replies, departments (array ids), department_id (primary), confidence (0..1), explanation, sentiment ('negative','neutral','positive'), sentiment_score (-1..1), kind ('complaint','question','suggestion','thanks','information'), priority ('high','medium','low'), priority_score (0..100), priority_explanation, status ('new','assigned','in_progress','resolved','closed'), cluster_id, needs_review, is_private, created_at, assigned_at, resolved_at. Direct masked in authorized feed only; viewer no Direct items. Dashboard/export/assistant source text public-only; aggregate Direct count allowed. Department user restricted server-side to department_id.

Department: {id,name,keywords:string[],responsible}. Source: {id,name,type,url,enabled,interval_minutes,keywords,last_collected,last_error,mode:'demo'|'live'}. User: {id,username,name,role,department_id}. settings: {city,confidence_threshold,public_retention_days,direct_retention_days,sla_hours}.

POST /api/items {text,source_id,published_at?,url?,district?,author?,reactions?,replies?,is_private?} -> {item,duplicate?}. PATCH /api/items/:id {department_id?,departments?,sentiment?,status?,needs_review?} -> {item}; DELETE /api/items/:id. POST /api/import {rows:[same Item input]} -> {created,duplicates,spam,errors}. POST /api/import-file {filename,content_base64} supports CSV/XLSX. POST /api/collect {source_id?} -> {created,duplicates,spam,errors}. Demo collect generates labeled synthetic example only. Live uses configured source connectors.

POST /api/chat {question,filters?} -> {answer,citations:[{id,text,url}],engine}. GET /api/digest?period=day|week -> {text}. GET /api/export?format=csv|xlsx|docx|pdf&department_id=&sentiment=&priority=&status=&source_id=&district=&q=&from=&to= -> downloadable file, public-only.

POST /api/sources or PATCH /api/sources/:id {source fields}; POST /api/departments or PATCH /api/departments/:id; POST /api/users {username,name,role,department_id,password}; PATCH /api/settings. Admin only. GET /api/users admin. GET /api/logs admin/analyst. GET /api/alerts -> derived in-app alerts; no external sends configured. Telegram webhook POST /api/webhooks/telegram with X-Telegram-Bot-Api-Secret-Token and env secret, allow only private messages addressed to owned bot.

NLP backend/nlp.py exports DEPARTMENTS list and analyze(text, departments=None, corrections=None)->dict with language,address,district,object,problem_type,departments,department_id,confidence,explanation,sentiment,sentiment_score,kind,priority,priority_score,priority_explanation,needs_review,cluster_id. mask_pii(text)->str; normalize_text(text)->str; is_spam(text)->bool. Seed backend/seed.py exports make_seed()->{items,departments,sources} (items should be analyzed and include all display fields; deterministic relative to current day for useful date filters). Dist demo-data.json generated from seed, contains synthetic content only. backend/connectors.py exports collect_source(source,secrets=None)->list[dict] and explicit errors on bad configuration. Three live input mechanisms RSS, public JSON portal, Telegram Bot API (owned bot/channel public posts), generic connector registry. No real external collection without configured URL/token.

Frontend dist/index.html/styles.css/app.js/i18n.js/workflow.js has no client framework build dependency. In the published site, / explicitly selects the browser-local demo and /workspace selects the authenticated shared API. Local Python mutations persist in SQLite, cloud mutations persist in D1, and demo mutations use browser localStorage. CSV and printable PDF are available in the browser. No external JS CDN is needed; the application does not send messages to residents.

## Workflow extensions

Items also expose assignee_id, assignee_name, due_at, resolution_summary, overdue_reason, comments and workflow_history. Derived flags include is_overdue and resolution_missing. Manual groups retain manual_cluster_id/manual_cluster_title; source records and original text remain intact.

- GET /api/assignees?department_id= returns eligible users.
- PATCH /api/items/:id accepts assignee_id, due_at, resolution_summary and overdue_reason in addition to the fields above. Status changes follow the allowed sequence. Cloud callers send the current _revision to detect concurrent changes (409 on a conflict).
- POST /api/items/:id/comments {text} adds a comment and history entry. Cloud additionally supports GET /api/items/:id/history; local history is returned with the item.
- POST /api/clusters/merge {cluster_ids,title} merges selected groups for an administrator or analyst.
- POST /api/clusters/:id/split {item_ids,title} splits a proper subset of a group. Manual grouping persists through reanalysis.
- POST /api/sources/:id/test checks the configured connector without importing records; source and Direct restrictions still apply.

## Cloud differences

Cloud bootstrap includes mode:'shared', data_kind:'public_news', direct_supported:false. News items have title and source URL; no resident corpus or production data is bundled in the repository. Cloud authentication uses its own secure cookie and configured administrator secret, not the local demo credentials.

The cloud accepts only the fixed public RSS allowlist. It rejects arbitrary item creation/import, Direct, Telegram webhooks and server-side XLSX/DOCX/PDF with an explicit unsupported response. CSV and browser printing remain available. Sources can be enabled or disabled and filtered by keywords, but their feed URL is fixed. GET /api/reports is generated on demand; the archived weekly report implementation is local Python only.

POST /api/internal/collect and GET /api/internal/status are service-only routes protected by X-Qala-CollectorToken. No credential values are shipped. Collection uses bounded fetches, per-source atomic batch inserts, URL deduplication and a database lease. Site scheduling and environment secrets must be configured separately for a new deployment.
