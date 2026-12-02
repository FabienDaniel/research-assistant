# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A memory-aware agentic research assistant (derived from a DeepLearning.AI course, "L5"). It answers research questions over multiple sessions, persisting conversation, knowledge, workflows, entities and summaries in Oracle 23ai vector tables so later sessions reuse earlier findings.

## Commands

```bash
docker compose up -d oracle       # Oracle Free 23 only (container: oracle-free, port 1521, service FREEPDB1)
docker logs -f oracle-free        # wait for "DATABASE IS READY TO USE!"
uv run python -m research_assistant          # interactive session, resumes existing memory
uv run python -m research_assistant --reset  # drop all memory tables first
uv run pytest                     # agent, settings and web API tests, no Oracle or OpenAI needed
uvx ruff@0.17.0 check .           # same ruff version as the pre-commit hook

uv run python -m research_assistant.web      # FastAPI on 127.0.0.1:8000 (API under /api)
cd frontend && npm install && npm run dev    # Vite on :5173, proxies /api to :8000
cd frontend && npm test                      # Vitest

docker compose up --build                    # Oracle + backend image serving API and built UI on :8000
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build  # dev: mounted source, uvicorn --reload, Vite on :5173
```

There is no build step. `L5.ipynb` is the original notebook and still imports the removed `helper.py`, so it no longer runs as-is.

`.env` needs `OPENAI_API_KEY` and `ORACLE_PASSWORD` (read by docker-compose). `research_assistant.config.load_env()` loads it via python-dotenv.

## Architecture

- `research_assistant/`: everything lives here, one topic per module.
  - `cli.py`: entry point (`__main__.py` calls `main`). Connects to Oracle, wires the agent, runs the interactive thread-selection REPL.
  - `bootstrap.py`: `connect()` (load `.env`, Oracle setup, app connection) and `build_agent(conn)`, shared by the CLI and the web server.
  - `agent.py`: `ResearchAgent`, whose `answer(query, thread_id, on_event=None)` runs one turn. `on_event` receives one dict per step (`context`, `offload`, `tools`, `iteration`, `tool_call`, `answer`).
  - `settings.py`: `AgentSettings` (Pydantic, with bounds) holds every user-tunable value: agent, summary and entity models, max iterations, tools per query, tool result limit, offload threshold. Stored as JSON in the `AGENT_SETTINGS` key/value table, which is not in `ALL_TABLES`, so `--reset` keeps it.
  - `web/`: FastAPI app (`app.py` `create_app`, `routes.py`). Builds the connection and agent once at startup. `POST /api/threads/{id}/turns` streams `on_event` dicts as server-sent events and ends with `done`. Only one turn runs at a time (409 otherwise). `/api/settings` serves values plus the JSON schema the UI builds its form from. When `frontend/dist` (or `FRONTEND_DIST`) holds a build, `create_app` also serves it at `/` with an `index.html` fallback for client routes. Unknown `/api` paths stay JSON 404s. `WEB_HOST` / `WEB_PORT` set the bind address.
  - `config.py`: `.env` loading, warning/log suppression, Oracle connection constants (`ORACLE_DSN` overridable by environment variable). The package `__init__.py` imports it so its warnings filter applies before torch/HuggingFace load.
  - `db/`: `setup.py` (admin bootstrap, VECTOR user, ASSM tablespace), `connection.py` (connect with retries), `schema.py` (table names, SQL table and vector index creation, `drop_tables`), `diagnostics.py` (vector object listing and cleanup).
  - `memory/`: `manager.py` (`MemoryManager`, `list_threads`), `stores.py` (`build_memory_manager`).
  - `tools/`: `toolbox.py` (`Toolbox`, `ToolMetadata`), `common.py` (arXiv and time tools), `summary_tools.py` (`expand_summary`, `summarize_and_store`).
  - `context/`: `usage.py` (token estimate), `summarization.py` (summarise, offload, mark conversations), `sample_data.py` (demo conversation).
  - `rendering.py`: ANSI terminal rendering of memory blocks.
  - `prompts/`: every LLM prompt, as `.md` (static, `load_prompt(name)`) or `.jinja2` (dynamic, `render_prompt(name, **vars)`). Templates are named after the function that uses them.

### Memory stores

Seven Oracle tables, named in `db/schema.py` (`ALL_TABLES`):

- SQL tables: `CONVERSATIONAL_MEMORY` (per `thread_id`, rows get marked with a `summary_id` once summarized) and `TOOL_LOG_MEMORY` (full tool outputs).
- `OracleVS` vector stores: `SEMANTIC_MEMORY` (knowledge base, arXiv paper chunks), `WORKFLOW_MEMORY` (past tool-step sequences), `TOOLBOX_MEMORY` (tool descriptions for semantic tool retrieval), `ENTITY_MEMORY` (LLM-extracted entities), `SUMMARY_MEMORY`.

