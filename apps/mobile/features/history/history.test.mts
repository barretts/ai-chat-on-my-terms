import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  EMPTY_GROUPS,
  SEARCH_PLACEHOLDER,
  archiveStaysOutsideSelect,
  coldOpenHome,
  deleteConfirmationText,
  deleteSelectedRows,
  DraftShelf,
  enterHomeMode,
  filterHomeQuery,
  formatHistoryDate,
  formatHistoryDayMonthYear,
  groupRowMark,
  groupRowOpenPlan,
  historyRowLabel,
  historyRowReducer,
  homeFab,
  homeOverflowItems,
  IDLE_ROW,
  personaStripTarget,
  planNewChat,
  planSelectionMove,
  rowMenuActions,
  rowsForPile,
  selectionCountLabel,
  toggleSelection,
  type HistoryConversation,
} from "./index";

// Local-time constructors keep these assertions timezone independent.
const now = new Date(2026, 8, 28, 15, 30);
const iso = (...parts: [number, number, number, number?, number?]) =>
  new Date(
    parts[0],
    parts[1],
    parts[2],
    parts[3] ?? 12,
    parts[4] ?? 0,
  ).toISOString();

const conversation = (
  over: Partial<HistoryConversation> = {},
): HistoryConversation => ({
  id: "c1",
  title: "Owl survey",
  folderId: null,
  modelId: null,
  lastUsedAt: iso(2026, 8, 28, 9, 5),
  archivedAt: null,
  createdAt: iso(2026, 8, 1),
  updatedAt: iso(2026, 8, 1),
  kind: "solo",
  avatarAttachmentId: null,
  personaPhotoAttachmentId: null,
  preview: "Who cooks for you",
  ...over,
});

describe("history dates", () => {
  it("uses the shortest unambiguous form", () => {
    assert.equal(formatHistoryDate(iso(2026, 8, 28, 9, 5), now), "9:05 AM");
    assert.equal(formatHistoryDate(iso(2026, 8, 28, 0, 0), now), "12:00 AM");
    assert.equal(formatHistoryDate(iso(2026, 8, 28, 13, 40), now), "1:40 PM");
    assert.equal(formatHistoryDate(iso(2026, 8, 27, 23, 59), now), "Yesterday");
    assert.equal(formatHistoryDate(iso(2026, 8, 22), now), "Tue");
    assert.equal(formatHistoryDate(iso(2026, 8, 21), now), "Sep 21");
    assert.equal(formatHistoryDate(iso(2025, 11, 31), now), "Dec 31, 2025");
    assert.equal(formatHistoryDate("not a date", now), "");
    assert.equal(formatHistoryDate(null, now), "");
  });
});

describe("history rows", () => {
  it("reads title, state, date and preview in one sentence", () => {
    assert.equal(
      historyRowLabel(conversation(), { current: true, now }),
      "Owl survey, open now, 9:05 AM, Who cooks for you",
    );
    assert.equal(
      historyRowLabel(
        conversation({ title: "  ", preview: null, lastUsedAt: null }),
        { current: false, now },
      ),
      "New chat, Sep 1, no messages yet",
    );
  });

  it("says group chat in the row sentence for room conversations", () => {
    assert.equal(
      historyRowLabel(
        conversation({ kind: "group", title: "Fog Horns", lastUsedAt: null }),
        { current: false, now },
      ),
      "Fog Horns, group chat, Sep 1, Who cooks for you",
    );
  });

  it("opens actions for one row at a time and confirms before delete", () => {
    let state = historyRowReducer(IDLE_ROW, {
      type: "toggle-actions",
      id: "a",
    });
    assert.deepEqual(state, { kind: "actions", id: "a" });
    state = historyRowReducer(state, { type: "toggle-actions", id: "b" });
    assert.deepEqual(state, { kind: "actions", id: "b" });
    state = historyRowReducer(state, { type: "request-delete", id: "b" });
    assert.deepEqual(state, { kind: "confirm-delete", id: "b" });
    // Tapping More again on the same row backs out of the confirmation.
    assert.deepEqual(
      historyRowReducer(state, { type: "toggle-actions", id: "b" }),
      IDLE_ROW,
    );
    assert.deepEqual(historyRowReducer(state, { type: "dismiss" }), IDLE_ROW);
  });

  it("explains exactly what delete removes and what happens next", () => {
    assert.equal(
      deleteConfirmationText({
        title: "Owl survey",
        current: false,
        working: false,
      }),
      'Delete "Owl survey" for good? Its messages and attachments will be removed from this phone. Saved memories stay in Memory.',
    );
    assert.match(
      deleteConfirmationText({ title: "x", current: true, working: true }),
      /reply being written will stop, and a new empty chat will take its place\.$/,
    );
    assert.match(
      deleteConfirmationText({ title: "x", current: true, working: false }),
      /Memory\. A new empty chat will take its place\.$/,
    );
  });
});

describe("new chat", () => {
  it("asks before interrupting a reply and does not stack empty chats", () => {
    assert.equal(
      planNewChat({ working: true, messageCount: 0 }),
      "confirm-stop",
    );
    assert.equal(
      planNewChat({ working: true, messageCount: 4 }),
      "confirm-stop",
    );
    assert.equal(
      planNewChat({ working: false, messageCount: 0 }),
      "already-new",
    );
    assert.equal(planNewChat({ working: false, messageCount: 2 }), "create");
  });

  it("keeps unsent drafts per conversation", () => {
    const shelf = new DraftShelf();
    shelf.put("a", "half a thought");
    shelf.put("b", "   ");
    assert.equal(shelf.get("a"), "half a thought");
    assert.equal(shelf.has("b"), false);
    shelf.put("a", "");
    assert.equal(shelf.has("a"), false);
    shelf.put("a", "again");
    shelf.forget("a");
    assert.equal(shelf.get("a"), "");
  });
});

