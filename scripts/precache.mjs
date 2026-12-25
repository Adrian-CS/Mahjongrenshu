// After `next build`: list every built asset in out/sw.js so the installed app
// works offline from the first visit (not only the pages already opened), and
// derive the cache version from them so each deploy replaces the old cache.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const OUT = "out";
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else files.push("/" + relative(OUT, path).split(sep).join("/"));
  }
};
walk(join(OUT, "_next", "static"));
files.sort();

const swPath = join(OUT, "sw.js");
let sw = readFileSync(swPath, "utf8");
const marker = "const PRECACHE = [";
if (!sw.includes(marker)) throw new Error("sw.js: PRECACHE list not found");
// The shell is served from the cache until the next worker: any change to it must change the version.
const hash = createHash("sha256").update(files.join("\n")).update(readFileSync(join(OUT, "index.html"))).digest("hex").slice(0, 10);
sw = sw.replace(/const VERSION = "[^"]*";/, `const VERSION = "${hash}";`);
// The photo model is cached apart, on first use, and its file names carry no hash: version it by content.
const modelHash = createHash("sha256")
  .update(readFileSync(join(OUT, "models", "tile-model.bin")))
  .update(readFileSync(join(OUT, "models", "tile-model.json")))
  .digest("hex")
  .slice(0, 10);
if (!/const MODEL_VERSION = "[^"]*";/.test(sw)) throw new Error("sw.js: MODEL_VERSION not found");
sw = sw.replace(/const MODEL_VERSION = "[^"]*";/, `const MODEL_VERSION = "${modelHash}";`);
sw = sw.replace(marker, `${marker}\n${files.map((f) => `  ${JSON.stringify(f)},`).join("\n")}`);
writeFileSync(swPath, sw);
console.log(`sw.js: ${files.length} built assets precached (cache ${hash})`);
