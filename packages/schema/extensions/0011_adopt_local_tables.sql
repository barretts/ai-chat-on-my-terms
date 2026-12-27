-- Immutable migration: adopts the tables and indexes that application code
-- used to create for itself with CREATE ... IF NOT EXISTS, exactly as that
-- code wrote them. On an install that already has them this does nothing;
-- on a new install it creates what the stores would have created on first
-- use. Left out on purpose: tables an earlier migration already creates,
-- the semantic search tables (FTS5, not reachable in the app), the
-- compatibility probes, and the in-place rebuild of
-- web_research_settings_local, which stays in its store.
-- 64 tables, 19 indexes. Source of each statement is named above it.

-- apps/mobile/app/models.tsx
CREATE TABLE IF NOT EXISTS phone_model_choice_local (singleton INTEGER PRIMARY KEY CHECK(singleton=1), provider_id TEXT NOT NULL);

-- apps/mobile/composition/chat/connection-catalog.ts
CREATE TABLE IF NOT EXISTS connection_catalog_imports_local (connection_id TEXT PRIMARY KEY NOT NULL, imported_at TEXT NOT NULL);

-- apps/mobile/composition/chat/dictation.ts
CREATE TABLE IF NOT EXISTS dictation_preferences (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), locale TEXT NOT NULL, autosend INTEGER NOT NULL CHECK (autosend IN (0,1)));

-- apps/mobile/composition/chat/providers.ts
CREATE TABLE IF NOT EXISTS chat_provider_connections (id TEXT PRIMARY KEY NOT NULL, registration_json TEXT NOT NULL CHECK(json_valid(registration_json)), updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS chat_provider_selections (conversation_id TEXT PRIMARY KEY NOT NULL, connection_id TEXT NOT NULL, FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE, FOREIGN KEY(connection_id) REFERENCES chat_provider_connections(id) ON DELETE RESTRICT);

-- apps/mobile/composition/chat/selection.ts
CREATE TABLE IF NOT EXISTS chat_view_state (singleton INTEGER PRIMARY KEY CHECK(singleton=1), conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL);

-- apps/mobile/composition/chat/settings-store.ts
CREATE TABLE IF NOT EXISTS chat_parameter_presets (scope TEXT NOT NULL CHECK(scope IN ('global','model','persona','chat')), model_id TEXT NOT NULL DEFAULT '', persona_id TEXT NOT NULL DEFAULT '', conversation_id TEXT NOT NULL DEFAULT '', values_json TEXT NOT NULL CHECK(json_valid(values_json)), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), PRIMARY KEY(scope,model_id,persona_id,conversation_id));
CREATE TABLE IF NOT EXISTS chat_appearance (conversation_id TEXT PRIMARY KEY NOT NULL, appearance_json TEXT NOT NULL CHECK(json_valid(appearance_json)), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE IF NOT EXISTS chat_context_policies (conversation_id TEXT PRIMARY KEY NOT NULL, policy TEXT NOT NULL CHECK(policy IN ('stop','roll','cut-middle','summarize')));

-- apps/mobile/composition/chat/web-research-settings.ts
CREATE TABLE IF NOT EXISTS web_research_settings_local (id INTEGER PRIMARY KEY CHECK (id = 1), provider TEXT NOT NULL CHECK (provider IN ('public','brave','searxng')), credential_ref TEXT, mode TEXT CHECK (mode IN ('auto','manual','off')), endpoint TEXT);
CREATE TABLE IF NOT EXISTS web_research_conversation_overrides (conversation_id TEXT PRIMARY KEY, mode TEXT NOT NULL CHECK (mode IN ('auto','manual','off')));

-- apps/mobile/composition/first-run-chat/index.ts
CREATE TABLE IF NOT EXISTS first_run_chat_settings (mode TEXT PRIMARY KEY NOT NULL CHECK (mode IN ('local', 'openai')), conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, model_id TEXT NOT NULL, model_record_id TEXT NOT NULL REFERENCES models(id) ON DELETE RESTRICT, connection_id TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
CREATE INDEX IF NOT EXISTS first_run_chat_settings_conversation ON first_run_chat_settings(conversation_id);

-- apps/mobile/features/app-lock/index.ts
CREATE TABLE IF NOT EXISTS app_lock_prefs (scope TEXT PRIMARY KEY, doc TEXT NOT NULL);

-- apps/mobile/features/appearance-behavior/index.ts
CREATE TABLE IF NOT EXISTS appearance_behavior (scope TEXT PRIMARY KEY NOT NULL, doc TEXT NOT NULL);

-- apps/mobile/features/arena/share.ts
CREATE TABLE IF NOT EXISTS arena_share_pref (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)));

