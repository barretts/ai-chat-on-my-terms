import { registerMigration } from "../migrations/registry.js";

export const GROUP_REPLY_TIMING_MIGRATION = registerMigration(
  "0010-group-reply-timing",
  new URL("./0010_group_reply_timing.sql", import.meta.url),
);
