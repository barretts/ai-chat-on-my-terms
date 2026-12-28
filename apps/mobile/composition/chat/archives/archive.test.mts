import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import {
  mkdtemp,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, it, vi } from "vitest";
import {
  exportAllChatsZip,
  importAllChatsZip,
  type ArchiveConversation,
} from "@locallab/chat/archives";
import {
  BlobStore,
  SQLiteBlobCatalog,
  type BlobFilePort,
} from "@locallab/storage/blobs";
import {
  initializeChatHistory,
  SQLiteChatHistory,
} from "@locallab/chat/history";
import {
  defaultGroupRoomSettings,
  emptyGroupParticipant,
  SQLiteGroupConfigStore,
} from "@locallab/groups/config";
import { SQLiteChatAttachments } from "../../../../../packages/chat/integration/src/features";
import type {
  SQLiteDatabasePort,
  SqliteBindValue,
} from "@locallab/storage/sqlite-core";
import { importLMStudioFile } from "../../../features/archives";
import { SQLiteWorkspaceFiles } from "../../../features/workspace-files/store";
import { createChatId } from "../../first-run-chat";
import { createMobileArchivePorts } from "./index";
import { sharedMobileDatabase } from "../../../platform/database";
import { mobileArchiveZip } from "./zip";
import { conversationPdfHtml } from "./native";
import type { ArchiveFilePort } from "./types";
import { withStoreTables } from "../../../platform/migrated-test-database.mts";

const enc = new TextEncoder();
const dec = new TextDecoder();
const now = "2026-09-26T15:00:00.000Z";

