import {
  ArchiveValidationError,
  type ArchiveGroupRoom,
} from "@locallab/chat/archives";
import { EntityIdSchema } from "@locallab/contracts/identity";
import { SQLiteGroupConfigStore } from "@locallab/groups/config";
import type { SQLiteDatabasePort } from "@locallab/storage-sqlite-core";

type ArchivedGroup = {
  groupRooms?: ArchiveGroupRoom[];
  preferredRoomId?: string;
};

export async function readArchivedGroups(
  db: SQLiteDatabasePort,
): Promise<Map<string, ArchivedGroup>> {
  const groups = new Map<string, ArchivedGroup>();
  const table = await db.getFirstAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='group_rooms'",
  );
  if (!table) return groups;
  const groupFor = (conversationId: string) => {
    const group = groups.get(conversationId) ?? {};
    groups.set(conversationId, group);
    return group;
  };
  const store = new SQLiteGroupConfigStore(db);
  const rows = await db.getAllAsync<{ id: string; conversation_id: string }>(
    `SELECT room.id,room.conversation_id FROM group_rooms room
     JOIN conversations owner ON owner.id=room.conversation_id
     ORDER BY room.created_at,room.id`,
  );
  const includedRooms = new Set<string>();
  for (const { id, conversation_id } of rows) {
    const room = await store.loadRoom(id);
    if (!room) continue;
    const group = groupFor(conversation_id);
    group.groupRooms ??= [];
    group.groupRooms.push({
      id,
      name: room.name,
      scenario: room.scenario,
      userDisplayName: room.userDisplayName,
      settings: room.settings,
      participants: room.participants.map((participant) => ({
        ...participant,
        id: EntityIdSchema.parse(participant.id),
      })),
    });
    includedRooms.add(id);
  }
  const markers = await db.getAllAsync<{
    conversation_id: string;
    group_room_id: string;
  }>("SELECT conversation_id,group_room_id FROM group_room_conversations");
  for (const marker of markers) {
    if (includedRooms.has(marker.group_room_id))
      groupFor(marker.conversation_id).preferredRoomId = marker.group_room_id;
  }
  return groups;
}

export function validateArchivedRooms(
  value: unknown,
): readonly ArchiveGroupRoom[] {
  if (value === undefined) return [];
  if (!Array.isArray(value))
    throw new ArchiveValidationError("Invalid archived group rooms");

  for (const room of value) {
    if (
      !isRecord(room) ||
      !validEntityId(room.id) ||
      typeof room.name !== "string" ||
      typeof room.scenario !== "string" ||
      typeof room.userDisplayName !== "string" ||
      !Array.isArray(room.participants)
    )
      throw new ArchiveValidationError("Invalid archived group room");
    const settings = room.settings;
    if (
      !isRecord(settings) ||
      (settings.conversationMode !== "discussion" &&
        settings.conversationMode !== "independent") ||
      (settings.speakerOrder !== "round-robin" &&
        settings.speakerOrder !== "dice" &&
        settings.speakerOrder !== "topic-interest") ||
      (settings.replyDisplay !== "complete" &&
        settings.replyDisplay !== "live") ||
      (settings.replyTiming !== undefined &&
        settings.replyTiming !== "sequential" &&
        settings.replyTiming !== "together") ||
      !isNullableString(settings.sharedModelId) ||
      typeof settings.responseLimitTokens !== "number" ||
      !Number.isSafeInteger(settings.responseLimitTokens) ||
      settings.responseLimitTokens < 16 ||
      settings.responseLimitTokens > 4096
    )
      throw new ArchiveValidationError("Invalid archived group room settings");
    for (const participant of room.participants) {
      if (
        !isRecord(participant) ||
        !validEntityId(participant.id) ||
        (participant.personaId !== null &&
          !validEntityId(participant.personaId)) ||
        (participant.providerConnectionId !== null &&
          !validEntityId(participant.providerConnectionId)) ||
        !isNullableString(participant.modelId) ||
        typeof participant.displayName !== "string" ||
        typeof participant.accentColor !== "string" ||
        typeof participant.systemPrompt !== "string" ||
        (participant.voice !== null && !isRecord(participant.voice)) ||
        typeof participant.toolsEnabled !== "boolean" ||
        typeof participant.drunk !== "boolean"
      )
        throw new ArchiveValidationError("Invalid archived group participant");
    }
  }
  return value as ArchiveGroupRoom[];
}

export function validEntityId(value: unknown): value is string {
  return EntityIdSchema.safeParse(value).success;
}

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
