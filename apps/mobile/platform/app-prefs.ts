import type { SQLiteDatabasePort } from "@locallab/storage/sqlite-core";

/**
 * Preferences, in the one `app_prefs` table (migration 0013). A new
 * preference is a new key here, not a new table.
 *
 * `scope` says what the value belongs to: "app" for the whole app, or a
 * kind and id such as `conversation:<id>`. Values are stored as JSON.
 */
export class AppPrefs {
  constructor(private readonly db: SQLiteDatabasePort) {}

  async get<T>(scope: string, key: string): Promise<T | undefined> {
    const row = await this.db.getFirstAsync<{ value_json: string }>(
      "SELECT value_json FROM app_prefs WHERE scope=? AND key=?",
      scope,
      key,
    );
    return row ? (JSON.parse(row.value_json) as T) : undefined;
  }

  async set(scope: string, key: string, value: unknown): Promise<void> {
    if (!scope.trim() || !key.trim())
      throw new TypeError("A preference needs a scope and a key.");
    const json = JSON.stringify(value);
    if (json === undefined)
      throw new TypeError("A preference value must be JSON.");
    await this.db.runAsync(
      "INSERT INTO app_prefs(scope,key,value_json,updated_at) VALUES(?,?,?,?) ON CONFLICT(scope,key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at",
      scope,
      key,
      json,
      new Date().toISOString(),
    );
  }

  async remove(scope: string, key: string): Promise<void> {
    await this.db.runAsync(
      "DELETE FROM app_prefs WHERE scope=? AND key=?",
      scope,
      key,
    );
  }

  /** Everything saved for one owner, for example when it is deleted. */
  async removeScope(scope: string): Promise<void> {
    await this.db.runAsync("DELETE FROM app_prefs WHERE scope=?", scope);
  }
}
