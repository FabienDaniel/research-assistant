# Contributing

Thanks for your interest in the research assistant. See the [README](README.md) for what the project does. This guide covers setting up a development environment, running the checks, and submitting changes.

## Prerequisites

- Python 3.11 or newer
- [uv](https://docs.astral.sh/uv/)
- Docker with Compose
- Node.js and npm, for the web UI
- An OpenAI API key

## Quick start with Docker

With Docker and a `.env` file (see below), one command runs Oracle, the API and the built UI on http://localhost:8000:

```bash
docker compose up --build
```

To work inside the containers, with the API reloading on Python changes and the Vite dev server on http://localhost:5173:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

Running tests and getting editor completion still need the host setup below.

## Setup

Clone the repository and install the Python dependencies, including the dev group (pytest, httpx, pre-commit):

```bash
git clone git@github.com:FabienDaniel/research-assistant.git
cd research-assistant
uv sync
uv run pre-commit install
```

Create a `.env` file at the repository root:

```bash
OPENAI_API_KEY=sk-...
ORACLE_PASSWORD=...
```

`ORACLE_PASSWORD` sets the admin password of the Oracle container. It must match the `admin_password` default of `setup_oracle_database()` in `research_assistant/db/setup.py`, or database setup fails at startup.

Start Oracle Free 23 alone and wait until the logs show `DATABASE IS READY TO USE!`:

```bash
docker compose up -d oracle
docker logs -f oracle-free
```

Run the assistant:

```bash
uv run python -m research_assistant          # interactive CLI, resumes existing memory
uv run python -m research_assistant --reset  # drop all memory tables first
```

Or run the web UI, with the API and the frontend in two terminals:

```bash
uv run python -m research_assistant.web      # API on http://127.0.0.1:8000
cd frontend && npm install && npm run dev    # UI on http://localhost:5173
```

The first run downloads the `sentence-transformers/paraphrase-mpnet-base-v2` embedding model from HuggingFace.

## Tests and lint

```bash
uv run pytest                  # Python tests. No Oracle or OpenAI needed.
cd frontend && npm test        # Vitest
uvx ruff@0.17.0 check .        # same ruff version as the pre-commit hook
```

All three must pass before you open a pull request. New behaviour comes with tests, and bug fixes come with a test that reproduces the bug.

## Code conventions

- **Layout.** Code lives in `research_assistant/`, one topic per module. [CLAUDE.md](CLAUDE.md) has the full module map and the flow of an agent turn.
- **Prompts.** Every LLM prompt lives in `research_assistant/prompts/`. Static prompts are `.md` files loaded with `load_prompt(name)`. Dynamic prompts are `.jinja2` templates rendered with `render_prompt(name, **vars)`. Name a template after the function that uses it. Serialize structured data with `json.dumps` in Python and pass the string in, rather than building JSON inside a template.
- **Memory segments.** The segment headings (`## Conversation Memory` and the others) are referenced by name in `prompts/agent_system.md` and in `offload_to_summary`. Change a heading in all three places together.
- **Tools.** Register tools with `Toolbox.register_tool`. Registration skips tools already stored in `TOOLBOX_MEMORY`, so a docstring change has no effect on tool retrieval until that row is removed or you run with `--reset`.
- **Settings.** A new user-tunable value belongs in `AgentSettings` (`research_assistant/settings.py`), with bounds. The web settings form is built from its schema.
- **Frontend.** Screens use the semantic tokens from `frontend/src/theme.css` and the primitives from `frontend/src/ui.jsx`. Never hard-code a colour, font or radius.
- **Comments.** Explain why, not what. Keep history out of comments. It belongs in commit messages.

## Commits and pull requests

Create a branch off `master` named after the kind of change, for example `feat/web-ui` or `fix/tool-logging`.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): subject`, lowercase, imperative mood. Types in use are `feat`, `fix`, `refactor`, `docs`, `test`, `chore` and `ci`. Examples from the history:

```
feat(web): add fastapi api with sse turn streaming
fix(tools): log unknown tool calls as failed
refactor(memory): replace StoreManager with build_memory_manager
```

- One concern per commit. If the subject needs "and", split the commit.
- Each commit builds and passes the tests on its own.
- The body says what changed and why, in a few plain sentences.
- Never commit `.env` or any other secret.

Open the pull request against `master`. Describe what the change does and how you tested it. When a change affects commands, setup or architecture, update the README and CLAUDE.md in the same pull request.
