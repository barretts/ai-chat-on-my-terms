/** Device file actions for the data route. Tests do not import this module. */

const PARTIAL =
  /^locallab\/blobs\/\.model-partial-([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})$/i;

export async function pickChatImport(): Promise<
  { name: string; bytes: Uint8Array } | undefined
> {
  const [picker, fs] = await Promise.all([
    import("expo-document-picker"),
    import("expo-file-system"),
  ]);
  const result = await picker.getDocumentAsync({
    type: [
      "text/markdown",
      "text/plain",
      "application/json",
      "application/zip",
      "application/octet-stream",
      "*/*",
    ],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return undefined;
  const asset = result.assets[0];
  if (!asset) return undefined;
  const file = new fs.File(asset.uri);
  return { name: asset.name || "import", bytes: await file.bytes() };
}

export async function shareZip(name: string, bytes: Uint8Array): Promise<void> {
  const [sharing, fs] = await Promise.all([
    import("expo-sharing"),
    import("expo-file-system"),
  ]);
  if (!(await sharing.isAvailableAsync()))
    throw new Error("File sharing is unavailable on this device");
  if (!/^[A-Za-z0-9_.-]{1,255}$/.test(name))
    throw new Error("Export filename is invalid");
  const directory = new fs.Directory(fs.Paths.cache, "locallab-chat-exports");
  directory.create({ intermediates: true, idempotent: true });
  const file = new fs.File(directory, name);
  file.create({ overwrite: true });
  file.write(bytes);
  try {
    await sharing.shareAsync(file.uri, {
      mimeType: "application/zip",
      dialogTitle: "Export all chats",
      UTI: "public.zip-archive",
    });
  } finally {
    if (file.exists) file.delete();
  }
}

/** Deletes a partial model download. Installed model paths are refused. */
export async function removeTemporaryPath(path: string): Promise<void> {
  const match = PARTIAL.exec(path);
  if (!match?.[1])
    throw new Error("Refusing to remove a path that is not temporary.");
  const fs = await import("expo-file-system");
  const directory = new fs.Directory(fs.Paths.document, "locallab", "blobs");
  directory.create({ intermediates: true, idempotent: true });
  const file = new fs.File(directory, `.model-partial-${match[1]}`);
  if (file.exists) file.delete();
}
