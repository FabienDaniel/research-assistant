import json
from dataclasses import dataclass, field
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from research_assistant.settings import AgentSettings
from research_assistant.web import routes
from research_assistant.web.app import create_app
from tests.fakes import FakeSettingsConn

THREAD = "thread-1"


class FakeMemory:
    def read_thread_messages(self, thread_id):
        return [
            ("user", "Hi", datetime(2026, 1, 1, 10, 0), "summary-1"),
            ("assistant", "Hello", datetime(2026, 1, 1, 10, 1), None),
        ]


@dataclass(frozen=True)
class FakeAgent:
    memory: FakeMemory = field(default_factory=FakeMemory)
    settings: AgentSettings = field(default_factory=AgentSettings)
    calls: list = field(default_factory=list)
    fail: bool = False

    def answer(self, query, thread_id, on_event=None):
        self.calls.append((query, thread_id, self.settings))
        if self.fail:
            raise RuntimeError("model unavailable")
        on_event({"type": "tool_call", "name": "lookup", "status": "success"})
        on_event({"type": "answer", "text": f"Answer to {query}"})
        return f"Answer to {query}"


def sse_events(response):
    return [json.loads(line[len("data: "):]) for line in response.text.splitlines() if line.startswith("data: ")]


@pytest.fixture
def make_client(monkeypatch, tmp_path):
    monkeypatch.setattr(
        routes, "list_threads", lambda conn, table: [(THREAD, 2, datetime(2026, 1, 1, 10, 1))]
    )

    def make(agent=None, conn=None, frontend_dist=None):
        agent = agent or FakeAgent()
        conn = conn or FakeSettingsConn()
        # Point at an empty dir by default so a local frontend build cannot change API behaviour.
        dist = frontend_dist or tmp_path / "no-build"
        return TestClient(create_app(startup=lambda: (conn, agent), frontend_dist=dist))

    return make


def test_threads_and_messages_are_listed(make_client):
    with make_client() as client:
        assert client.get("/api/threads").json() == [
            {"id": THREAD, "message_count": 2, "last_activity": "2026-01-01T10:01:00"}
        ]
        messages = client.get(f"/api/threads/{THREAD}/messages").json()

    assert [(m["role"], m["content"], m["summary_id"]) for m in messages] == [
        ("user", "Hi", "summary-1"),
        ("assistant", "Hello", None),
    ]


def test_new_thread_gets_an_id(make_client):
    with make_client() as client:
        assert client.post("/api/threads").json()["id"]


def test_turn_streams_agent_events_then_done(make_client):
    agent = FakeAgent()
    with make_client(agent=agent) as client:
        response = client.post(f"/api/threads/{THREAD}/turns", json={"query": "Why?"})

    assert response.headers["content-type"].startswith("text/event-stream")
    assert [e["type"] for e in sse_events(response)] == ["tool_call", "answer", "done"]
    assert agent.calls[0][:2] == ("Why?", THREAD)


def test_turn_uses_the_stored_settings(make_client):
    agent = FakeAgent()
    conn = FakeSettingsConn({"max_iterations": "2"})
    with make_client(agent=agent, conn=conn) as client:
        client.post(f"/api/threads/{THREAD}/turns", json={"query": "Why?"})

    assert agent.calls[0][2].max_iterations == 2


def test_failed_turn_streams_an_error_and_releases_the_lock(make_client):
    with make_client(agent=FakeAgent(fail=True)) as client:
        response = client.post(f"/api/threads/{THREAD}/turns", json={"query": "Why?"})
        assert sse_events(response) == [{"type": "error", "message": "model unavailable"}, {"type": "done"}]
        assert not client.app.state.turn_lock.locked()


def test_turn_is_refused_while_another_runs(make_client):
    with make_client() as client:
        client.app.state.turn_lock.acquire()
        response = client.post(f"/api/threads/{THREAD}/turns", json={"query": "Why?"})

    assert response.status_code == 409


def test_empty_question_is_rejected(make_client):
    with make_client() as client:
        assert client.post(f"/api/threads/{THREAD}/turns", json={"query": ""}).status_code == 422


def test_settings_carry_values_and_schema(make_client):
    with make_client() as client:
        body = client.get("/api/settings").json()

    assert body["values"] == AgentSettings().model_dump()
    assert body["schema"]["properties"]["max_iterations"]["maximum"] == 50


def test_settings_patch_saves_and_reset_restores_defaults(make_client):
    conn = FakeSettingsConn()
    with make_client(conn=conn) as client:
        assert client.patch("/api/settings", json={"model": "gpt-5-nano"}).json()["values"]["model"] == "gpt-5-nano"
        assert client.get("/api/settings").json()["values"]["model"] == "gpt-5-nano"
        assert client.delete("/api/settings").json()["values"] == AgentSettings().model_dump()
    assert conn.rows == {}


@pytest.mark.parametrize("patch", [{"max_iterations": 999}, {"unknown": 1}])
def test_invalid_settings_patch_is_rejected(make_client, patch):
    conn = FakeSettingsConn()
    with make_client(conn=conn) as client:
        assert client.patch("/api/settings", json=patch).status_code == 422
    assert conn.rows == {}


@pytest.fixture
def frontend_build(tmp_path):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<html>app shell</html>")
    (dist / "assets" / "app.js").write_text("console.log('app')")
    return dist


@pytest.mark.parametrize("path", ["/", "/t/thread-1", "/settings"])
def test_frontend_routes_get_the_app_shell(make_client, frontend_build, path):
    with make_client(frontend_dist=frontend_build) as client:
        response = client.get(path)

    assert response.status_code == 200
    assert response.text == "<html>app shell</html>"


def test_frontend_assets_are_served(make_client, frontend_build):
    with make_client(frontend_dist=frontend_build) as client:
        assert client.get("/assets/app.js").text == "console.log('app')"


def test_api_keeps_working_next_to_the_frontend(make_client, frontend_build):
    with make_client(frontend_dist=frontend_build) as client:
        assert client.get("/api/threads").status_code == 200
        response = client.get("/api/unknown")

    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found"}


def test_without_a_build_only_the_api_is_served(make_client):
    with make_client() as client:
        assert client.get("/").status_code == 404
        assert client.get("/api/threads").status_code == 200
