from langchain_community.embeddings import HuggingFaceEmbeddings
from openai import OpenAI

from research_assistant.agent import ResearchAgent
from research_assistant.config import (
    ORACLE_DSN,
    ORACLE_PROGRAM,
    VECTOR_PASSWORD,
    VECTOR_USER,
    load_env,
)
from research_assistant.db.connection import connect_to_oracle
from research_assistant.db.schema import KNOWLEDGE_BASE_TABLE, create_settings_table
from research_assistant.db.setup import setup_oracle_database
from research_assistant.memory.stores import build_memory_manager
from research_assistant.settings import load_settings
from research_assistant.tools.common import register_common_tools
from research_assistant.tools.toolbox import Toolbox

EMBEDDING_MODEL = "sentence-transformers/paraphrase-mpnet-base-v2"


def connect():
    """Load .env, make sure the Oracle user and tablespace exist, and open the app connection."""
    load_env()
    setup_oracle_database()
    return connect_to_oracle(
        user=VECTOR_USER,
        password=VECTOR_PASSWORD,
        dsn=ORACLE_DSN,
        program=ORACLE_PROGRAM,
    )


def build_agent(conn) -> ResearchAgent:
    llm_client = OpenAI()
    embedding_model = HuggingFaceEmbeddings(model_name=EMBEDDING_MODEL)

    memory = build_memory_manager(conn, embedding_model)
    toolbox = Toolbox(memory, llm_client, embedding_model)
    create_settings_table(conn)
    register_common_tools(
        toolbox, memory, KNOWLEDGE_BASE_TABLE, settings_provider=lambda: load_settings(conn)
    )
    print("✅ MemoryManager and Toolbox initialized")

    return ResearchAgent(
        llm_client=llm_client, memory=memory, toolbox=toolbox, settings=load_settings(conn)
    )
