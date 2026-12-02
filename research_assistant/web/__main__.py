import uvicorn

from research_assistant.web.app import create_app

uvicorn.run(create_app(), host="127.0.0.1", port=8000)
