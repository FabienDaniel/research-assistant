import os
import threading
from collections.abc import Callable
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException

from research_assistant.agent import ResearchAgent
from research_assistant.bootstrap import build_agent, connect
from research_assistant.web.routes import router

FRONTEND_DIST = Path(os.getenv("FRONTEND_DIST", Path(__file__).resolve().parents[2] / "frontend" / "dist"))


class SinglePageApp(StaticFiles):
    """Serve the built frontend, falling back to index.html so client-side routes survive a reload."""

    async def get_response(self, path: str, scope):
        try:
            return await super().get_response(path, scope)
        except HTTPException as exc:
            # An unknown API path must stay a JSON 404, not turn into the app shell.
            if exc.status_code != 404 or path == "api" or path.startswith("api/"):
                raise
            return await super().get_response("index.html", scope)


def connect_and_build() -> tuple[object, ResearchAgent]:
    conn = connect()
    return conn, build_agent(conn)


def create_app(
        startup: Callable[[], tuple[object, ResearchAgent]] = connect_and_build,
        frontend_dist: Path = FRONTEND_DIST,
) -> FastAPI:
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
    # Mounted last so the API routes match first. Without a build, the server is API only.
    if (frontend_dist / "index.html").is_file():
        app.mount("/", SinglePageApp(directory=frontend_dist), name="frontend")
    return app
