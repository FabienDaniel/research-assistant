The **agentic research assistant** helps users investigate complex topics over multiple sessions. The assistant must remember prior findings, source credibility, and user preferences so it can deliver consistent, context-aware answers without repeating the same discovery work each time.


# launch

The oracle database is managed via the docker-compose.yml. The status of the container 'oracle-free' can be seen through

```bash
docker logs -f oracle-free
```

then launch the upp via

```bash
uv run python -m research_assistant
```


## Web UI

The web UI covers everything the CLI does (threads, questions, live agent steps) and also lets you change the model settings. Start the API, then the frontend:

```bash
uv run python -m research_assistant.web      # API on http://127.0.0.1:8000
cd frontend && npm install && npm run dev    # UI on http://localhost:5173
```

Settings (agent, summary and entity models, max iterations, tools per query, tool result limit, offload threshold) are stored in Oracle and apply from the next question. `--reset` clears memory but keeps them.
