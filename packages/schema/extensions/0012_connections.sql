-- Immutable migration: one table for everything that can answer a chat.
--
-- Until now a server saved in Settings lived in provider_connections_local
-- and its chat registration, under the same id, in chat_provider_connections
-- as JSON; application code copied one into the other. On-device models and
-- the built-in connection had a registration only. This migration creates
-- one row per id and copies both halves into it. The old tables are left
-- exactly as they are and are no longer read; a later migration drops them.
--
-- A value that is not what the application always wrote (a flag that is not
-- true, a header list that is not a list) is read as off or empty, so that
-- one odd row cannot stop the database from opening.
--
-- Secrets are not touched: both tables hold only references into the
-- operating system's secret store, and the references are copied as they are.

CREATE TABLE connections (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  -- The half shown under Settings > Servers. saved = 0 for an on-device
  -- model or a connection the app made for itself.
  saved INTEGER NOT NULL DEFAULT 0 CHECK (saved IN (0, 1)),
  kind TEXT,
  host TEXT,
  position INTEGER,
  credential_ref TEXT,
  header_refs_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(header_refs_json)),
  custom_headers_enabled INTEGER NOT NULL DEFAULT 0 CHECK (custom_headers_enabled IN (0, 1)),
  -- The half a chat uses. chat_kind is NULL when no chat adapter is linked.
  chat_kind TEXT,
  endpoint TEXT,
  model_id TEXT,
  cleartext_authorized INTEGER NOT NULL DEFAULT 0 CHECK (cleartext_authorized IN (0, 1)),
  cross_provider_routing INTEGER NOT NULL DEFAULT 0 CHECK (cross_provider_routing IN (0, 1)),
  favorite INTEGER NOT NULL DEFAULT 0 CHECK (favorite IN (0, 1)),
  -- 1 once the chat half has been offered for a saved server, so that a
  -- chat half the user removed is not added again (was
  -- connection_catalog_imports_local).
  chat_offered INTEGER NOT NULL DEFAULT 0 CHECK (chat_offered IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (saved = 0 OR (kind IS NOT NULL AND host IS NOT NULL AND position IS NOT NULL)),
  CHECK (chat_kind IS NULL OR model_id IS NOT NULL)
);

CREATE INDEX connections_saved_position ON connections(saved, position, created_at, id);

-- 1. Servers saved in Settings.
INSERT INTO connections (id, name, saved, kind, host, position, credential_ref, header_refs_json, custom_headers_enabled, chat_offered, created_at, updated_at)
SELECT s.id, s.name, 1, s.kind, s.host, s.position, s.credential_ref,
  CASE WHEN json_valid(s.header_refs_json) AND json_type(s.header_refs_json) = 'array' THEN s.header_refs_json ELSE '[]' END,
  CASE WHEN s.custom_headers_enabled = 1 THEN 1 ELSE 0 END,
  CASE WHEN EXISTS (SELECT 1 FROM connection_catalog_imports_local i WHERE i.connection_id = s.id)
         OR EXISTS (SELECT 1 FROM chat_provider_connections r WHERE r.id = s.id) THEN 1 ELSE 0 END,
  s.created_at, s.updated_at
FROM provider_connections_local s;

-- 2. The chat half of those servers. The registration's own credential
-- reference and endpoint are kept where it has them, because they are what
-- the chat has been using.
UPDATE connections SET
  chat_kind = (SELECT json_extract(r.registration_json, '$.kind') FROM chat_provider_connections r WHERE r.id = connections.id),
  endpoint = (SELECT json_extract(r.registration_json, '$.endpoint') FROM chat_provider_connections r WHERE r.id = connections.id),
  model_id = (SELECT json_extract(r.registration_json, '$.modelId') FROM chat_provider_connections r WHERE r.id = connections.id),
  credential_ref = COALESCE((SELECT json_extract(r.registration_json, '$.credentialRef') FROM chat_provider_connections r WHERE r.id = connections.id), credential_ref),
  cleartext_authorized = CASE WHEN (SELECT json_extract(r.registration_json, '$.cleartextAuthorized') FROM chat_provider_connections r WHERE r.id = connections.id) = 1 THEN 1 ELSE 0 END,
  cross_provider_routing = CASE WHEN (SELECT json_extract(r.registration_json, '$.allowCrossProviderRouting') FROM chat_provider_connections r WHERE r.id = connections.id) = 1 THEN 1 ELSE 0 END,
  favorite = CASE WHEN (SELECT json_extract(r.registration_json, '$.favorite') FROM chat_provider_connections r WHERE r.id = connections.id) = 1 THEN 1 ELSE 0 END,
  updated_at = (SELECT r.updated_at FROM chat_provider_connections r WHERE r.id = connections.id)
WHERE id IN (
  SELECT r.id FROM chat_provider_connections r
  WHERE json_extract(r.registration_json, '$.kind') IS NOT NULL
    AND json_extract(r.registration_json, '$.modelId') IS NOT NULL
);

-- 3. Registrations with no saved server: on-device models and the
-- connections the app makes for itself.
INSERT INTO connections (id, name, saved, credential_ref, header_refs_json, custom_headers_enabled, chat_kind, endpoint, model_id, cleartext_authorized, cross_provider_routing, favorite, chat_offered, created_at, updated_at)
SELECT r.id,
  COALESCE(json_extract(r.registration_json, '$.label'), r.id),
  0,
  json_extract(r.registration_json, '$.credentialRef'),
  CASE WHEN json_type(r.registration_json, '$.headerRefs') = 'array' THEN json_extract(r.registration_json, '$.headerRefs') ELSE '[]' END,
  CASE WHEN json_type(r.registration_json, '$.headerRefs') = 'array' AND json_array_length(r.registration_json, '$.headerRefs') > 0 THEN 1 ELSE 0 END,
  json_extract(r.registration_json, '$.kind'),
  json_extract(r.registration_json, '$.endpoint'),
  json_extract(r.registration_json, '$.modelId'),
  CASE WHEN json_extract(r.registration_json, '$.cleartextAuthorized') = 1 THEN 1 ELSE 0 END,
  CASE WHEN json_extract(r.registration_json, '$.allowCrossProviderRouting') = 1 THEN 1 ELSE 0 END,
  CASE WHEN json_extract(r.registration_json, '$.favorite') = 1 THEN 1 ELSE 0 END,
  1, r.updated_at, r.updated_at
FROM chat_provider_connections r
WHERE r.id NOT IN (SELECT id FROM provider_connections_local)
  AND json_extract(r.registration_json, '$.kind') IS NOT NULL
  AND json_extract(r.registration_json, '$.modelId') IS NOT NULL;

-- 4. Which connection each chat uses.
CREATE TABLE connection_selections (
  conversation_id TEXT PRIMARY KEY NOT NULL,
  connection_id TEXT NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (connection_id) REFERENCES connections(id) ON DELETE RESTRICT
);

INSERT INTO connection_selections (conversation_id, connection_id)
SELECT s.conversation_id, s.connection_id
FROM chat_provider_selections s
WHERE s.conversation_id IN (SELECT id FROM conversations)
  AND s.connection_id IN (SELECT id FROM connections);