`build_memory_manager` creates the tables and stores. `MemoryManager` exposes paired `read_*` / `write_*` methods per store. The `read_*` methods return raw rows or documents. `context/segments.py` renders them through `prompts/*_segment.jinja2` into the markdown segments (`## Conversation Memory`, etc.) that the system prompt refers to by name, so changing a heading means updating `prompts/agent_system.md` and `offload_to_summary` too.

### Agent turn (`ResearchAgent.answer`)

1. Assemble a partitioned context with `build_memory_context` (`context/segments.py`).
2. Estimate tokens (`len // 4` against `MODEL_TOKEN_LIMITS`). Above the offload threshold (80% by default), `offload_to_summary` compresses into `SUMMARY_MEMORY` and leaves summary IDs in context. The agent can call `expand_summary(id)` to recover detail.
3. Tools are retrieved semantically per query (`memory_manager.read_toolbox(query, k=tools_per_query)`), not passed in full. A tool only reaches the model if its stored description matches the query.
4. OpenAI Chat Completions loop (`gpt-5-mini`, max 10 iterations by default). Tool results over 3000 chars (default) are truncated for the LLM. The full output goes to `TOOL_LOG_MEMORY`.
5. Afterwards the workflow, entities and assistant reply are written back to memory.

Every tunable in steps 2 to 4 comes from `AgentSettings`. The web server loads stored settings at the start of each turn. The CLI loads them once at startup.

### Web UI (`frontend/`)

React 18 + Vite 6, plain JSX, react-router, lucide-react, react-markdown. Design copied from JobNavigator (`~/Projects/job-search-assistant/JobNavigator/frontend`): its Paper palette and fonts as CSS custom properties in `src/theme.css` (a palette layer and a semantic layer), primitives in `src/ui.jsx`. Screens read semantic tokens only and never hard-code a colour, font or radius. `src/api.js` is the fetch client and SSE parser. Screens: `Chat.jsx` (history, composer, live steps), `Settings.jsx` (built from the settings schema, saves on change), `Home.jsx`.

### Tools

Defined as closures inside `register_common_tools` / `register_summary_tools` in `research_assistant/tools/common.py` and `summary_tools.py` and registered with `Toolbox.register_tool` (decorator, optional LLM docstring augmentation). Registration skips the DB write when a tool name already exists in `TOOLBOX_MEMORY`, so changing a tool's docstring has no effect on retrieval until its row is removed (or `--reset`). Execution goes through `Toolbox.execute`, which looks up the in-memory callable and raises on an unknown name.

## Gotchas

- Oracle credentials are hardcoded, not read from `.env`. `setup_oracle_database()` connects as `system` with its default admin password and creates user `VECTOR` / `VectorPwd_2025`, defined in `config.py`. `ORACLE_PASSWORD` in `.env` must match the admin default in `research_assistant/db/setup.py` or setup fails.
- `setup_oracle_database()` runs on every start and is meant to be idempotent. It picks an ASSM tablespace to avoid ORA-43853 on vector indexes.
- Embeddings run locally via `sentence-transformers/paraphrase-mpnet-base-v2` (HuggingFace), which pulls torch.
- `docker compose up` without a service name now also builds and starts the backend. Use `docker compose up -d oracle` for the host workflow.
- The Docker image ignores the cu118 torch in `uv.lock`. The `Dockerfile` exports the lock, drops `torch`, `triton` and `nvidia-*`, installs torch 2.7.1 from the CPU index, then the rest with `--no-deps`. Keep the torch version there in step with the lock.
- In the dev override, each backend reload reruns startup (Oracle setup, embedding model load), takes a few seconds and cuts an in-flight turn. Dependency changes need `docker compose build`.

## Prompts

Prompts templates are all centralized in a single place. Static prompts are written a markdown. When dynamic, we use jinja2 templates with these settings:
```python
from jinja2 import Environment, FileSystemLoader, StrictUndefined

environment = Environment(
    loader=FileSystemLoader(PROMPT_DIR),
    undefined=StrictUndefined,
    autoescape=False,
    trim_blocks=True,
    lstrip_blocks=True,
)
```
Jinja2 is useful when you have loops, optional sections, and reusable templates. For simple variable substitution, it might be unnecessary.
It can also introduce ambiguity when a prompt contains literal template syntax, such as JSON examples with braces, or when another system uses its own templating language.
For prompts containing structured data, I recommend explicitly serializing the data in Python rather than constructing JSON manually inside a template as for example:

```python
import json

document_payload = json.dumps(
    {
        "title": title,
        "content": document,
        "metadata": metadata,
    },
    ensure_ascii=False,
)
```

You can then inject that serialized payload into a clearly delimited section of your prompt.



## CUDA / torch pin

`pyproject.toml` declares `torch<=2.7.1` explicitly with `[tool.uv.sources]` pointing at the cu118 index. This machine's driver caps at CUDA 11.8, and torch arrives transitively through sentence-transformers, so the explicit declaration is what makes the pin apply. When changing dependencies, run `uv lock` first and verify before `uv sync`:

```bash
grep -A2 '^name = "torch"' uv.lock   # source must be download.pytorch.org/whl/cu118
grep -cE 'cu1[23]' uv.lock           # must be 0
```