-- apps/mobile/features/composer/advanced/index.ts
CREATE TABLE IF NOT EXISTS composer_preferences (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), mode TEXT NOT NULL CHECK (mode IN ('shine', 'compact')), starter_suggestions INTEGER NOT NULL CHECK (starter_suggestions IN (0, 1)), return_sends INTEGER NOT NULL CHECK (return_sends IN (0, 1)));

-- apps/mobile/features/connections/advanced-prefs.ts
CREATE TABLE IF NOT EXISTS connections_advanced_prefs (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), value_json TEXT NOT NULL CHECK (json_valid(value_json)));

-- apps/mobile/features/connections/index.ts
CREATE TABLE IF NOT EXISTS provider_connections_local (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, host TEXT NOT NULL, credential_ref TEXT, header_refs_json TEXT NOT NULL, custom_headers_enabled INTEGER NOT NULL DEFAULT 0 CHECK (custom_headers_enabled IN (0, 1)), position INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS connection_active_target_local (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), target TEXT NOT NULL);

-- apps/mobile/features/data/about.ts
CREATE TABLE IF NOT EXISTS about_you (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), name TEXT NOT NULL DEFAULT '', blurb TEXT NOT NULL DEFAULT '' CHECK (length(blurb) <= 1500));

-- apps/mobile/features/data/analytics.ts
CREATE TABLE IF NOT EXISTS on_device_model_timings (id INTEGER PRIMARY KEY AUTOINCREMENT, model_id TEXT NOT NULL, model_name TEXT NOT NULL, messages INTEGER NOT NULL CHECK (messages >= 1), first_token_ms REAL NOT NULL CHECK (first_token_ms >= 0), tokens_per_second REAL NOT NULL CHECK (tokens_per_second >= 0), recorded_at TEXT NOT NULL);

-- apps/mobile/features/diagnostics/trace-log.ts
CREATE TABLE IF NOT EXISTS local_diagnostics (id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER NOT NULL, entries TEXT NOT NULL);

-- apps/mobile/features/live-activity/preference.ts
CREATE TABLE IF NOT EXISTS live_activity_pref (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)));

-- apps/mobile/features/media/image-form-store.ts
CREATE TABLE IF NOT EXISTS media_image_form (id TEXT PRIMARY KEY NOT NULL, value_json TEXT NOT NULL CHECK (json_valid(value_json)));

-- apps/mobile/features/models/selection.ts
CREATE TABLE IF NOT EXISTS model_manager_selections_local (connection_id TEXT PRIMARY KEY NOT NULL, model_id TEXT, active INTEGER NOT NULL CHECK(active IN (0,1)));
CREATE UNIQUE INDEX IF NOT EXISTS model_manager_one_active_local ON model_manager_selections_local(active) WHERE active=1;

-- apps/mobile/features/onboarding/index.ts
CREATE TABLE IF NOT EXISTS onboarding_state (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), completed INTEGER NOT NULL CHECK (completed IN (0, 1)), mode TEXT NOT NULL CHECK (mode IN ('beginner', 'power')), theme TEXT NOT NULL CHECK (theme IN ('system', 'light', 'dark')), model_id TEXT, completed_at TEXT);

