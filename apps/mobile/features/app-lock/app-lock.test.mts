import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  GRACE_MILLISECONDS,
  GRACE_PERIODS,
  createLockSession,
} from "@locallab/app-lock";
import type { HashPort, LockRecord, LockRecordStore } from "@locallab/app-lock";
import {
  DEFAULT_LOCK_PREFS,
  GRACE_LABELS,
  PIN_STAYS_ON_DEVICE,
  createDeviceLockSession,
  createLockPrefsStore,
  noteAppActivity,
} from "./index";

function fakeDb() {
  const rows = new Map<string, string>();
  return {
    async execAsync(sql: string) {
      void sql;
    },
    async runAsync(sql: string, doc: string) {
      if (sql.includes("INSERT INTO app_lock_prefs")) rows.set("lock", doc);
    },
    async getFirstAsync<T>(sql: string): Promise<T | null> {
      if (sql.includes("FROM app_lock_prefs")) {
        const doc = rows.get("lock");
        return doc === undefined ? null : ({ doc } as T);
      }
      return null;
    },
    rows,
  };
}

describe("app lock preferences", () => {
  it("round-trips grace and falls back to defaults on bad rows", async () => {
    const db = fakeDb();
    const store = createLockPrefsStore(db as never);
    expect(await store.load()).toEqual(DEFAULT_LOCK_PREFS);
    await store.save({ version: 1, grace: "fifteenMinutes" });
    expect(await store.load()).toEqual({
      version: 1,
      grace: "fifteenMinutes",
    });
    db.rows.set("lock", "{ not json");
    expect(await store.load()).toEqual(DEFAULT_LOCK_PREFS);
    db.rows.set("lock", JSON.stringify({ version: 1, grace: "eternity" }));
    expect(await store.load()).toEqual(DEFAULT_LOCK_PREFS);
    await store.save({ version: 1, grace: "eternity" as never });
    expect(await store.load()).toEqual(DEFAULT_LOCK_PREFS);
  });

  it("stored grace drives the session gate", async () => {
    const db = fakeDb();
    await createLockPrefsStore(db as never).save({
      version: 1,
      grace: "oneHour",
    });
    const loaded = await createLockPrefsStore(db as never).load();
    let record: LockRecord | null = {
      version: 1,
      kind: "pin",
      algorithm: "test",
      salt: "aa",
      hash: "deadbeef",
      digits: 4,
    };
    const records: LockRecordStore = {
      async load() {
        return record;
      },
      async save(next) {
        record = next;
      },
      async clear() {
        record = null;
      },
    };
    const hash: HashPort = {
      algorithm: "test",
      async hash() {
        return "deadbeef";
      },
      randomSalt: () => "aa",
    };
    const session = createLockSession({ hash, records });
    session.setGrace(loaded.grace);
    await session.coldStart();
    expect(session.status()).toEqual({ locked: true, reason: "cold-start" });
    expect((await session.unlockWithPin("1234")).ok).toBe(true);
    session.backgrounded(0);
    session.foregrounded(60_000);
    expect(session.status().locked).toBe(false);
    session.backgrounded(0);
    session.foregrounded(3_600_001);
    expect(session.status()).toEqual({
      locked: true,
      reason: "grace-expiry",
    });
  });
});

function pinHash(): HashPort {
  return {
    algorithm: "sha256-salt-v1",
    async hash(salt, pin) {
      return createHash("sha256").update(`${salt}:${pin}`).digest("hex");
    },
    randomSalt: () => "device-salt",
  };
}

function memoryRecords(): LockRecordStore {
  let record: LockRecord | null = null;
  return {
    async load() {
      return record;
    },
    async save(next) {
      record = next;
    },
    async clear() {
      record = null;
    },
  };
}

