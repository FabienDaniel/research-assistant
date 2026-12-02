import os

import uvicorn

from research_assistant.web.app import create_app

uvicorn.run(
    create_app(),
    host=os.getenv("WEB_HOST", "127.0.0.1"),
    port=int(os.getenv("WEB_PORT", "8000")),
)