-- apps/mobile/features/openai-endpoint-setup/index.ts
CREATE TABLE IF NOT EXISTS openai_first_run_setup (connection_id TEXT PRIMARY KEY NOT NULL, endpoint_url TEXT NOT NULL, model_id TEXT NOT NULL, api_key_ref TEXT NOT NULL, updated_at TEXT NOT NULL);

-- apps/mobile/features/themes/index.ts
CREATE TABLE IF NOT EXISTS theme_state (scope TEXT PRIMARY KEY NOT NULL, doc TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS custom_themes (id TEXT PRIMARY KEY NOT NULL, doc TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS theme_studio (id TEXT PRIMARY KEY NOT NULL, doc TEXT NOT NULL);

-- apps/mobile/features/themes/provider.tsx
CREATE TABLE IF NOT EXISTS workspace_layout_preferences (preference TEXT PRIMARY KEY NOT NULL, collapsed INTEGER NOT NULL CHECK(collapsed IN (0,1)));

-- apps/mobile/features/tool-settings/lmstudio-integrations.ts
CREATE TABLE IF NOT EXISTS lmstudio_integrations (id TEXT PRIMARY KEY, name TEXT NOT NULL, label TEXT NOT NULL, enabled INTEGER NOT NULL CHECK (enabled IN (0,1)));

-- apps/mobile/features/tool-settings/mcp-servers.ts
CREATE TABLE IF NOT EXISTS mcp_servers (id TEXT PRIMARY KEY, settings TEXT NOT NULL);

-- apps/mobile/features/tool-settings/settings.ts
CREATE TABLE IF NOT EXISTS tool_settings (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), settings TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tool_settings_conversation (conversation_id TEXT PRIMARY KEY, settings TEXT NOT NULL);

-- apps/mobile/features/tool-settings/tool-calling.ts
CREATE TABLE IF NOT EXISTS tool_integrated_mcp (id TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL, source TEXT NOT NULL CHECK (source IN ('manual', 'import')));
CREATE TABLE IF NOT EXISTS tool_ephemeral_mcp (id TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL, headers_json TEXT NOT NULL);

-- apps/mobile/features/voice/imports.ts
CREATE TABLE IF NOT EXISTS voice_transcription_imports (id TEXT PRIMARY KEY, name TEXT NOT NULL, audio_path TEXT NOT NULL, transcript TEXT NOT NULL, created_at INTEGER NOT NULL);

-- apps/mobile/features/voice/settings.ts
CREATE TABLE IF NOT EXISTS voice_preferences (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), settings TEXT NOT NULL);

-- apps/mobile/features/watch/settings.ts
CREATE TABLE IF NOT EXISTS watch_settings (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), show_personas INTEGER NOT NULL CHECK (show_personas IN (0, 1)), assistant_bubbles INTEGER NOT NULL CHECK (assistant_bubbles IN (0, 1)));

-- apps/mobile/features/widgets-ios/prompts.ts
CREATE TABLE IF NOT EXISTS widget_prompts (kind TEXT PRIMARY KEY CHECK (kind IN ('background', 'news')), prompt TEXT NOT NULL DEFAULT '', result TEXT, refreshed_at TEXT);

-- apps/mobile/features/workspace-files/store.ts
CREATE TABLE IF NOT EXISTS chat_workspace_files (conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, path TEXT NOT NULL COLLATE NOCASE, content TEXT NOT NULL, byte_length INTEGER NOT NULL CHECK(byte_length >= 0 AND byte_length <= 262144), revision INTEGER NOT NULL CHECK(revision >= 1), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(conversation_id, path));

