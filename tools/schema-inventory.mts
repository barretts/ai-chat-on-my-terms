// Finds every table and index the app creates outside the migration runner
// (packages/schema), and writes docs/schema-inventory.md.
//
//   tsx tools/schema-inventory.mts           rewrite the document
//   tsx tools/schema-inventory.mts --check   exit 1 when the document is stale
//
// plans/architecture-refactor.md, steps 0.3 and 0.5.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ROOTS = ["apps/mobile", "packages", "modules"];
const SKIP_DIRS = new Set([
  "node_modules",
  "test",
  "tests",
  "fixtures",
  "dist",
  ".expo",
]);
const SKIP_PREFIXES = [
  "packages/schema/",
  "apps/mobile/ios/",
  "apps/mobile/android/",
];
const READERS = [
  "apps/mobile/features/backup",
  "apps/mobile/composition/chat/archives",
  "packages/backup",
  "packages/archives",
  "packages/sync",
];

export interface LocalStatement {
  kind: "table" | "index" | "virtual table";
  name: string;
  file: string;
  line: number;
  /** Whitespace-normalised SQL, without a trailing semicolon. */
  sql: string;
  ifNotExists: boolean;
  /** The SQL text contains a `${…}` that no constant in the file resolves. */
  dynamic: boolean;
}

/** One line, single spaces, none just inside parentheses. */
export function normaliseSql(sql: string): string {
  return sql
    .replace(/\s+/g, " ")
    .replace(/\( /g, "(")
    .replace(/ \)/g, ")")
    .trim();
}

function sourceFiles(directory: string, found: string[] = []): string[] {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const repoPath = relative(repoRoot, path).replaceAll("\\", "/");
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      if (SKIP_PREFIXES.some((prefix) => `${repoPath}/`.startsWith(prefix)))
        continue;
      sourceFiles(path, found);
    } else if (
      /\.(ts|tsx|mts)$/.test(entry.name) &&
      !/\.(test|spec|generated)\./.test(entry.name) &&
      !entry.name.endsWith(".d.ts")
    )
      found.push(repoPath);
  }
  return found;
}

const START = /CREATE\s+(?:UNIQUE\s+)?(?:VIRTUAL\s+)?(?:TABLE|INDEX)\b/gi;

/** The statement starting at `from`: to a top-level `;` or the end of its string literal. */
function statementAt(text: string, from: number): string {
  let depth = 0;
  let inSqlString = false;
  for (let index = from; index < text.length; index += 1) {
    const char = text[index];
    if (inSqlString) {
      if (char === "'") inSqlString = false;
      continue;
    }
    if (char === "'") inSqlString = true;
    else if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === "$" && text[index + 1] === "{") {
      index = text.indexOf("}", index);
    } else if (
      depth <= 0 &&
      (char === ";" || char === "`" || char === '"' || depth < 0)
    )
      return text.slice(from, index);
  }
  return text.slice(from);
}

function resolveConstants(sql: string, fileText: string) {
  let dynamic = false;
  const resolved = sql.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, name) => {
    const constant = new RegExp(
      `const ${name}(?::[^=]+)? = ["'\`]([A-Za-z0-9_]+)["'\`]`,
    ).exec(fileText);
    if (constant) return constant[1]!;
    dynamic = true;
    return `\${${name}}`;
  });
  if (/\$\{/.test(resolved)) dynamic = true;
  return { sql: resolved, dynamic };
}

export function collectLocalStatements(): LocalStatement[] {
  const statements: LocalStatement[] = [];
  for (const root of ROOTS)
    for (const file of sourceFiles(join(repoRoot, root)).sort()) {
      const text = readFileSync(join(repoRoot, file), "utf8");
      for (const match of text.matchAll(START)) {
        const raw = statementAt(text, match.index);
        const { sql, dynamic } = resolveConstants(raw, text);
        const normalised = normaliseSql(sql);
        const head =
          /^CREATE\s+(UNIQUE\s+)?(VIRTUAL\s+)?(TABLE|INDEX)\s+(IF NOT EXISTS\s+)?([A-Za-z0-9_${}]+)/i.exec(
            normalised,
          );
        if (!head) continue;
        statements.push({
          kind: head[2]
            ? "virtual table"
            : head[3]!.toUpperCase() === "TABLE"
              ? "table"
              : "index",
          name: head[5]!,
          file,
          line: text.slice(0, match.index).split("\n").length,
          sql: normalised,
          ifNotExists: Boolean(head[4]),
          dynamic,
        });
      }
    }
  return statements;
}

function readersOf(table: string): string[] {
  const word = new RegExp(`\\b${table}\\b`);
  const found: string[] = [];
  for (const root of READERS)
    for (const file of sourceFiles(join(repoRoot, root)))
      if (word.test(readFileSync(join(repoRoot, file), "utf8")))
        found.push(file);
  return found.sort();
}

