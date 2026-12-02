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

    def close(self):
        pass
