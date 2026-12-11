import { createServer } from "node:http"; import { readFile } from "node:fs/promises"; import { extname, join, normalize } from "node:path";
const REPO = new URL("../../../..", import.meta.url).pathname, HERE = process.cwd();
const types = { ".js":"text/javascript", ".css":"text/css", ".json":"application/json", ".html":"text/html" };
createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  let f = p.startsWith("/repo/") ? join(REPO, p.slice(6)) : p.startsWith("/cfg/") ? join(HERE, "configs", p.slice(5)) : join(HERE, p);
  try { const b = await readFile(f); res.writeHead(200, { "content-type": types[extname(f)] || "application/octet-stream" }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
}).listen(8765, "127.0.0.1", () => console.log("up"));