function migrationTables(): Set<string> {
  const names = new Set<string>();
  for (const directory of [
    "packages/schema/core",
    "packages/schema/extensions",
  ])
    for (const entry of readdirSync(join(repoRoot, directory)))
      if (entry.endsWith(".sql"))
        for (const match of readFileSync(
          join(repoRoot, directory, entry),
          "utf8",
        ).matchAll(/CREATE\s+TABLE\s+(?:IF NOT EXISTS\s+)?([A-Za-z0-9_]+)/gi))
          names.add(match[1]!);
  return names;
}

export async function renderInventory(
  statements = collectLocalStatements(),
): Promise<string> {
  const migrated = migrationTables();
  const tables = statements.filter((statement) => statement.kind !== "index");
  const indexes = statements.filter((statement) => statement.kind === "index");
  const byName = new Map<string, LocalStatement[]>();
  for (const statement of tables)
    byName.set(statement.name, [
      ...(byName.get(statement.name) ?? []),
      statement,
    ]);
  const names = [...byName.keys()].sort();
  const conflicts = names.filter(
    (name) => new Set(byName.get(name)!.map((entry) => entry.sql)).size > 1,
  );
  const duplicated = names.filter((name) => migrated.has(name));
  const lines = [
    "# Schema inventory",
    "",
    "Generated by `tools/schema-inventory.mts`; do not edit by hand. Regenerate with `tsx tools/schema-inventory.mts` (a test in `apps/mobile/platform` fails when this file is stale).",
    "",
    "Every table and index that application code creates itself, outside the migration runner in `packages/schema`. The Rust companion is not included.",
    "",
    `- ${tables.length} table statements in ${new Set(tables.map((entry) => entry.file)).size} files, naming ${names.length} tables.`,
    `- ${indexes.length} index statements.`,
    `- ${duplicated.length} of those tables are also created by the migration chain.`,
    `- ${conflicts.length} tables are defined more than once with different SQL.`,
    `- ${statements.filter((entry) => !entry.ifNotExists).length} statements are not \`IF NOT EXISTS\` (in-place rebuilds that need a hand-written migration).`,
    `- ${statements.filter((entry) => entry.dynamic).length} statements build their SQL at run time and could not be read.`,
    "",
    "## Tables",
    "",
    "| Table | Created in | Also in migrations | Named in backup, archive or sync code |",
    "| --- | --- | --- | --- |",
  ];
  for (const name of names) {
    const entries = byName.get(name)!;
    const where = entries
      .map((entry) => `\`${entry.file}:${entry.line}\``)
      .join("<br>");
    const readers = readersOf(name);
    lines.push(
      `| \`${name}\`${conflicts.includes(name) ? " **(definitions differ)**" : ""} | ${where} | ${migrated.has(name) ? "yes" : "no"} | ${readers.length ? readers.map((file) => `\`${file}\``).join("<br>") : "no"} |`,
    );
  }
  lines.push("", "## Indexes", "", "| Index | Created in |", "| --- | --- |");
  for (const entry of [...indexes].sort((a, b) => a.name.localeCompare(b.name)))
    lines.push(`| \`${entry.name}\` | \`${entry.file}:${entry.line}\` |`);
  const odd = statements.filter((entry) => !entry.ifNotExists || entry.dynamic);
  if (odd.length) {
    lines.push("", "## Needs a hand-written migration", "");
    for (const entry of odd)
      lines.push(
        `- \`${entry.name}\` at \`${entry.file}:${entry.line}\`: ${entry.dynamic ? "SQL built at run time" : "created without `IF NOT EXISTS`"}.`,
      );
  }
  if (conflicts.length) {
    lines.push("", "## Definitions that differ", "");
    for (const name of conflicts) {
      lines.push(`### \`${name}\``, "");
      for (const entry of byName.get(name)!)
        lines.push(
          `\`${entry.file}:${entry.line}\``,
          "",
          "```sql",
          entry.sql,
          "```",
          "",
        );
    }
  }
  const { format } = await import("prettier");
  return format(`${lines.join("\n").trimEnd()}\n`, { parser: "markdown" });
}

export const inventoryPath = join(repoRoot, "docs/schema-inventory.md");

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const rendered = await renderInventory();
  if (process.argv.includes("--check")) {
    if (readFileSync(inventoryPath, "utf8") !== rendered) {
      console.error(
        "docs/schema-inventory.md is stale; run tsx tools/schema-inventory.mts",
      );
      process.exit(1);
    }
  } else {
    writeFileSync(inventoryPath, rendered);
    console.log(`Wrote ${relative(repoRoot, inventoryPath)}`);
  }
}
