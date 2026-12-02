import json
import queue
import threading
from dataclasses import replace
from datetime import datetime

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, ValidationError

from research_assistant.db.schema import CONVERSATIONAL_TABLE
from research_assistant.memory.manager import list_threads, new_thread_id
from research_assistant.settings import (
    AgentSettings,
    load_settings,
    reset_settings,
    save_settings,
)

router = APIRouter()


class TurnRequest(BaseModel):
    query: str = Field(min_length=1)


def _timestamp(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def _settings_payload(settings: AgentSettings) -> dict:
    return {"values": settings.model_dump(), "schema": AgentSettings.model_json_schema()}


@router.get("/health")
def health() -> dict:
    return {"status": "ok"}


@router.get("/threads")
def get_threads(request: Request) -> list[dict]:
    return [
        {"id": str(thread_id), "message_count": count, "last_activity": _timestamp(last_ts)}
        for thread_id, count, last_ts in list_threads(request.app.state.conn, CONVERSATIONAL_TABLE)
    ]


@router.post("/threads")
def create_thread() -> dict:
    return {"id": new_thread_id()}


@router.get("/threads/{thread_id}/messages")
def get_messages(thread_id: str, request: Request) -> list[dict]:
    rows = request.app.state.agent.memory.read_thread_messages(thread_id)
    return [
        {"role": role, "content": content, "timestamp": _timestamp(ts), "summary_id": summary_id}
        for role, content, ts, summary_id in rows
    ]


@router.post("/threads/{thread_id}/turns")
def run_turn(thread_id: str, body: TurnRequest, request: Request) -> StreamingResponse:
    """Run one agent turn and stream its events as server-sent events, ending with a "done" event."""
    state = request.app.state
    if not state.turn_lock.acquire(blocking=False):
        raise HTTPException(status_code=409, detail="Another question is still being answered.")

    events: queue.Queue[dict] = queue.Queue()

    def work() -> None:
        try:
            agent = replace(state.agent, settings=load_settings(state.conn))
            agent.answer(body.query, thread_id, on_event=events.put)
        # Any failure must reach the browser and must not leave the lock held.
        except Exception as e:  # noqa: BLE001
            events.put({"type": "error", "message": str(e)})
        finally:
            state.turn_lock.release()
            events.put({"type": "done"})

    # The turn runs in its own thread, so it finishes and writes memory even if the browser disconnects.
    threading.Thread(target=work, daemon=True).start()

    def stream():
        while True:
            event = events.get()
            yield f"data: {json.dumps(event, default=str)}\n\n"
            if event["type"] == "done":
                return

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/settings")
def get_settings(request: Request) -> dict:
    return _settings_payload(load_settings(request.app.state.conn))


@router.patch("/settings")
def patch_settings(request: Request, patch: dict) -> dict:
    try:
        settings = save_settings(request.app.state.conn, patch)
    except ValidationError as e:
        raise HTTPException(status_code=422, detail=e.errors(include_url=False, include_context=False)) from e
    return _settings_payload(settings)


@router.delete("/settings")
def delete_settings(request: Request) -> dict:
    return _settings_payload(reset_settings(request.app.state.conn))
