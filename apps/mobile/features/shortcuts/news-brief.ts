/** Latest news brief produced by the /news shortcut. */

let brief = "";

export function readNewsBrief(): string {
  return brief;
}

export function writeNewsBrief(text: string): void {
  brief = text;
}