describe("app lock without a purchase", () => {
  it("turns the lock on with no purchase, keeps a wrong PIN covered, and requires the PIN to turn off", async () => {
    const records = memoryRecords();
    let purchaseChecks = 0;
    const session = createDeviceLockSession({
      hash: pinHash(),
      records,
      entitlements: {
        async isPro() {
          purchaseChecks += 1;
          return false;
        },
      },
    });

    expect(await session.setPin("1234")).toEqual({ ok: true });
    expect(purchaseChecks).toBe(0);
    expect(await session.hasLock()).toBe(true);
    const stored = await records.load();
    expect(stored).toMatchObject({
      kind: "pin",
      digits: 4,
      salt: "device-salt",
    });
    expect(stored).not.toHaveProperty("pin");
    expect(JSON.stringify(stored)).not.toContain('"1234"');

    await session.coldStart();
    expect(session.status()).toEqual({ locked: true, reason: "cold-start" });

    expect(await session.unlockWithPin("9999")).toEqual({
      ok: false,
      reason: "incorrect PIN",
    });
    expect(session.status()).toEqual({ locked: true, reason: "cold-start" });
    expect(await session.hasLock()).toBe(true);

    session.biometricPort({
      async isAvailable() {
        return true;
      },
      async authenticate() {
        return "cancelled";
      },
    });
    expect((await session.unlockWithBiometric()).ok).toBe(false);
    expect(session.status().locked).toBe(true);

    session.biometricPort({
      async isAvailable() {
        return true;
      },
      async authenticate() {
        return "success";
      },
    });
    expect(await session.unlockWithBiometric()).toEqual({ ok: true });
    expect(session.status()).toEqual({ locked: false, reason: null });

    session.setGrace("immediate");
    expect(noteAppActivity(session, "active", "background", 1_000)).toBe(false);
    expect(session.status().locked).toBe(false);
    expect(noteAppActivity(session, "background", "active", 1_001)).toBe(true);
    expect(session.status()).toEqual({ locked: true, reason: "grace-expiry" });
    expect(await session.unlockWithPin("1234")).toEqual({ ok: true });
    expect(session.status().locked).toBe(false);

    expect((await session.disableWithPin("0000")).ok).toBe(false);
    expect(await session.hasLock()).toBe(true);
    expect(session.status().locked).toBe(false);
    expect(await session.disableWithPin("1234")).toEqual({ ok: true });
    expect(await session.hasLock()).toBe(false);

    expect(noteAppActivity(session, "active", "inactive", 2_000)).toBe(false);
    expect(noteAppActivity(session, "inactive", "active", 2_001)).toBe(true);
    expect(session.status()).toEqual({ locked: false, reason: null });
  });

  it("offers the inventory grace choices and keeps the PIN out of preferences", async () => {
    expect([...GRACE_PERIODS]).toEqual([
      "immediate",
      "fifteenSeconds",
      "oneMinute",
      "fiveMinutes",
      "fifteenMinutes",
      "oneHour",
    ]);
    expect(GRACE_LABELS).toEqual({
      immediate: "Immediate",
      fifteenSeconds: "15 seconds",
      oneMinute: "1 minute",
      fiveMinutes: "5 minutes",
      fifteenMinutes: "15 minutes",
      oneHour: "1 hour",
    });
    expect(GRACE_MILLISECONDS).toEqual({
      immediate: 0,
      fifteenSeconds: 15_000,
      oneMinute: 60_000,
      fiveMinutes: 300_000,
      fifteenMinutes: 900_000,
      oneHour: 3_600_000,
    });
    expect(PIN_STAYS_ON_DEVICE).toMatch(/stays on this device/i);
    expect(PIN_STAYS_ON_DEVICE).not.toMatch(/\bPro\b|\$|FREE|paywall|price/i);

    const db = fakeDb();
    const prefs = createLockPrefsStore(db as never);
    for (const grace of GRACE_PERIODS) {
      await prefs.save({ version: 1, grace, pin: "1234" } as never);
      expect(await prefs.load()).toEqual({ version: 1, grace });
      expect(db.rows.get("lock")).not.toContain("1234");

      const session = createDeviceLockSession({
        hash: pinHash(),
        records: memoryRecords(),
        entitlements: {
          async isPro() {
            return false;
          },
        },
      });
      expect((await session.setPin("1234")).ok).toBe(true);
      session.setGrace(grace);
      const wait = GRACE_MILLISECONDS[grace];
      noteAppActivity(session, "active", "background", 0);
      noteAppActivity(session, "background", "active", wait);
      expect(session.status().locked).toBe(false);
      noteAppActivity(session, "active", "background", 0);
      noteAppActivity(session, "background", "active", wait + 1);
      expect(session.status()).toEqual({
        locked: true,
        reason: "grace-expiry",
      });
    }
  });

  it("shows no price and does not consult a billing port from the lock screen", () => {
    const section = readFileSync(
      new URL("./section.tsx", import.meta.url),
      "utf8",
    );
    const provider = readFileSync(
      new URL("./provider.tsx", import.meta.url),
      "utf8",
    );
    const banned = /\bPro\b|\$\d|FREE|paywall|Get Pro|price/i;
    expect(section).not.toMatch(banned);
    expect(provider).not.toMatch(banned);
    expect(section).toContain("PIN_STAYS_ON_DEVICE");
    expect(section).toContain("GRACE_LABELS");
    expect(section).toContain("GRACE_PERIODS.map");
    expect(provider).toContain("createDeviceLockSession");
    expect(provider).toContain("noteAppActivity");
    expect(provider).not.toMatch(/createLockSession\b/);
    expect(provider).not.toMatch(/entitlements:/);
  });
});