describe("home list", () => {
  it("opens on chats with no screen title and no settings visit", () => {
    assert.deepEqual(coldOpenHome(), {
      pile: "chats",
      mode: "browse",
      screenTitle: null,
      requiresSettings: false,
    });
  });

  it("switches piles and explains an empty group list", () => {
    const rows = [
      conversation(),
      conversation({ id: "g1", kind: "group", title: "Fog Horns" }),
    ];
    assert.deepEqual(
      rowsForPile(rows, "chats").map((row) => row.id),
      ["c1"],
    );
    assert.deepEqual(
      rowsForPile(rows, "groups").map((row) => row.id),
      ["g1"],
    );
    assert.equal(EMPTY_GROUPS.title, "No group chats yet");
    assert.match(EMPTY_GROUPS.explanation, /several AIs together/);
    assert.equal(EMPTY_GROUPS.action, "+ New Group Chat");
  });

  it("sends each fab to the existing create path in one action", () => {
    assert.deepEqual(homeFab("chats"), {
      label: "Chat",
      action: "solo-chat",
      icon: "message",
    });
    assert.deepEqual(homeFab("groups"), {
      label: "Group",
      action: "new-group",
      icon: "account-plus",
    });
    assert.equal(homeFab("groups").action, "new-group");
  });

  it("keeps archive on the row menu without entering Select", () => {
    assert.deepEqual(rowMenuActions("browse"), ["Rename", "Archive", "Delete"]);
    assert.equal(archiveStaysOutsideSelect("browse"), true);
    assert.equal(archiveStaysOutsideSelect("select"), false);
  });

  it("shows the date in the given locale and a group mark without a shared picture", () => {
    const at = "2026-09-28T09:05:00Z";
    const gb = { locale: "en-GB", timeZone: "UTC" };
    assert.equal(formatHistoryDayMonthYear(at, gb), "28/09/2026");
    assert.equal(
      formatHistoryDayMonthYear("2025-01-05T12:00:00Z", gb),
      "05/01/2025",
    );
    // The order follows the locale, and the day follows the time zone.
    assert.equal(
      formatHistoryDayMonthYear(at, { locale: "en-US", timeZone: "UTC" }),
      "9/28/26",
    );
    assert.equal(
      formatHistoryDayMonthYear(at, { locale: "de-DE", timeZone: "UTC" }),
      "28.09.26",
    );
    assert.equal(
      formatHistoryDayMonthYear("2026-09-28T23:30:00Z", {
        locale: "en-US",
        timeZone: "Asia/Tokyo",
      }),
      "9/29/26",
    );
    assert.equal(formatHistoryDayMonthYear("not a date"), "");
    assert.equal(
      groupRowMark(
        conversation({
          kind: "group",
          avatarAttachmentId: null,
          personaPhotoAttachmentId: "photo",
        }),
      ),
      "group",
    );
    assert.equal(
      groupRowMark(conversation({ avatarAttachmentId: "pic" })),
      "photo",
    );
  });

  it("records the existing persona route and the group thread route", () => {
    assert.deepEqual(personaStripTarget("mini"), {
      screen: "personas",
      personaId: "mini",
    });
    assert.deepEqual(personaStripTarget("new"), {
      screen: "personas",
      create: true,
    });
    assert.deepEqual(
      groupRowOpenPlan(conversation({ id: "room-chat", kind: "group" })),
      {
        kind: "group",
        pathname: "/group-chat",
        conversationId: "room-chat",
      },
    );
  });

  it("matches a preview line and restores the full list when cleared", () => {
    const rows = [
      conversation({
        id: "lisbon",
        title: "Trip",
        preview: "Beach days in Lisbon",
      }),
      conversation({
        id: "other",
        title: "Owl survey",
        preview: "Who cooks for you",
      }),
    ];
    assert.deepEqual(
      filterHomeQuery(rows, "lisbon").map((row) => row.id),
      ["lisbon"],
    );
    assert.deepEqual(
      filterHomeQuery(rows, "").map((row) => row.id),
      ["lisbon", "other"],
    );
    assert.equal(SEARCH_PLACEHOLDER, "Search conversations…");
  });

  it("selects more than one row, moves or deletes, and puts the keyboard down", () => {
    const entered = enterHomeMode("select");
    assert.equal(entered.keyboard, "down");
    const ids = toggleSelection(toggleSelection([], "a"), "b");
    assert.deepEqual(ids, ["a", "b"]);
    assert.equal(selectionCountLabel(ids.length), "2 selected");
    assert.deepEqual(planSelectionMove(ids, "folder-1"), {
      ids: ["a", "b"],
      folderId: "folder-1",
    });
    const rows = [
      conversation({ id: "a" }),
      conversation({ id: "b" }),
      conversation({ id: "c" }),
    ];
    assert.equal(deleteSelectedRows(rows, ids, false).length, 3);
    assert.deepEqual(
      deleteSelectedRows(rows, ids, true).map((row) => row.id),
      ["c"],
    );
  });

  it("adds Arena mode beside Search, Select, and New Group Chat", () => {
    const labels = homeOverflowItems().map((item) => item.label);
    assert.deepEqual(labels, [
      "Search",
      "Select",
      "Arena mode",
      "New Group Chat",
    ]);
  });
});