-- apps/mobile/platform/model-storage.ts
CREATE TABLE IF NOT EXISTS installed_local_models (catalog_id TEXT PRIMARY KEY NOT NULL, blob_id TEXT NOT NULL UNIQUE REFERENCES managed_blobs(id) ON DELETE CASCADE, name TEXT NOT NULL, size_bytes INTEGER NOT NULL CHECK (size_bytes >= 4), sha256 TEXT NOT NULL, installed_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS local_model_download_stages (blob_id TEXT PRIMARY KEY NOT NULL, catalog_id TEXT NOT NULL, created_at TEXT NOT NULL);

-- packages/arena/engine/src/sqlite-store.ts
CREATE INDEX IF NOT EXISTS arena_runs_state_updated ON arena_runs(state, updated_at);
CREATE INDEX IF NOT EXISTS arena_contestants_run_position ON arena_contestants(arena_run_id, position);

-- packages/chat/history/src/index.ts
CREATE TABLE IF NOT EXISTS chat_history_allocations (allocation_key TEXT PRIMARY KEY NOT NULL, conversation_id TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS chat_history_metadata (conversation_id TEXT PRIMARY KEY NOT NULL, model_id TEXT, last_used_at TEXT, FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS response_variants (id TEXT PRIMARY KEY NOT NULL, message_id TEXT NOT NULL, generation INTEGER NOT NULL CHECK (generation >= 0), content_json TEXT NOT NULL CHECK (json_valid(content_json)), model_id TEXT NOT NULL, created_at TEXT NOT NULL, selected INTEGER NOT NULL DEFAULT 0 CHECK (selected IN (0,1)), UNIQUE (message_id, generation));
CREATE UNIQUE INDEX IF NOT EXISTS response_variant_selected ON response_variants(message_id) WHERE selected = 1;
CREATE TABLE IF NOT EXISTS server_continuations (message_id TEXT PRIMARY KEY NOT NULL, provider_id TEXT NOT NULL, model_id TEXT NOT NULL, handle TEXT NOT NULL, context_fingerprint TEXT NOT NULL, stale INTEGER NOT NULL DEFAULT 0 CHECK (stale IN (0,1)), updated_at TEXT NOT NULL);

-- packages/chat/integration/src/features.ts
CREATE TABLE IF NOT EXISTS chat_attachments (id TEXT PRIMARY KEY NOT NULL, blob_ref TEXT NOT NULL REFERENCES managed_blobs(id) ON DELETE CASCADE, descriptor_json TEXT NOT NULL CHECK(json_valid(descriptor_json)));
CREATE TABLE IF NOT EXISTS chat_attachment_owners (owner_id TEXT NOT NULL, attachment_id TEXT NOT NULL REFERENCES chat_attachments(id) ON DELETE CASCADE, PRIMARY KEY(owner_id,attachment_id));
CREATE INDEX IF NOT EXISTS chat_attachment_blob ON chat_attachments(blob_ref);

-- packages/conversations/library/src/index.ts
CREATE TABLE IF NOT EXISTS conversation_folders (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL CHECK(length(trim(name)) > 0), color TEXT NOT NULL DEFAULT '#6750A4', cover_blob_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT);
CREATE TABLE IF NOT EXISTS conversation_folder_memberships (conversation_id TEXT PRIMARY KEY NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, folder_id TEXT REFERENCES conversation_folders(id) ON DELETE SET NULL);
CREATE INDEX IF NOT EXISTS conversation_folder_memberships_folder ON conversation_folder_memberships(folder_id);

-- packages/groups/config/src/index.ts
CREATE INDEX IF NOT EXISTS group_rounds_room_idx ON group_rounds(group_room_id, created_at);
CREATE INDEX IF NOT EXISTS group_runs_round_idx ON group_runs(group_round_id, seat_index);

-- packages/media/engine/src/index.ts
CREATE TABLE IF NOT EXISTS media_review_drafts (id TEXT PRIMARY KEY NOT NULL, idempotency_key TEXT NOT NULL UNIQUE, snapshot_json TEXT NOT NULL CHECK (json_valid(snapshot_json)), created_at TEXT NOT NULL);

-- packages/media/integration/src/index.ts
CREATE TABLE IF NOT EXISTS media_settings (id TEXT PRIMARY KEY NOT NULL, value_json TEXT NOT NULL CHECK (json_valid(value_json)));
CREATE TABLE IF NOT EXISTS media_server_config (id TEXT PRIMARY KEY NOT NULL, value_json TEXT NOT NULL CHECK (json_valid(value_json)));

-- packages/media/queue/src/index.ts
CREATE TABLE IF NOT EXISTS media_server_jobs (job_id TEXT PRIMARY KEY NOT NULL, server_job_id TEXT NOT NULL, backend TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));

-- packages/memory/extraction/src/schema.ts
CREATE INDEX IF NOT EXISTS memory_items_content_key ON memory_items(namespace,json_extract(metadata_json,'$.contentKey'));
CREATE INDEX IF NOT EXISTS memory_revision_log_entity ON memory_revision_log(memory_id,sequence);

-- packages/memory/scope/src/index.ts
CREATE TABLE IF NOT EXISTS persona_memory_policy (persona_id TEXT PRIMARY KEY NOT NULL, extract INTEGER CHECK (extract IN (0,1)), inject INTEGER CHECK (inject IN (0,1)), share INTEGER NOT NULL DEFAULT 0 CHECK (share IN (0,1)), updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS memory_persona_associations (memory_id TEXT NOT NULL, persona_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (memory_id, persona_id));
CREATE INDEX IF NOT EXISTS memory_persona_associations_persona ON memory_persona_associations(persona_id, memory_id);

-- packages/personas/library/src/schema.ts
CREATE INDEX IF NOT EXISTS persona_run_snapshots_conversation ON persona_run_snapshots(conversation_id);

-- packages/storage/blobs/src/index.ts
CREATE TABLE IF NOT EXISTS blob_import_intents (id TEXT PRIMARY KEY NOT NULL, intent_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS managed_blobs (id TEXT PRIMARY KEY NOT NULL, sha256 TEXT NOT NULL, mime_type TEXT NOT NULL, byte_length INTEGER NOT NULL CHECK (byte_length >= 0), managed_path TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS blob_references (blob_id TEXT NOT NULL REFERENCES managed_blobs(id) ON DELETE CASCADE, owner_type TEXT NOT NULL, owner_id TEXT NOT NULL, PRIMARY KEY (blob_id, owner_type, owner_id));
CREATE INDEX IF NOT EXISTS blob_references_owner ON blob_references(owner_type, owner_id);
CREATE TABLE IF NOT EXISTS blob_leases (token TEXT PRIMARY KEY NOT NULL, blob_id TEXT NOT NULL REFERENCES managed_blobs(id) ON DELETE CASCADE, purpose TEXT NOT NULL, expires_at TEXT);
CREATE INDEX IF NOT EXISTS blob_leases_blob ON blob_leases(blob_id);

-- packages/tools/engine/src/sqlite.ts
CREATE INDEX IF NOT EXISTS tool_engine_invocations_run ON tool_engine_invocations(run_id);

-- modules/downloads/ios/src/index.ts
CREATE TABLE IF NOT EXISTS ios_model_downloads (id TEXT PRIMARY KEY NOT NULL, record_json TEXT NOT NULL, task_id TEXT, state TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ios_model_downloads_state ON ios_model_downloads(state, updated_at);
CREATE INDEX IF NOT EXISTS ios_model_downloads_task ON ios_model_downloads(task_id);

-- modules/generation-lifecycle/ios/src/index.ts
CREATE TABLE IF NOT EXISTS generation_lifecycle (run_id TEXT PRIMARY KEY NOT NULL, conversation_id TEXT NOT NULL, execution TEXT NOT NULL CHECK (execution IN ('local','remote')), remote_job_id TEXT, state TEXT NOT NULL CHECK (state IN ('running','remote_pending','interrupted','completed','canceled','failed')), last_sequence INTEGER NOT NULL DEFAULT -1 CHECK (last_sequence >= -1), partial_text TEXT NOT NULL DEFAULT '', partial_reasoning TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL, last_notified_characters INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS generation_lifecycle_conversation_updated ON generation_lifecycle(conversation_id, updated_at);
