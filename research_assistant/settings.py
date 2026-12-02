import json
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from research_assistant.db.schema import SETTINGS_TABLE

ModelName = Literal["gpt-5", "gpt-5-mini", "gpt-5-nano"]


class AgentSettings(BaseModel):
    """Tunables the user can change between turns. Defaults apply to any key never saved."""

    model_config = ConfigDict(extra="forbid")

    model: ModelName = Field(
        "gpt-5-mini",
        title="Agent model",
        description="Model that runs the tool-calling loop and writes the answer.",
    )
    max_iterations: int = Field(
        10,
        ge=1,
        le=50,
        title="Max iterations",
        description="LLM calls allowed per turn before the agent gives up.",
    )
    tools_per_query: int = Field(
        5,
        ge=1,
        le=20,
        title="Tools per query",
        description="Tools retrieved from the toolbox by similarity to the question.",
    )
    max_tool_result_chars: int = Field(
        3000,
        ge=200,
        le=50000,
        title="Tool result limit",
        description="Characters of a tool result sent to the model. The full output stays in the tool log.",
    )
    offload_threshold_percent: int = Field(
        80,
        ge=10,
        le=100,
        title="Offload threshold (%)",
        description="Context usage above which conversation memory is summarized.",
    )
    summary_model: ModelName = Field(
        "gpt-5",
        title="Summary model",
        description="Model that summarizes conversation when context is offloaded.",
    )
    entity_model: ModelName = Field(
        "gpt-5",
        title="Entity model",
        description="Model that extracts entities from questions and answers.",
    )


def load_settings(conn) -> AgentSettings:
    with conn.cursor() as cur:
        cur.execute(f"SELECT setting_key, setting_value FROM {SETTINGS_TABLE}")
        saved = {key: json.loads(value) for key, value in cur.fetchall()}
    # A key dropped from AgentSettings may still have a row. Ignore it rather than fail at startup.
    known = {key: value for key, value in saved.items() if key in AgentSettings.model_fields}
    return AgentSettings.model_validate(known)


def save_settings(conn, patch: dict) -> AgentSettings:
    """Validate the patch over the current settings, then store only the patched keys."""
    updated = AgentSettings.model_validate(load_settings(conn).model_dump() | patch)
    with conn.cursor() as cur:
        for key in patch:
            cur.execute(
                f"""
                MERGE INTO {SETTINGS_TABLE} t
                USING (SELECT :setting_key AS setting_key FROM dual) s
                ON (t.setting_key = s.setting_key)
                WHEN MATCHED THEN UPDATE SET t.setting_value = :setting_value
                WHEN NOT MATCHED THEN INSERT (setting_key, setting_value)
                VALUES (:setting_key, :setting_value)
                """,
                {"setting_key": key, "setting_value": json.dumps(getattr(updated, key))},
            )
    conn.commit()
    return updated


def reset_settings(conn) -> AgentSettings:
    with conn.cursor() as cur:
        cur.execute(f"DELETE FROM {SETTINGS_TABLE}")
    conn.commit()
    return AgentSettings()