function adapter(native: DatabaseSync): SQLiteDatabasePort {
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
      } catch (error) {
        native.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

async function open(directory: string, initialize = true) {
  const native = withStoreTables(
    new DatabaseSync(join(directory, "chat.sqlite")),
  );
  const db = sharedMobileDatabase(adapter(native));
  await db.execAsync("PRAGMA foreign_keys=ON");
  if (initialize)
    await db.execAsync(
      await readFile(
        new URL(
          "../../../../../packages/schema/core/001_core.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
  await initializeChatHistory(db);
  const catalog = new SQLiteBlobCatalog(db);
  await catalog.initialize();
  const files: BlobFilePort = {
    readExternal: (uri) => readFile(uri),
    readManaged: (path) => readFile(join(directory, path)),
    writeManaged: async (path, bytes) => {
      await mkdir(dirname(join(directory, path)), { recursive: true });
      await writeFile(join(directory, path), bytes);
    },
    moveManaged: (source, dest) =>
      rename(join(directory, source), join(directory, dest)),
    removeManaged: (path) => rm(join(directory, path), { force: true }),
    listManaged: async () => [],
  };
  const blobs = new BlobStore(files, catalog, "blobs", {
    randomUUID,
    sha256: async (bytes) => createHash("sha256").update(bytes).digest("hex"),
  });
  const attachments = new SQLiteChatAttachments(db, blobs);
  await attachments.initialize();
  return { native, db, blobs, attachments, catalog };
}

function picker(bytes?: Uint8Array) {
  const shared: Array<{ name: string; mimeType: string; bytes: Uint8Array }> =
    [];
  const port: ArchiveFilePort = {
    pick: async () => bytes,
    share: async (file) => {
      shared.push(file);
    },
  };
  return { shared, port };
}

async function seedArchiveGroup(
  db: SQLiteDatabasePort,
  conversationId: string,
) {
  await SQLiteGroupConfigStore.initialize(db);
  const groups = new SQLiteGroupConfigStore(db);
  const speaker = {
    ...emptyGroupParticipant(),
    id: createChatId(),
    displayName: "Ada",
    personaId: createChatId(),
    systemPrompt: "Use concise explanations.",
    voice: { rate: 0.8, password: "voice-secret" },
    toolsEnabled: true,
    drunk: true,
  };
  const other = {
    ...emptyGroupParticipant(),
    id: createChatId(),
    displayName: "Grace",
    providerConnectionId: createChatId(),
    modelId: "model-a",
  };
  const room = {
    id: null,
    conversationId,
    name: "Main room",
    scenario: "A planning conversation",
    userDisplayName: "Caller",
    settings: {
      conversationMode: "independent",
      speakerOrder: "topic-interest",
      replyDisplay: "live",
      replyTiming: "together",
      sharedModelId: "blob:local-model",
      responseLimitTokens: 400,
    },
    participants: [speaker, other],
  } as const;
  const roomId = await groups.saveRoom(room, createChatId);
  await groups.saveRoom(
    {
      ...room,
      name: "Second room",
      settings: defaultGroupRoomSettings(),
      participants: [{ ...other, id: null }],
    },
    createChatId,
  );
  await groups.markGroupConversation(conversationId, roomId);
  await groups.beginRound(
    roomId,
    conversationId,
    { trigger: "send", frozenOrder: [0, 1], settings: room.settings },
    createChatId,
  );
  return { speakerId: speaker.id, roomId, room };
}

describe("mobile chat archive composition", () => {
  it("imports LM Studio JSON into new IDs, reopens SQLite and shares TXT/PDF", async () => {
    const directory = await mkdtemp(join(tmpdir(), "locallab-archive-lm-"));
    let fixture = await open(directory);
    try {
      const io = picker(
        enc.encode(
          JSON.stringify({
            version: 1,
            conversations: [
              {
                id: "old-conversation",
                title: "Imported 日本語",
                messages: [
                  { id: "old-message", role: "user", content: "Hello" },
                ],
              },
            ],
          }),
        ),
      );
      let selected: string | undefined;
      const imported: string[] = [];
      const ports = createMobileArchivePorts({
        ...fixture,
        files: io.port,
        zip: mobileArchiveZip,
        selectedConversationId: () => selected,
        now: () => now,
        onImported(ids) {
          imported.push(...ids);
          selected = ids[0];
        },
      });
      assert.equal(await importLMStudioFile(ports), 1);
      assert.notEqual(imported[0], "old-conversation");
      fixture.native.close();
      fixture = await open(directory, false);
      const saved = await fixture.db.getFirstAsync<{ title: string }>(
        "SELECT title FROM conversations WHERE id=?",
        selected!,
      );
      assert.equal(saved?.title, "Imported 日本語");
      const messages = await fixture.db.getAllAsync<{
        id: string;
        parts_json: string;
      }>(
        "SELECT id,parts_json FROM messages WHERE conversation_id=?",
        selected!,
      );
      assert.notEqual(messages[0]?.id, "old-message");
      assert.deepEqual(JSON.parse(messages[0]!.parts_json), [
        { type: "text", text: "Hello" },
      ]);
      const reopened = createMobileArchivePorts({
        ...fixture,
        files: io.port,
        zip: mobileArchiveZip,
        selectedConversationId: () => selected,
        now: () => now,
      });
      await reopened.exportSelected("txt");
      await reopened.exportSelected("pdf");
      assert.match(dec.decode(io.shared[0]!.bytes), /Hello/);
      assert.equal(io.shared[0]!.mimeType, "text/plain");
      assert.match(dec.decode(io.shared[1]!.bytes), /^%PDF/);
      const badVersion = createMobileArchivePorts({
        ...fixture,
        files: picker(enc.encode('{"version":99,"conversations":[]}')).port,
        zip: mobileArchiveZip,
        selectedConversationId: () => selected,
      });
      await assert.rejects(
        importLMStudioFile(badVersion),
        /Unsupported LM Studio/,
      );
      assert.equal(
        (
          await fixture.db.getFirstAsync<{ n: number }>(
            "SELECT COUNT(*) n FROM conversations",
          )
        )?.n,
        1,
      );
    } finally {
      fixture.native.close();
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("round trips multiple group rooms, speaker history, variants, files, and attachments", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "locallab-archive-roundtrip-"),
    );
    let fixture = await open(directory);
    try {
      const conversationId = createChatId();
      const userId = randomUUID();
      const assistantId = randomUUID();
      const attachmentId = randomUUID();
      const bytes = new Uint8Array([1, 9, 3, 4]);
      const blob = await fixture.blobs.importBytes(bytes, {
        mimeType: "image/png",
      });
      const preview = await fixture.blobs.importBytes(
        new Uint8Array([3, 2, 1]),
        { mimeType: "image/png" },
      );
      await fixture.attachments.save({
        id: attachmentId,
        blobRef: blob.id,
        previewRef: preview.id,
        name: "image.png",
        mimeType: "image/png",
        kind: "image",
        byteLength: bytes.length,
        sha256: blob.sha256,
        extractedText: null,
        metadata: { apiKey: "descriptor-secret", orientation: 1 },
      });
      await fixture.attachments.retain(
        `conversation:${conversationId}`,
        attachmentId,
      );
      await fixture.blobs.addReference(preview.id, {
        ownerType: "message",
        ownerId: userId,
      });
      await fixture.db.runAsync(
        "INSERT INTO conversations(id,title,created_at,updated_at) VALUES(?,?,?,?)",
        conversationId,
        "A chat",
        now,
        now,
      );
      const { speakerId, roomId, room } = await seedArchiveGroup(
        fixture.db,
        conversationId,
      );
      const retiredSpeaker = createChatId();
      const workspace = await new SQLiteWorkspaceFiles(
        fixture.db,
        conversationId,
      ).write({ path: "notes.md", content: "Remember the original plan." });
      await fixture.db.runAsync(
        "INSERT INTO messages(id,conversation_id,role,parts_json,sequence) VALUES(?,?,?,?,0)",
        userId,
        conversationId,
        "user",
        JSON.stringify([
          { type: "text", text: "Look", apiKey: "message-secret" },
          { type: "image", attachmentId },
        ]),
      );
      await fixture.db.runAsync(
        "INSERT INTO messages(id,conversation_id,role,parts_json,sequence,participant_id) VALUES(?,?,?,?,1,?)",
        assistantId,
        conversationId,
        "assistant",
        JSON.stringify([{ type: "text", text: "First" }]),
        speakerId,
      );
      for (const [sequence, participantId, text] of [
        [2, retiredSpeaker, "A reply from a deleted seat"],
        [3, null, '{"nextSpeaker":0}'],
      ] as const) {
        await fixture.db.runAsync(
          "INSERT INTO messages(id,conversation_id,role,parts_json,sequence,participant_id) VALUES(?,?,?,?,?,?)",
          createChatId(),
          conversationId,
          "assistant",
          JSON.stringify([{ type: "text", text }]),
          sequence,
          participantId,
        );
      }
      const history = new SQLiteChatHistory(fixture.db);
      await history.addVariant({
        id: randomUUID(),
        messageId: assistantId,
        modelId: "model-a",
        content: [{ type: "text", text: "First" }],
        createdAt: now,
      });
      const selected = randomUUID();
      await history.addVariant({
        id: selected,
        messageId: assistantId,
        modelId: "model-b",
        content: [
          { type: "text", text: "Second", participantId: speakerId },
          {
            type: "tool-result",
            output: { password: "variant-secret", value: "safe" },
          },
        ],
        createdAt: now,
      });
      await history.selectVariant(assistantId, selected);
      const output = picker();
      const exporter = createMobileArchivePorts({
        ...fixture,
        files: output.port,
        zip: mobileArchiveZip,
        selectedConversationId: () => conversationId,
        now: () => now,
      });
      await exporter.exportAll();
      const zipped = output.shared[0]!.bytes;
      assert.deepEqual([...zipped.subarray(0, 2)], [80, 75]);
      const decoded = await importAllChatsZip(zipped, mobileArchiveZip);
      assert.equal(decoded.manifest.version, 2);
      assert.equal(decoded.conversations[0]?.groupRooms?.length, 2);
      assert.equal(decoded.conversations[0]?.preferredRoomId, roomId);
      assert.equal(
        decoded.conversations[0]?.messages[1]?.variants?.[1]?.selected,
        true,
      );
      const serialized =
        JSON.stringify(decoded.conversations) +
        decoded.assets
          .filter((a) => a.path.endsWith(".json"))
          .map((a) => dec.decode(a.bytes))
          .join("");
      assert.doesNotMatch(
        serialized,
        /descriptor-secret|message-secret|variant-secret|voice-secret/,
      );
      assert.equal(decoded.assets.length, 4);
      const imported: string[] = [];
      const importer = createMobileArchivePorts({
        ...fixture,
        files: picker(zipped).port,
        zip: mobileArchiveZip,
        selectedConversationId: () => conversationId,
        now: () => now,
        onImported: (ids) => {
          imported.push(...ids);
        },
      });
      assert.equal(await importer.importAll(), 1);
      assert.equal(await importer.importAll(), 1);
      assert.equal(new Set([conversationId, ...imported]).size, 3);
      const importedId = imported[0]!;
      fixture.native.close();
      fixture = await open(directory, false);
      assert.equal(
        (
          await fixture.db.getFirstAsync<{ n: number }>(
            "SELECT COUNT(*) n FROM conversations",
          )
        )?.n,
        3,
      );
      const restoredRooms = await fixture.db.getAllAsync<{
        id: string;
        name: string;
        conversation_id: string;
      }>(
        "SELECT id,name,conversation_id FROM group_rooms WHERE conversation_id!=? ORDER BY name",
        conversationId,
      );
      assert.deepEqual(
        restoredRooms.map(({ name }) => name),
        ["Main room", "Main room", "Second room", "Second room"],
      );
      assert.equal(new Set(restoredRooms.map(({ id }) => id)).size, 4);
      const restoredMainRoomIds = new Set<string>();
      const restoredSpeakerIds = new Set<string>();
      for (const id of imported) {
        const marker = await fixture.db.getFirstAsync<{
          group_room_id: string;
        }>(
          "SELECT group_room_id FROM group_room_conversations WHERE conversation_id=?",
          id,
        );
        assert.ok(marker);
        restoredMainRoomIds.add(marker.group_room_id);
        const restored = await new SQLiteGroupConfigStore(fixture.db).loadRoom(
          marker.group_room_id,
        );
        assert.equal(restored?.name, room.name);
        assert.equal(restored?.scenario, room.scenario);
        assert.equal(restored?.userDisplayName, room.userDisplayName);
        assert.equal(restored?.conversationId, id);
        assert.deepEqual(restored?.settings, room.settings);
        assert.deepEqual(
          restored?.participants.map((participant) => participant.displayName),
          ["Ada", "Grace"],
        );
        const seat = restored?.participants[0];
        assert.ok(seat?.id);
        assert.deepEqual(seat.voice, { rate: 0.8 });
        assert.equal(seat.toolsEnabled, true);
        assert.equal(seat.drunk, true);
        assert.equal(seat.personaId, room.participants[0].personaId);
        restoredSpeakerIds.add(seat.id);
        const history = await fixture.db.getAllAsync<{
          participant_id: string | null;
        }>(
          "SELECT participant_id FROM messages WHERE conversation_id=? ORDER BY sequence",
          id,
        );
        assert.equal(history[1]?.participant_id, seat.id);
        assert.ok(history[2]?.participant_id);
        assert.notEqual(history[2]?.participant_id, retiredSpeaker);
        assert.equal(
          restored?.participants.some(
            ({ id }) => id === history[2]?.participant_id,
          ),
          false,
        );
        assert.equal(history[3]?.participant_id, null);
        assert.deepEqual(
          await new SQLiteWorkspaceFiles(fixture.db, id).read("notes.md"),
          workspace,
        );
      }
      assert.equal(new Set([roomId, ...restoredMainRoomIds]).size, 3);
      assert.equal(new Set([speakerId, ...restoredSpeakerIds]).size, 3);
      assert.equal(
        (
          await fixture.db.getFirstAsync<{ n: number }>(
            "SELECT COUNT(*) n FROM group_rounds",
          )
        )?.n,
        1,
      );
      const importedMessages = await fixture.db.getAllAsync<{
        id: string;
        parts_json: string;
      }>(
        "SELECT id,parts_json FROM messages WHERE conversation_id=? ORDER BY sequence",
        importedId!,
      );
      const importedAttachment = JSON.parse(importedMessages[0]!.parts_json)[1]
        .attachmentId as string;
      assert.notEqual(importedAttachment, attachmentId);
      const descriptor = await fixture.attachments.get(importedAttachment);
      assert.ok(descriptor);
      assert.notEqual(descriptor.blobRef, blob.id);
      assert.deepEqual(
        [...(await fixture.blobs.read(descriptor.blobRef)).bytes],
        [...bytes],
      );
      assert.deepEqual(
        [...(await fixture.blobs.read(descriptor.previewRef!)).bytes],
        [3, 2, 1],
      );
      assert.deepEqual(descriptor.metadata, { orientation: 1 });
      const variants = await new SQLiteChatHistory(fixture.db).listVariants(
        importedMessages[1]!.id,
      );
      assert.deepEqual(
        variants.map((v) => v.selected),
        [false, true],
      );
      assert.equal(
        (variants[1]!.content[0] as { text: string }).text,
        "Second",
      );
      assert.ok(
        restoredSpeakerIds.has(
          (variants[1]!.content[0] as { participantId: string }).participantId,
        ),
      );
      assert.equal(
        (await fixture.attachments.listForOwner(`conversation:${importedId}`))
          .length,
        1,
      );
      assert.equal(
        (
          await fixture.attachments.listForOwner(
            `message:${importedMessages[0]!.id}`,
          )
        ).length,
        1,
      );
      assert.equal(
        (
          await fixture.db.getFirstAsync<{ n: number }>(
            "SELECT COUNT(*) n FROM blob_references WHERE owner_id LIKE 'archive-import:%'",
          )
        )?.n,
        0,
      );
    } finally {
      fixture.native.close();
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("validates group references before staging assets and rolls back a failed room write", async () => {
    const directory = await mkdtemp(join(tmpdir(), "locallab-group-archive-"));
    const fixture = await open(directory);
    try {
      await SQLiteGroupConfigStore.initialize(fixture.db);
      const participant = { ...emptyGroupParticipant(), id: createChatId() };
      const room = {
        id: createChatId(),
        name: "Imported room",
        scenario: "",
        userDisplayName: "",
        settings: defaultGroupRoomSettings(),
        participants: [participant],
      };
      const second = {
        ...room,
        id: createChatId(),
        name: "Fail this room",
        participants: [{ ...participant, id: createChatId() }],
      };
      const blobId = randomUUID();
      const conversation: ArchiveConversation = {
        id: createChatId(),
        title: "Imported group",
        preferredRoomId: room.id,
        groupRooms: [room, second],
        messages: [
          {
            id: createChatId(),
            role: "assistant",
            participantId: participant.id,
            parts: [{ type: "image", blobRef: blobId }],
          },
        ],
      };
      const archived = async (value: ArchiveConversation) =>
        createMobileArchivePorts({
          ...fixture,
          files: picker(
            await exportAllChatsZip(
              [value],
              [
                {
                  path: `blobs/${blobId}`,
                  mimeType: "image/png",
                  bytes: new Uint8Array([3, 1, 4]),
                },
              ],
              mobileArchiveZip,
              now,
            ),
          ).port,
          zip: mobileArchiveZip,
          selectedConversationId: () => undefined,
          now: () => now,
        });
      const stage = vi.spyOn(fixture.blobs, "importBytes");
      for (const malformed of [
        { ...conversation, groupRooms: [room, room] },
        {
          ...conversation,
          groupRooms: [room, { ...second, participants: [participant] }],
        },
        { ...conversation, preferredRoomId: createChatId() },
      ]) {
        await assert.rejects(
          (await archived(malformed)).importAll(),
          /duplicated|missing a preferred group room/,
        );
      }
      assert.equal(stage.mock.calls.length, 0);

      await fixture.db.execAsync(`
        CREATE TRIGGER fail_group_import BEFORE INSERT ON group_rooms
        WHEN NEW.name = 'Fail this room'
        BEGIN SELECT RAISE(ABORT, 'Room write failed'); END;
      `);
      await assert.rejects(
        (await archived(conversation)).importAll(),
        /Room write failed/,
      );
      assert.equal(stage.mock.calls.length, 1);
      const tableCounts = await fixture.db.getFirstAsync(`
        SELECT
          (SELECT COUNT(*) FROM conversations) AS chats,
          (SELECT COUNT(*) FROM group_rooms) AS rooms,
          (SELECT COUNT(*) FROM group_participants) AS seats,
          (SELECT COUNT(*) FROM managed_blobs) AS blobs
      `);
      assert.deepEqual(
        { ...tableCounts },
        { chats: 0, rooms: 0, seats: 0, blobs: 0 },
      );
    } finally {
      fixture.native.close();
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("rejects incomplete asset imports before persistence and discards staged copies", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "locallab-archive-invalid-"),
    );
    const fixture = await open(directory);
    try {
      const sourceId = randomUUID();
      const conversations: ArchiveConversation[] = [
        {
          id: "source",
          title: "Missing asset",
          messages: [
            {
              id: "message",
              role: "user",
              parts: [{ type: "image", blobRef: sourceId }],
            },
          ],
        },
      ];
      const bytes = await exportAllChatsZip(
        conversations,
        [
          {
            path: `blobs/${randomUUID()}`,
            mimeType: "image/png",
            bytes: new Uint8Array([4]),
          },
        ],
        mobileArchiveZip,
      );
      const ports = createMobileArchivePorts({
        ...fixture,
        files: picker(bytes).port,
        zip: mobileArchiveZip,
        selectedConversationId: () => undefined,
      });
      await assert.rejects(
        ports.importAll(),
        /missing a required managed asset/,
      );
      assert.equal(
        (
          await fixture.db.getFirstAsync<{ n: number }>(
            "SELECT COUNT(*) n FROM conversations",
          )
        )?.n,
        0,
      );
      assert.equal((await fixture.blobs.list()).length, 0);
      const invalid = createMobileArchivePorts({
        ...fixture,
        files: picker().port,
        zip: mobileArchiveZip,
        selectedConversationId: () => undefined,
      });
      await assert.rejects(
        invalid.saveImported([
          {
            id: "c",
            title: "bad",
            messages: [{ id: "m", role: "invalid-role", parts: [] }],
          },
        ]),
        /Invalid archived message/,
      );
      await assert.rejects(invalid.exportSelected("txt"), /Select a chat/);
      assert.equal(await invalid.importAll(), 0);
    } finally {
      fixture.native.close();
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("rejects unsafe and duplicate real ZIP entries and escapes Unicode PDF HTML", async () => {
    const { zipSync } = await import("fflate");
    const unsafe = zipSync({ "../outside": enc.encode("bad") });
    await assert.rejects(
      mobileArchiveZip.decode(unsafe),
      /Unsafe archive path/,
    );
    const duplicate = zipSync({
      "a/b": enc.encode("one"),
      "a\\b": enc.encode("two"),
    });
    await assert.rejects(
      mobileArchiveZip.decode(duplicate),
      /Duplicate archive entry/,
    );
    const intact = zipSync(
      { "asset.bin": new Uint8Array([1, 2, 3]) },
      { level: 0 },
    );
    await assert.rejects(
      mobileArchiveZip.decode(intact.subarray(0, intact.length - 1)),
      /malformed or incomplete/,
    );
    const corrupt = intact.slice();
    const view = new DataView(corrupt.buffer);
    const payload = 30 + view.getUint16(26, true) + view.getUint16(28, true);
    corrupt[payload] = corrupt[payload]! ^ 1;
    await assert.rejects(mobileArchiveZip.decode(corrupt), /integrity check/);
    const html = conversationPdfHtml({
      id: "c",
      title: "日本語 <script>alert(1)</script>",
      messages: [
        {
          id: "m",
          role: "user",
          parts: [{ type: "text", text: "<img src=x onerror=alert(2)> 😀" }],
        },
      ],
    });
    assert.match(html, /日本語/);
    assert.match(html, /😀/);
    assert.doesNotMatch(html, /<script>|<img /);
    assert.match(html, /&lt;script&gt;/);
  });
});
