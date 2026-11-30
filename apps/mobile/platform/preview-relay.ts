export function hasLocalPreviewOrigin(
  location: Pick<Location, "origin" | "hostname">,
): boolean {
  return (
    /^https?:\/\//.test(location.origin) &&
    ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
  );
}
