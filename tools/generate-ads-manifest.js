const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const categories = {
  beforeLogin: "Before-login-adds",
  afterLogin: "After-login-adds",
};

function discoverImages(folder) {
  const directory = path.join(root, folder);
  fs.mkdirSync(directory, { recursive: true });

  return fs
    .readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:jpe?g|png)$/i.test(entry.name))
    .map((entry) => `${folder}/${entry.name}`)
    .sort((left, right) => left.localeCompare(right, "en", { sensitivity: "base" }));
}

const manifest = {
  version: 1,
  beforeLoginDisplayDurationMs: 4000,
  displayDurationMs: 3000,
  beforeLogin: discoverImages(categories.beforeLogin),
  afterLogin: discoverImages(categories.afterLogin),
};

fs.writeFileSync(
  path.join(root, "ads-manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
  "utf8"
);
