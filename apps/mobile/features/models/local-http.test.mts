import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "vitest";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage/sqlite-core";
import { SQLiteConnectionRepository } from "../connections";
import { openConnectionCatalog } from "../../composition/chat/connection-catalog";
import { createRegisteredConnectionModels } from "./registered-connections";
import {
  allowLocalHttp,
  localHttpNotice,
  localHttpPermissionNeeded,
} from "./local-http";
import { withStoreTables } from "../../platform/migrated-test-database.mts";

function database(native: DatabaseSync): SQLiteDatabasePort {
  return {
    execAsync: async (sql) => native.exec(sql),
    runAsync: async (sql, ...params: SqliteBindValue[]) =>
      native.prepare(sql).run(...params),
    getFirstAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
      (native.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T,>(sql: string, ...params: SqliteBindValue[]) =>
      native.prepare(sql).all(...params) as T[],
    withTransactionAsync: async (work) => {
      native.exec("BEGIN IMMEDIATE");
      try {
        await work();
        native.exec("COMMIT");
      } catch (cause) {
        native.exec("ROLLBACK");
        throw cause;
      }
    },
  };
}

const secrets = {
  put: async () => {
    throw new Error("No key should be written while browsing.");
  },
  remove: async () => {},
  resolveHeaders: async () => ({}),
};

const serverModels: typeof fetch = async () =>
  new Response(JSON.stringify({ data: [{ id: "fake-fast" }] }), {
    headers: { "content-type": "application/json" },
  });

describe("permission for a saved http:// server", () => {
  it("is needed only for an http endpoint that has not been allowed", () => {
    assert.equal(
      localHttpPermissionNeeded({ endpoint: "http://192.168.1.20:1234" }),
      "http://192.168.1.20:1234",
    );
    assert.equal(
      localHttpPermissionNeeded({
        endpoint: "http://192.168.1.20:1234/v1",
        cleartextAuthorized: false,
      }),
      "http://192.168.1.20:1234",
    );
    assert.equal(
      localHttpPermissionNeeded({
        endpoint: "http://192.168.1.20:1234",
        cleartextAuthorized: true,
      }),
      null,
    );
    assert.equal(
      localHttpPermissionNeeded({ endpoint: "https://fixture.example/v1" }),
      null,
    );
    assert.equal(localHttpPermissionNeeded({}), null);
    assert.equal(localHttpPermissionNeeded({ endpoint: "not a url" }), null);
  });

  it("names the server, the address and the risk", () => {
    const notice = localHttpNotice("LM Studio", "http://192.168.1.20:1234");
    assert.match(notice, /LM Studio/);
    assert.match(notice, /http:\/\/192\.168\.1\.20:1234/);
    assert.match(notice, /not encrypted/);
  });

  it("lets a server saved in Settings list its models once the person allows it", async () => {
    const native = withStoreTables(new DatabaseSync(":memory:"));
    const db = database(native);
    try {
      native.exec("CREATE TABLE conversations(id TEXT PRIMARY KEY)");
      const saved = await new SQLiteConnectionRepository(
        db,
        () => "00000000-0000-7000-8000-000000000051",
      ).save({
        name: "LM Studio",
        kind: "lm-studio",
        host: "http://127.0.0.1:8899",
      });
      const catalog = await openConnectionCatalog(db);
      const adopted = (await catalog.get(saved.id))!;
      const origin = localHttpPermissionNeeded(adopted);
      assert.equal(origin, "http://127.0.0.1:8899");
      await assert.rejects(
        () =>
          createRegisteredConnectionModels(
            adopted,
            secrets,
            serverModels,
          ).inventory(saved.id),
        /Cleartext HTTP is not authorized/,
      );

      const allowed = await allowLocalHttp(catalog, saved.id, origin!);
      assert.equal(allowed.cleartextAuthorized, true);
      assert.equal(localHttpPermissionNeeded(allowed), null);
      assert.equal((await catalog.get(saved.id))?.cleartextAuthorized, true);
      assert.deepEqual(
        (
          await createRegisteredConnectionModels(
            allowed,
            secrets,
            serverModels,
          ).inventory(saved.id)
        ).map((model) => model.id),
        ["fake-fast"],
      );
    } finally {
      native.close();
    }
  });

  it("does not carry the permission to a different address", async () => {
    const native = withStoreTables(new DatabaseSync(":memory:"));
    const db = database(native);
    try {
      native.exec("CREATE TABLE conversations(id TEXT PRIMARY KEY)");
      const repository = new SQLiteConnectionRepository(
        db,
        () => "00000000-0000-7000-8000-000000000052",
      );
      const saved = await repository.save({
        name: "LM Studio",
        kind: "lm-studio",
        host: "http://192.168.1.20:1234",
      });
      const catalog = await openConnectionCatalog(db);
      await assert.rejects(
        () => allowLocalHttp(catalog, saved.id, "http://192.168.1.99:1234"),
        /address changed/,
      );
      assert.equal((await catalog.get(saved.id))?.cleartextAuthorized, false);
      await allowLocalHttp(catalog, saved.id, "http://192.168.1.20:1234");
      await repository.save({
        id: saved.id,
        name: saved.name,
        kind: saved.kind,
        host: "http://192.168.1.21:1234",
      });
      assert.equal(
        localHttpPermissionNeeded((await catalog.get(saved.id))!),
        "http://192.168.1.21:1234",
      );
      await assert.rejects(
        () =>
          allowLocalHttp(
            catalog,
            "00000000-0000-7000-8000-000000000099",
            "http://192.168.1.21:1234",
          ),
        /no longer available/,
      );
    } finally {
      native.close();
    }
  });
});
