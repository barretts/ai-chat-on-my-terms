/** What a piece of code is, for coloring. Text with no kind is plain. */
export type CodeTokenKind =
  | "comment"
  | "string"
  | "number"
  | "type"
  | "property"
  | "keyword";

export interface CodeToken {
  value: string;
  kind?: CodeTokenKind;
}

/** Languages whose line comments start with `#`; `//` is not a comment there. */
const HASH_COMMENT_LANGUAGES = new Set([
  "bash",
  "sh",
  "shell",
  "zsh",
  "fish",
  "python",
  "py",
  "ruby",
  "rb",
  "perl",
  "r",
  "yaml",
  "yml",
  "toml",
  "ini",
  "conf",
  "dockerfile",
  "makefile",
  "make",
  "powershell",
  "ps1",
  "elixir",
  "nim",
  "graphql",
]);

/** Languages whose line comments start with `//`; `#` is not a comment there. */
const SLASH_COMMENT_LANGUAGES = new Set([
  "js",
  "jsx",
  "javascript",
  "ts",
  "tsx",
  "typescript",
  "json",
  "jsonc",
  "json5",
  "c",
  "h",
  "cpp",
  "c++",
  "cc",
  "hpp",
  "objc",
  "objective-c",
  "cs",
  "csharp",
  "java",
  "kotlin",
  "kt",
  "swift",
  "go",
  "rust",
  "rs",
  "dart",
  "scala",
  "css",
  "scss",
  "less",
  "php",
]);

// One alternation, tried left to right at each position. Group 1 is a
// capitalized identifier (a type); group 2 is an identifier directly before
// a colon (a property), but not a URL scheme such as `https://`. Keywords
// come first, so `type:` stays a keyword.
const TOKEN =
  /\/\/[^\n]*|#[^\n]*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\b(?:const|let|var|function|return|if|else|for|while|class|import|from|export|async|await|def|print|true|false|null|None|type|interface|as|of)\b|\b\d+(?:\.\d+)?\b|(\b[A-Z]\w*\b)|(\b[a-z_]\w*(?=[ \t]*:)(?!:\/\/))/g;

/**
 * Splits code into colored and plain pieces. This is a lightweight
 * presentation aid, never a parser: it knows line comments, quoted strings,
 * a short keyword list, numbers, capitalized names and `name:` properties.
 * The pieces always join back to exactly the input.
 *
 * Without a recognized language both `//` and `#` start a comment. With
 * one, only that language's marker does, so `#include`, `#fff` and Python's
 * `//` are left alone. `//` right after a colon (a URL) is never a comment.
 */
export function tokenizeCode(value: string, language?: string): CodeToken[] {
  const name = language?.trim().toLowerCase() ?? "";
  const hashComments = !SLASH_COMMENT_LANGUAGES.has(name);
  const slashComments = !HASH_COMMENT_LANGUAGES.has(name);
  const tokens: CodeToken[] = [];
  const plain = (text: string) => {
    if (text === "") return;
    const last = tokens.at(-1);
    if (last && last.kind === undefined) last.value += text;
    else tokens.push({ value: text });
  };
  const pattern = new RegExp(TOKEN.source, "g");
  let offset = 0;
  for (
    let match = pattern.exec(value);
    match !== null;
    match = pattern.exec(value)
  ) {
    const at = match.index;
    const token = match[0];
    const slash = token.startsWith("//");
    const hash = token.startsWith("#");
    if (
      (slash && (!slashComments || value[at - 1] === ":")) ||
      (hash && !hashComments)
    ) {
      // Not a comment here: keep the marker as plain text and look at the
      // rest of the line again, since it may hold strings or numbers.
      const marker = slash ? 2 : 1;
      plain(value.slice(offset, at + marker));
      offset = at + marker;
      pattern.lastIndex = offset;
      continue;
    }
    plain(value.slice(offset, at));
    const kind: CodeTokenKind =
      slash || hash
        ? "comment"
        : /^["'`]/.test(token)
          ? "string"
          : /^\d/.test(token)
            ? "number"
            : match[1]
              ? "type"
              : match[2]
                ? "property"
                : "keyword";
    tokens.push({ value: token, kind });
    offset = at + token.length;
  }
  plain(value.slice(offset));
  return tokens;
}
