import threading
from collections.abc import Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI

from research_assistant.agent import ResearchAgent
from research_assistant.bootstrap import build_agent, connect
from research_assistant.web.routes import router


def connect_and_build() -> tuple[object, ResearchAgent]:
    conn = connect()
    return conn, build_agent(conn)


def create_app(startup: Callable[[], tuple[object, ResearchAgent]] = connect_and_build) -> FastAPI:
    """Build the API app. startup returns the Oracle connection and the agent, built once per process."""

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.conn, app.state.agent = startup()
        # One turn at a time: concurrent turns on a thread would interleave their memory writes.
        app.state.turn_lock = threading.Lock()
        try:
            yield
        finally:
            app.state.conn.close()

    app = FastAPI(title="Research Assistant", lifespan=lifespan)
    app.include_router(router, prefix="/api")
    return app
