import * as FileSystem from "expo-file-system/legacy";
import {
  importGguf,
  importMlxFolder,
  type ModelImportFileSystem,
  type ModelLifecycle,
} from "@locallab/models-imports";

export function modelIdFromFileName(name: string): string {
  const base = name
    .replace(/\.[^.]+$/, "")
    .replace(/[\\/\0\r\n]/g, "")
    .trim();
  const cleaned = base.replace(/^\.+$/, "").slice(0, 240);
  return cleaned || "imported-model";
}

async function copyIntoManagedStorage(
  sourceUri: string,
  relativeTarget: string,
): Promise<void> {
  const root = FileSystem.documentDirectory;
  if (!root) throw new Error("Model storage is unavailable on this device.");
  const dest = `${root}${relativeTarget}`;
  const slash = dest.lastIndexOf("/");
  if (slash > 0)
    await FileSystem.makeDirectoryAsync(dest.slice(0, slash), {
      intermediates: true,
    });
  await FileSystem.copyAsync({ from: sourceUri, to: dest });
}

async function readPrefix(
  sourceUri: string,
  length: number,
): Promise<Uint8Array> {
  const encoded = await FileSystem.readAsStringAsync(sourceUri, {
    encoding: FileSystem.EncodingType.Base64,
    position: 0,
    length,
  });
  const binary = globalThis.atob(encoded);
  const bytes = new Uint8Array(Math.min(binary.length, length));
  for (let index = 0; index < bytes.length; index += 1) {
    const code = binary.charCodeAt(index);
    bytes[index] = code;
  }
  return bytes;
}

export async function fileSizeBytes(
  uri: string,
  reported?: number,
): Promise<number> {
  if (typeof reported === "number" && reported > 0) return reported;
  const info = await FileSystem.getInfoAsync(uri);
  if (
    info.exists &&
    "size" in info &&
    typeof info.size === "number" &&
    info.size > 0
  )
    return info.size;
  throw new Error("The selected file has no size. Choose the file again.");
}

/** Copies a GGUF into app storage. The source URI is not deleted. */
export async function importGgufFile(
  sourceUri: string,
  fileName: string,
): Promise<ModelLifecycle> {
  const sourcePath = sourceUri.toLowerCase().endsWith(".gguf")
    ? sourceUri
    : fileName;
  const fs: ModelImportFileSystem = {
    readPrefix: () => readPrefix(sourceUri, 4),
    async listTree() {
      return [];
    },
    copyIntoManaged: (_source, relative) =>
      copyIntoManagedStorage(sourceUri, relative),
  };
  return importGguf(fs, sourcePath, modelIdFromFileName(fileName));
}

/** Copies an MLX folder's files into app storage. The picked files are not deleted. */
export async function importMlxFiles(
  files: readonly { uri: string; name: string; sizeBytes: number }[],
  modelId: string,
): Promise<ModelLifecycle> {
  const byName = new Map(files.map((file) => [file.name, file]));
  const fs: ModelImportFileSystem = {
    async readPrefix() {
      return new Uint8Array();
    },
    async listTree() {
      return files.map((file) => ({
        path: file.name,
        sizeBytes: file.sizeBytes,
        kind: "file" as const,
      }));
    },
    async copyIntoManaged(sourcePath, relativeTarget) {
      const name = sourcePath.split("/").pop() ?? "";
      const file = byName.get(name);
      if (!file) throw new Error("Missing MLX file.");
      await copyIntoManagedStorage(file.uri, relativeTarget);
    },
  };
  return importMlxFolder(fs, "mlx-import", modelId);
}
