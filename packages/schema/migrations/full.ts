import "../extensions/register.js";
import "../extensions/jobs-register.js";
import "../extensions/persona-memory-arena-tools-register.js";
import "../extensions/conversation-archive-register.js";
import "../extensions/group-chat-register.js";
import "../extensions/group-reply-timing-register.js";
import "../extensions/adopt-local-tables-register.js";
import "../extensions/connections-register.js";
import "../extensions/app-prefs-register.js";
import "../extensions/drop-old-connection-tables-register.js";

export { migrateSQLite } from "./runner.js";
export type { SQLiteMigrationAdapter } from "./runner.js";
