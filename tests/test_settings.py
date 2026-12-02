import pytest
from pydantic import ValidationError

from research_assistant.settings import (
    AgentSettings,
    load_settings,
    reset_settings,
    save_settings,
)


class FakeSettingsConn:
    """Stands in for the AGENT_SETTINGS table by recognising the three statements settings.py runs."""

    def __init__(self, rows=None):
        self.rows = dict(rows or {})
        self.commits = 0
        self._result = []

    def cursor(self):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def execute(self, sql, params=None):
        statement = sql.split()[0].upper()
        if statement == "SELECT":
            self._result = list(self.rows.items())
        elif statement == "MERGE":
            self.rows[params["setting_key"]] = params["setting_value"]
        elif statement == "DELETE":
            self.rows.clear()

    def fetchall(self):
        return self._result

    def commit(self):
        self.commits += 1


def test_empty_table_gives_defaults():
    assert load_settings(FakeSettingsConn()) == AgentSettings()


def test_saved_values_override_defaults_and_unknown_rows_are_ignored():
    conn = FakeSettingsConn({"max_iterations": "3", "retired_key": '"x"'})
    settings = load_settings(conn)
    assert settings.max_iterations == 3
    assert settings.model == AgentSettings().model


def test_save_stores_only_patched_keys():
    conn = FakeSettingsConn()
    settings = save_settings(conn, {"model": "gpt-5-nano"})
    assert settings.model == "gpt-5-nano"
    assert conn.rows == {"model": '"gpt-5-nano"'}
    assert load_settings(conn).model == "gpt-5-nano"


@pytest.mark.parametrize("patch", [{"max_iterations": 0}, {"model": "gpt-4"}, {"unknown": 1}])
def test_invalid_patch_is_rejected_and_nothing_is_stored(patch):
    conn = FakeSettingsConn()
    with pytest.raises(ValidationError):
        save_settings(conn, patch)
    assert conn.rows == {}


def test_reset_drops_saved_values():
    conn = FakeSettingsConn({"max_iterations": "3"})
    assert reset_settings(conn) == AgentSettings()
    assert conn.rows == {}
