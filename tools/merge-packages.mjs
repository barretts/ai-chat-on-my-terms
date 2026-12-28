#!/usr/bin/env node
// Folds several workspace packages into one package with a subpath export
// per old package (plans/architecture-refactor.md, phase 4).
//
//   node tools/merge-packages.mjs tools/merges/<name>.json
//
// The spec names the new package, its directory, and for each old package
// the folder it moves to. This script moves the folders with git, writes
// the new package.json and tsconfig.json, rewrites every import of an old
// package name, and replaces the old names in other packages' dependency
// lists. Root scripts and the CI workflow are edited by hand afterwards;
// then run `pnpm install`.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const spec = JSON.parse(readFileSync(resolve(process.argv[2]), "utf8"));
const git = (...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" });
const read = (path) => readFileSync(join(root, path), "utf8");
const write = (path, text) => writeFileSync(join(root, path), text);

const members = Object.entries(spec.members).map(([name, to]) => ({
  name,
  from: dirname(
    git("grep", "-l", `"name": "${name}"`, "--", "*package.json")
      .split("\n")
      .find((file) => file && !file.startsWith("archived/")),
  ),
  sub: to,
}));

// 1. Collect what the members depend on, then move them.
const dependencies = {};
const devDependencies = {};
const memberNames = new Set(members.map((member) => member.name));
for (const member of members) {
  const manifest = JSON.parse(read(join(member.from, "package.json")));
  // "." and any further subpaths the old package exported, with their files.
  member.exports = Object.entries(
    manifest.exports ?? { ".": manifest.main ?? "./src/index.ts" },
  ).map(([key, target]) => ({
    key,
    target: typeof target === "string" ? target : target.default,
  }));
  for (const [name, version] of Object.entries(manifest.dependencies ?? {}))
    if (!memberNames.has(name) && name !== spec.name)
      dependencies[name] = version;
  for (const [name, version] of Object.entries(manifest.devDependencies ?? {}))
    if (!memberNames.has(name) && name !== spec.name)
      devDependencies[name] = version;
}
for (const name of Object.keys(dependencies)) delete devDependencies[name];
for (const member of members) {
  git("rm", "-q", join(member.from, "package.json"));
  if (existsSync(join(root, member.from, "tsconfig.json")))
    git("rm", "-q", join(member.from, "tsconfig.json"));
  rmSync(join(root, member.from, "node_modules"), {
    recursive: true,
    force: true,
  });
  const target = join(spec.dir, member.sub);
  if (member.from !== target) {
    mkdirSync(join(root, dirname(target)), { recursive: true });
    git("mv", member.from, target);
  }
}
// Folders that only held members are now empty.
for (const member of members) {
  let folder = dirname(member.from);
  while (folder.startsWith(spec.dir) && folder !== spec.dir) {
    const full = join(root, folder);
    if (existsSync(full) && readdirSync(full).length === 0)
      rmSync(full, { recursive: true });
    folder = dirname(folder);
  }
}

// A member that moved to a different depth still names files outside itself
// by relative path (a fixture, another package's source, the schema SQL).
// Those paths are recomputed from where the file now is.
const moved = members
  .map((member) => ({ from: member.from, to: join(spec.dir, member.sub) }))
  .filter((move) => move.from !== move.to);
const relocated = (path) => {
  for (const move of moved)
    if (path === move.from || path.startsWith(`${move.from}/`))
      return move.to + path.slice(move.from.length);
  return path;
};
let repathed = 0;
for (const move of moved) {
  const files = git("ls-files", "--", move.to)
    .split("\n")
    .filter((file) => /\.(ts|tsx|mts|cjs|mjs)$/.test(file));
  for (const file of files) {
    const oldFile = move.from + file.slice(move.to.length);
    const before = read(file);
    const after = before.replace(
      /(["'`])(\.\.\/[^"'`\n$]*)\1/g,
      (whole, quote, literal) => {
        const target = join(dirname(oldFile), literal);
        if (target === move.from || target.startsWith(`${move.from}/`))
          return whole;
        let next = relative(dirname(file), relocated(target)).replaceAll(
          "\\",
          "/",
        );
        if (!next.startsWith(".")) next = `./${next}`;
        if (literal.endsWith("/") && !next.endsWith("/")) next += "/";
        return `${quote}${next}${quote}`;
      },
    );
    if (after !== before) {
      write(file, after);
      repathed += 1;
    }
  }
}

// Files elsewhere that name a moved member's files by relative path.
if (moved.length) {
  const outside = git(
    "ls-files",
    "--",
    "*.ts",
    "*.tsx",
    "*.mts",
    "*.cjs",
    "*.mjs",
  )
    .split("\n")
    .filter(
      (file) =>
        file &&
        !file.startsWith("archived/") &&
        !moved.some((move) => file.startsWith(`${move.to}/`)),
    );
  for (const file of outside) {
    const before = read(file);
    const after = before.replace(
      /(["'`])(\.\.?\/[^"'`\n$]*)\1/g,
      (whole, quote, literal) => {
        const target = join(dirname(file), literal);
        if (relocated(target) === target) return whole;
        let next = relative(dirname(file), relocated(target)).replaceAll(
          "\\",
          "/",
        );
        if (!next.startsWith(".")) next = `./${next}`;
        return `${quote}${next}${quote}`;
      },
    );
    if (after !== before) {
      write(file, after);
      repathed += 1;
    }
  }
}

// 2. The new package.
const sorted = (record) =>
  Object.fromEntries(
    Object.entries(record).sort(([a], [b]) => a.localeCompare(b)),
  );
const memberExports = Object.fromEntries(
  members.flatMap((member) =>
    member.exports.map(({ key, target }) => [
      `./${member.sub}${key.slice(1)}`,
      `./${member.sub}/${target.replace(/^\.\//, "")}`,
    ]),
  ),
);
if (spec.append) {
  // The package already exists (an earlier merge, or a package that keeps
  // its own name): add the new members to it and leave the rest alone.
  const manifest = JSON.parse(read(join(spec.dir, "package.json")));
  manifest.exports = sorted({ ...manifest.exports, ...memberExports });
  for (const field of ["dependencies", "devDependencies"])
    for (const name of memberNames) delete manifest[field]?.[name];
  for (const [name, version] of Object.entries(dependencies))
    if (name !== spec.name && !manifest.devDependencies?.[name])
      (manifest.dependencies ??= {})[name] = version;
  for (const [name, version] of Object.entries(devDependencies))
    if (name !== spec.name && !manifest.dependencies?.[name])
      (manifest.devDependencies ??= {})[name] = version;
  if (manifest.dependencies)
    manifest.dependencies = sorted(manifest.dependencies);
  if (manifest.devDependencies)
    manifest.devDependencies = sorted(manifest.devDependencies);
  if (spec.scripts) manifest.scripts = { ...manifest.scripts, ...spec.scripts };
  write(
    join(spec.dir, "package.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
} else {
  write(
    join(spec.dir, "package.json"),
    `${JSON.stringify(
      {
        name: spec.name,
        version: "0.1.0",
        private: true,
        type: "module",
        exports: sorted(memberExports),
        scripts: spec.scripts,
        dependencies: sorted(dependencies),
        devDependencies: sorted(devDependencies),
      },
      null,
      2,
    )}\n`,
  );
  write(
    join(spec.dir, "tsconfig.json"),
    `${JSON.stringify(
      {
        extends: `${relative(join(root, spec.dir), root) || "."}/tsconfig.base.json`,
        ...(spec.compilerOptions
          ? { compilerOptions: spec.compilerOptions }
          : {}),
        include: spec.include ?? ["*/src/**/*.ts", "*/test/**/*.ts"],
      },
      null,
      2,
    )}\n`,
  );
}

// 3. Imports. Inside the new package a member is reached by relative path.
const sources = git(
  "ls-files",
  "--",
  "*.ts",
  "*.tsx",
  "*.mts",
  "*.cjs",
  "*.mjs",
)
  .split("\n")
  .filter(
    (file) =>
      file &&
      !file.startsWith("archived/") &&
      file !== "tools/merge-packages.mjs",
  );
let rewritten = 0;
for (const file of sources) {
  const before = read(file);
  let after = before;
  const inside = file.startsWith(`${spec.dir}/`);
  for (const member of members)
    for (const { key, target } of member.exports) {
      const old = `${member.name}${key.slice(1)}`;
      const next = inside
        ? (() => {
            const path = relative(
              dirname(join(root, file)),
              join(root, spec.dir, member.sub, target.replace(/\.tsx?$/, "")),
            ).replaceAll("\\", "/");
            return path.startsWith(".") ? path : `./${path}`;
          })()
        : `${spec.name}/${member.sub}${key.slice(1)}`;
      after = after
        .replaceAll(`"${old}"`, `"${next}"`)
        .replaceAll(`'${old}'`, `'${next}'`);
    }
  if (after !== before) {
    write(file, after);
    rewritten += 1;
  }
}

// 4. Other packages' dependency lists.
const manifests = git("ls-files", "--", "*package.json")
  .split("\n")
  .filter(
    (file) =>
      file &&
      !file.startsWith("archived/") &&
      file !== join(spec.dir, "package.json"),
  );
let relinked = 0;
for (const file of manifests) {
  const manifest = JSON.parse(read(file));
  let changed = false;
  for (const field of ["dependencies", "devDependencies"]) {
    const record = manifest[field];
    if (!record) continue;
    const had = Object.keys(record).filter((name) => memberNames.has(name));
    if (!had.length) continue;
    for (const name of had) delete record[name];
    const elsewhere =
      field === "devDependencies" && manifest.dependencies?.[spec.name];
    if (!elsewhere) record[spec.name] = "workspace:*";
    changed = true;
  }
  if (changed) {
    write(file, `${JSON.stringify(manifest, null, 2)}\n`);
    relinked += 1;
  }
}

console.log(
  `${spec.name}: ${members.length} packages folded into ${spec.dir}; ${rewritten} source files and ${relinked} manifests rewritten; ${repathed} files had outward relative paths recomputed.`,
);
