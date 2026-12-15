// Makes the static export in ./out work from any folder or sub-path (a Claude artifact,
// GitHub Pages, any file host):
//  - moves out/_next to out/next-static (some hosts refuse or hide names starting with "_")
//  - turns the absolute "/_next/..." asset URLs into relative "./next-static/..." ones
//  - drops files only used for client-side navigation between routes (this site has one page)
import { promises as fs } from "fs";
import path from "path";

const OUT = path.resolve("out");
const DIR = "next-static";

async function* walk(dir) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else yield p;
  }
}

await fs.rm(path.join(OUT, DIR), { recursive: true, force: true });
await fs.rename(path.join(OUT, "_next"), path.join(OUT, DIR));
for (const f of await fs.readdir(OUT)) {
  if (f.startsWith("_") || f.endsWith(".txt")) await fs.rm(path.join(OUT, f), { recursive: true, force: true });
}

let changed = 0;
for await (const file of walk(OUT)) {
  const ext = path.extname(file);
  if (![".html", ".js", ".css"].includes(ext)) continue;
  let s = await fs.readFile(file, "utf8");
  const before = s;
  if (ext === ".css") {
    // css lives in next-static/static/chunks; fonts in next-static/static/media
    s = s.replaceAll("url(/_next/static/", "url(../").replaceAll('url("/_next/static/', 'url("../');
  } else {
    s = s
      .replaceAll('"/_next/', `"./${DIR}/`)
      .replaceAll('\\"/_next/', `\\"./${DIR}/`)
      .replaceAll("'/_next/", `'./${DIR}/`)
      .replaceAll('href="/favicon.ico', 'href="./favicon.ico');
  }
  if (s !== before) {
    await fs.writeFile(file, s);
    changed++;
  }
}
console.log(`relative-export: moved _next to ${DIR}/ and rewrote ${changed} files in out/`);
