import { EntityIdSchema } from "@locallab/contracts/identity";
import { AttachmentError } from "@locallab/chat/attachments";
import type { PersonaAvatarPort } from "./index";

export class PersonaAvatarError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PersonaAvatarError";
  }
}

/** Narrow adapter for the app's existing native image intake and managed attachments. */
export function createManagedPersonaAvatarPort(options: {
  pickImage(
    ownerId: string,
    signal?: AbortSignal,
  ): Promise<
    | {
        id: string;
        mimeType: string;
        byteLength: number;
      }
    | undefined
  >;
  preview(id: string): Promise<{ uri: string; mimeType: string }>;
  release(id: string, ownerId: string): Promise<void>;
  /** The storage owner can validate private preview URLs issued by its own registry. */
  isManagedPreviewUri?: (uri: string) => boolean;
  maximumBytes?: number;
  /** Owner-key guard for pick/preview/release; defaults to UUID persona owners. */
  validateOwnerId?: (ownerId: string) => void;
}): PersonaAvatarPort {
  const managedUri = options.isManagedPreviewUri ?? isManagedAvatarUri;
  const validateOwnerId = options.validateOwnerId ?? EntityIdSchema.parse;
  const maximumBytes = options.maximumBytes ?? 8 * 1024 * 1024;
  if (!Number.isSafeInteger(maximumBytes) || maximumBytes <= 0)
    throw new PersonaAvatarError(
      "Avatar size limit must be a positive byte count.",
    );
  return {
    async pick(ownerId, signal) {
      validateOwnerId(ownerId);
      signal?.throwIfAborted();
      let attachment: Awaited<ReturnType<typeof options.pickImage>>;
      try {
        attachment = await options.pickImage(ownerId, signal);
      } catch (cause) {
        if (
          cause instanceof AttachmentError &&
          cause.code === "unsupported-type"
        )
          throw new PersonaAvatarError(
            "Choose a JPEG, PNG, WebP, HEIC, or HEIF image for this avatar.",
          );
        throw cause;
      }
      if (!attachment) return undefined;
      try {
        signal?.throwIfAborted();
        EntityIdSchema.parse(attachment.id);
        if (
          !Number.isSafeInteger(attachment.byteLength) ||
          attachment.byteLength < 1 ||
          attachment.byteLength > maximumBytes
        )
          throw new PersonaAvatarError(
            `Choose an avatar image smaller than ${Math.ceil(maximumBytes / (1024 * 1024))} MB.`,
          );
        if (!isAvatarMime(attachment.mimeType))
          throw new PersonaAvatarError(
            "Choose a JPEG, PNG, WebP, HEIC, or HEIF image for this avatar.",
          );
        const preview = await options.preview(attachment.id);
        signal?.throwIfAborted();
        if (!isAvatarMime(preview.mimeType) || !managedUri(preview.uri))
          throw new PersonaAvatarError(
            "This avatar image is not available in managed local storage.",
          );
        return { attachmentId: attachment.id, uri: preview.uri };
      } catch (cause) {
        await options.release(attachment.id, ownerId).catch(() => undefined);
        throw cause;
      }
    },
    async resolve(id) {
      EntityIdSchema.parse(id);
      const preview = await options.preview(id);
      if (!isAvatarMime(preview.mimeType) || !managedUri(preview.uri))
        return undefined;
      return preview.uri;
    },
    release: (id, ownerId) => options.release(id, ownerId),
  };
}

function isAvatarMime(mime: string): boolean {
  return /^(image\/(?:jpeg|png|webp|heic|heif))$/i.test(mime);
}
export interface FaceCrop {
  centerX: number;
  centerY: number;
  /** Radius as a fraction of the shorter photo side. */
  radius: number;
}

export interface ChatBubbleFace {
  uri: string;
  crop: FaceCrop;
}

function clampUnit(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Pinch scales the circle. Drag moves it. The circle stays on the photo. */
export function moveFaceCrop(
  crop: FaceCrop,
  delta: { scale?: number; dx?: number; dy?: number } = {},
): FaceCrop {
  const radius = clampUnit(
    (Number.isFinite(crop.radius) ? crop.radius : 0.25) * (delta.scale ?? 1),
    0.08,
    0.5,
  );
  return {
    radius,
    centerX: clampUnit(
      (Number.isFinite(crop.centerX) ? crop.centerX : 0.5) + (delta.dx ?? 0),
      radius,
      1 - radius,
    ),
    centerY: clampUnit(
      (Number.isFinite(crop.centerY) ? crop.centerY : 0.5) + (delta.dy ?? 0),
      radius,
      1 - radius,
    ),
  };
}

/** Done writes this circle. A later Done replaces it. */
export function writeChatBubbleFace(
  uri: string,
  crop: FaceCrop,
): ChatBubbleFace {
  return { uri, crop: moveFaceCrop(crop) };
}

/** The thread header reads the circle that Done stored. */
export function readHeaderFace(
  stored: ChatBubbleFace | null | undefined,
): ChatBubbleFace | null {
  if (!stored?.uri) return null;
  return writeChatBubbleFace(stored.uri, stored.crop);
}

/** Lay the photo out so the stored circle fills a square header bubble. */
export function headerFaceFrame(
  crop: FaceCrop,
  size: number,
): { width: number; height: number; marginLeft: number; marginTop: number } {
  const diameter = Math.max(crop.radius * 2, 1e-6);
  const edge = size / diameter;
  return {
    width: edge,
    height: edge,
    marginLeft: size / 2 - crop.centerX * edge,
    marginTop: size / 2 - crop.centerY * edge,
  };
}

function isManagedAvatarUri(uri: string): boolean {
  // Managed previews are private on-device files, with no remote image fetches.
  if (!/^file:\/\/\//i.test(uri) || /[\u0000-\u001f]/.test(uri)) return false;
  try {
    const url = new URL(uri);
    return !url.hostname && !url.search && !url.hash;
  } catch {
    return false;
  }
}
