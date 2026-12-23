import { describe, expect, it } from "vitest";
import { tokenizeCode, type CodeToken } from "./highlight";

/** The colored pieces only, as [kind, text]. */
const colored = (code: string, language?: string) =>
  tokenizeCode(code, language)
    .filter((token) => token.kind !== undefined)
    .map((token) => [token.kind, token.value]);

const joined = (tokens: CodeToken[]) =>
  tokens.map((token) => token.value).join("");

describe("code block highlighting", () => {
  it("colors keywords, strings, numbers and comments", () => {
    expect(colored('const answer = 42; // the "answer"')).toEqual([
      ["keyword", "const"],
      ["number", "42"],
      ["comment", '// the "answer"'],
    ]);
    expect(colored("let a = 'x', b = \"y\", c = `z`, d = 1.5")).toEqual([
      ["keyword", "let"],
      ["string", "'x'"],
      ["string", '"y"'],
      ["string", "`z`"],
      ["number", "1.5"],
    ]);
  });

  it("colors a capitalized name as a type and a name before a colon as a property", () => {
    expect(colored("user: User = load(id)")).toEqual([
      ["property", "user"],
      ["type", "User"],
    ]);
    expect(colored("{ first_name : 1 }")).toEqual([
      ["property", "first_name"],
      ["number", "1"],
    ]);
    // Not before a colon, not capitalized: plain.
    expect(colored("load(id)")).toEqual([]);
  });

  it("keeps a keyword a keyword even before a colon", () => {
    expect(colored("type: string")).toEqual([["keyword", "type"]]);
    expect(colored("interface Shape { as: number }")).toEqual([
      ["keyword", "interface"],
      ["type", "Shape"],
      ["keyword", "as"],
    ]);
  });

  it("keeps escaped quotes inside a string", () => {
    expect(colored('say("a \\" b")')).toEqual([["string", '"a \\" b"']]);
  });

  it("does not color keywords, numbers or names inside strings and comments", () => {
    expect(colored('"const 1 Type" // return 2 Other')).toEqual([
      ["string", '"const 1 Type"'],
      ["comment", "// return 2 Other"],
    ]);
  });

  it("with no language, treats both // and # as comments", () => {
    expect(colored("x = 1 # note\ny = 2 // note")).toEqual([
      ["number", "1"],
      ["comment", "# note"],
      ["number", "2"],
      ["comment", "// note"],
    ]);
  });

  it("does not treat # as a comment in languages that use //", () => {
    expect(colored("#include <stdio.h>\nint x = 1; // one", "c")).toEqual([
      ["number", "1"],
      ["comment", "// one"],
    ]);
    expect(colored("a { color: #fff; }", "css")).toEqual([
      ["property", "color"],
    ]);
    expect(colored("this.#count = 3", "ts")).toEqual([["number", "3"]]);
  });

  it("does not treat // as a comment in languages that use #", () => {
    expect(colored("half = total // 2  # floor", "python")).toEqual([
      ["number", "2"],
      ["comment", "# floor"],
    ]);
    expect(colored("# setup\nexport PATH", "Bash")).toEqual([
      ["comment", "# setup"],
      ["keyword", "export"],
      ["type", "PATH"],
    ]);
  });

  it("does not start a comment at the // of a URL", () => {
    expect(colored('fetch("https://example.com/a") // go')).toEqual([
      ["string", '"https://example.com/a"'],
      ["comment", "// go"],
    ]);
    expect(colored("url: https://example.com/a 8080", "yaml")).toEqual([
      ["property", "url"],
      ["number", "8080"],
    ]);
    // The scheme is not a property; a host before its port still is.
    expect(colored("curl http://localhost:8080/v1")).toEqual([
      ["property", "localhost"],
      ["number", "8080"],
    ]);
  });

  it("always joins back to exactly the input", () => {
    for (const [code, language] of [
      ["", undefined],
      ["plain words only", undefined],
      ["const a = 1;\n// done\n", "ts"],
      ["#include <x>\n#define A 1 // one\n", "c"],
      ["url: https://example.com # home\n", "yaml"],
      ["a // b # c // d", "python"],
      ['weird "unterminated string\nnext: 2', undefined],
    ] as const)
      expect(joined(tokenizeCode(code, language))).toBe(code);
  });

  it("merges neighbouring plain text into one piece", () => {
    expect(tokenizeCode("a { color: #fff; }", "css")).toEqual([
      { value: "a { " },
      { value: "color", kind: "property" },
      { value: ": #fff; }" },
    ]);
  });
});
