// Serves demo/ on http://localhost:8788, a different origin from the Delivery
// Worker (8787), so the demo exercises the same cross-origin path as a real site.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";

const root = resolve(import.meta.dirname, "../demo");
const port = Number(process.env.PORT ?? 8788);
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json" };

createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
    if (path.endsWith("/")) path += "index.html";
    else if (!extname(path)) path += "/index.html";
    const file = normalize(join(root, path));
    if (!file.startsWith(root + sep)) throw new Error("outside demo/");
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  }
}).listen(port, () => console.log(`Demo pages on http://localhost:${port}`));
