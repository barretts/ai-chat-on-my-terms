// Generate notices from the installed, locked mobile production dependency graph.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
const todo = [path.join(root, "apps/mobile")];
const seen = new Set();
const packages = [];
while (todo.length) {
  const directory = fs.realpathSync(todo.pop());
  if (seen.has(directory)) continue;
  seen.add(directory);
  const pkg = JSON.parse(
    fs.readFileSync(path.join(directory, "package.json"), "utf8"),
  );
  if (!pkg.name.startsWith("@locallab/")) {
    const notices = fs
      .readdirSync(directory)
      .filter(
        (name) =>
          /^(license|notice|copying)([._-]|$)/i.test(name) &&
          fs.statSync(path.join(directory, name)).isFile(),
      )
      .map(
        (name) =>
          `${name}\n${fs.readFileSync(path.join(directory, name), "utf8")}`,
      );
    const repository =
      typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url;
    packages.push({
      name: pkg.name,
      version: pkg.version,
      license: pkg.license || "See publisher terms",
      repository: repository || pkg.homepage || "",
      notices:
        notices.join("\n\n") ||
        `License: ${pkg.license || "See publisher terms"}. Publisher source: ${repository || pkg.homepage || `https://www.npmjs.com/package/${pkg.name}`}`,
    });
  }
  for (const name of Object.keys({
    ...pkg.dependencies,
    ...pkg.optionalDependencies,
  })) {
    let from = directory;
    while (true) {
      const candidate = path.join(from, "node_modules", name, "package.json");
      if (fs.existsSync(candidate)) {
        todo.push(path.dirname(candidate));
        break;
      }
      const parent = path.dirname(from);
      if (parent === from) break;
      from = parent;
    }
  }
}
const unique = [
  ...new Map(
    packages.map((item) => [`${item.name}@${item.version}`, item]),
  ).values(),
];
unique.sort(
  (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
);
fs.writeFileSync(
  path.join(root, "apps/mobile/assets/open-source-notices.json"),
  JSON.stringify(unique, null, 2) + "\n",
);
console.log(`Wrote ${unique.length} dependency notices`);
