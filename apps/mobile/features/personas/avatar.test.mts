import { describe, expect, it } from "vitest";
import {
  PersonaAvatarError,
  createManagedPersonaAvatarPort,
  moveFaceCrop,
  readHeaderFace,
  writeChatBubbleFace,
} from "./avatar";
const id = (n: number) =>
  `0195c000-0000-7000-8000-${n.toString().padStart(12, "0")}`;

describe("managed Persona avatar port (native picker fixture)", () => {
  it("accepts a managed image and releases rejected remote previews", async () => {
    const released: string[] = [];
    let uri = "file:///fixture-private/blobs/avatar.png";
    const port = createManagedPersonaAvatarPort({
      pickImage: async () => ({
        id: id(1),
        mimeType: "image/png",
        byteLength: 128,
      }),
      preview: async () => ({ uri, mimeType: "image/png" }),
      release: async (attachmentId, ownerId) => {
        released.push(`${attachmentId}:${ownerId}`);
      },
    });
    expect(await port.pick(id(2))).toEqual({ attachmentId: id(1), uri });
    // resolve() hands back the managed preview while the photo is live.
    expect(await port.resolve(id(1))).toBe(uri);
    uri = "https://example.invalid/avatar.png";
    await expect(port.pick(id(2))).rejects.toThrow("managed local storage");
    expect(released).toEqual([`${id(1)}:${id(2)}`]);
    expect(await port.resolve(id(1))).toBeUndefined();
    uri = "file://untrusted-host/share/avatar.png";
    await expect(port.pick(id(2))).rejects.toThrow("managed local storage");
    // resolve() applies the same managed-storage guard: an untrusted-host
    // file:// preview NEVER resolves, even though the fake always returns one.
    expect(await port.resolve(id(1))).toBeUndefined();
  });
  it("rejects oversized or non-image bytes and treats cancellation as no change", async () => {
    const released: string[] = [];
    let image:
      | { id: string; mimeType: string; byteLength: number }
      | undefined = {
      id: id(1),
      mimeType: "image/jpeg",
      byteLength: 9 * 1024 * 1024,
    };
    const port = createManagedPersonaAvatarPort({
      pickImage: async () => image,
      preview: async () => ({
        uri: "file:///fixture-private/avatar",
        mimeType: "image/jpeg",
      }),
      release: async (attachmentId) => {
        released.push(attachmentId);
      },
    });
    await expect(port.pick(id(2))).rejects.toThrow("smaller than 8 MB");
    image = { id: id(1), mimeType: "text/html", byteLength: 10 };
    await expect(port.pick(id(2))).rejects.toThrow("image for this avatar");
    image = undefined;
    expect(await port.pick(id(2))).toBeUndefined();
    expect(released).toEqual([id(1), id(1)]);
  });
  it("rejects namespaced chat owners by default and admits them when the composition validates", async () => {
    const picked: string[] = [];
    const fixture = {
      pickImage: async (ownerId: string) => {
        picked.push(ownerId);
        return { id: id(1), mimeType: "image/png" as const, byteLength: 8 };
      },
      preview: async () => ({
        uri: "file:///fixture-private/a.png",
        mimeType: "image/png" as const,
      }),
      release: async () => undefined,
    };
    // Persona chats keep the UUID-only guard: a scoped chat key must not slip
    // through the persona port untouched.
    const personaPort = createManagedPersonaAvatarPort(fixture);
    await expect(personaPort.pick(`chat-avatar:${id(2)}`)).rejects.toThrow();
    expect(picked).toEqual([]);
    const chatPort = createManagedPersonaAvatarPort({
      ...fixture,
      validateOwnerId: (ownerId: string) => {
        if (ownerId === `chat-avatar:${id(2)}`) return;
        throw new PersonaAvatarError("This chat cannot store an avatar photo.");
      },
    });
    expect(await chatPort.pick(`chat-avatar:${id(2)}`)).toEqual({
      attachmentId: id(1),
      uri: "file:///fixture-private/a.png",
    });
    expect(picked).toEqual([`chat-avatar:${id(2)}`]);
    await expect(chatPort.pick("someone-else")).rejects.toThrow(
      "This chat cannot store an avatar photo.",
    );
    expect(picked).toEqual([`chat-avatar:${id(2)}`]);
  });
});

describe("face crop for the chat bubble", () => {
  it("stores the circle and the thread header reads that circle back", () => {
    const uri = "file:///fixture-private/scene.png";
    const framed = moveFaceCrop(
      { centerX: 0.5, centerY: 0.5, radius: 0.2 },
      { scale: 1.2, dx: 0.1, dy: -0.05 },
    );
    const stored = writeChatBubbleFace(uri, framed);
    expect(readHeaderFace(stored)).toEqual(stored);
    const redone = writeChatBubbleFace(
      uri,
      moveFaceCrop(stored.crop, { dx: -0.08, scale: 0.9 }),
    );
    expect(readHeaderFace(redone)?.crop).toEqual(redone.crop);
    expect(readHeaderFace(redone)?.crop).not.toEqual(stored.crop);
    expect(readHeaderFace(redone)?.uri).toBe(uri);
  });

  it("keeps the circle on the photo when a drag would leave the frame", () => {
    const parked = moveFaceCrop(
      { centerX: 0.5, centerY: 0.5, radius: 0.2 },
      { dx: 5, dy: -5, scale: 10 },
    );
    expect(parked.radius).toBe(0.5);
    expect(parked.centerX).toBe(0.5);
    expect(parked.centerY).toBe(0.5);
  });
});
