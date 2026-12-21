#!/usr/bin/env node
// Sketch: receive marked-up iPad screenshots and store them for agents.
import { createServer } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const root = process.env.SKETCH_HOME || join(homedir(), ".sketch");
const inbox = join(root, "inbox");
const tokenFile = join(root, "token");
const uploadPort = 7842;
const maxBytes = 25 * 1024 * 1024;

mkdirSync(inbox, { recursive: true });
for (const name of readdirSync(root)) if (name.endsWith(".part")) rmSync(join(root, name));
if (!existsSync(tokenFile)) writeFileSync(tokenFile, randomBytes(24).toString("hex"), { mode: 0o600 });
const token = Buffer.from(`Bearer ${readFileSync(tokenFile, "utf8").trim()}`);

const extensions = { "image/png": "png", "image/jpeg": "jpg", "image/heic": "heic" };
const sniff = (body) => body[0] === 0x89 && body[1] === 0x50 ? "image/png"
  : body[0] === 0xff && body[1] === 0xd8 ? "image/jpeg"
  : body.subarray(4, 12).toString("latin1").includes("ftyp") ? "image/heic" : "";
const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\..+/, "");
const log = (line) => appendFileSync(join(root, "log.txt"), `${new Date().toISOString()} ${line}\n`);

createServer((req, res) => {
  const auth = Buffer.from(req.headers.authorization || "");
  if (req.method !== "PUT" || req.url !== "/upload") return res.writeHead(404).end();
  if (auth.length !== token.length || !timingSafeEqual(auth, token)) {
    log(`rejected ${req.method} ${req.url}: bad token`);
    return res.writeHead(401).end();
  }
  if (Number(req.headers["content-length"]) > maxBytes) return res.writeHead(413).end();
  const chunks = [];
  let size = 0;
  req.on("data", (chunk) => {
    size += chunk.length;
    if (size > maxBytes) { res.writeHead(413).end(); req.destroy(); return; }
    chunks.push(chunk);
  });
  req.on("end", () => {
    const body = Buffer.concat(chunks);
    const type = sniff(body);
    if (!type) return res.writeHead(415).end("expected a PNG, JPEG or HEIC image\n");
    const name = `${stamp()}-${randomBytes(3).toString("hex")}.${extensions[type]}`;
    const partial = join(root, `${name}.part`);
    writeFileSync(partial, body);
    renameSync(partial, join(inbox, name));
    log(`stored ${name} ${type} ${body.length}B`);
    res.writeHead(201, { "content-type": "text/plain" }).end(`${name}\n`);
  });
}).listen(uploadPort, "127.0.0.1", () => console.log(`sketch: uploads on 127.0.0.1:${uploadPort} -> ${inbox}`));

// ---- MCP (Streamable HTTP, JSON responses) on 127.0.0.1:7843/mcp ----

const mcpPort = 7843;
const seen = join(root, "seen");
const types = { png: "image/png", jpg: "image/jpeg", heic: "image/heic" };
const idPattern = /^\d{8}T\d{6}-[0-9a-f]{6}$/;
const day = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" });
const clock = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

// File names start with the UTC upload time: 20261221T005933-4764cb.jpg
const uploadedAt = (name) => new Date(name.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d).*/, "$1-$2-$3T$4:$5:$6Z"));
const sketch = (dir, name) => ({ id: name.replace(/\.\w+$/, ""), name, path: join(dir, name), at: uploadedAt(name) });
const listDir = (dir) => existsSync(dir) ? readdirSync(dir).filter((n) => idPattern.test(n.replace(/\.\w+$/, ""))) : [];
const all = () => [
  ...listDir(inbox).map((n) => sketch(inbox, n)),
  ...(existsSync(seen) ? readdirSync(seen) : []).flatMap((d) => listDir(join(seen, d)).map((n) => sketch(join(seen, d), n))),
].sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));

function deliver(sketches, intro) {
  const content = [{ type: "text", text: `${intro} ${sketches.length} sketch${sketches.length === 1 ? "" : "es"}, oldest first.` }];
  for (const s of sketches) {
    content.push({ type: "text", text: `${s.id} | ${clock.format(s.at)} | ${s.path}` });
    content.push({ type: "image", data: readFileSync(s.path).toString("base64"), mimeType: types[s.name.split(".").pop()] });
  }
  return { content };
}

function fetchNew() {
  const claimed = [];
  for (const name of listDir(inbox).sort()) {
    const dir = join(seen, day.format(uploadedAt(name)));
    mkdirSync(dir, { recursive: true });
    try { renameSync(join(inbox, name), join(dir, name)); } catch (error) { if (error.code === "ENOENT") continue; throw error; }
    claimed.push(sketch(dir, name));
  }
  if (claimed.length) return deliver(claimed, "Claimed");
  const last = all().at(-1);
  return { content: [{ type: "text", text: `No new sketches. Last upload: ${last ? clock.format(last.at) : "never"}.` }] };
}

function find(args) {
  const keys = Object.keys(args).sort().join(",");
  const isDay = (v) => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(new Date(`${v}T00:00:00Z`));
  let pick;
  if (keys === "last") {
    if (!Number.isInteger(args.last) || args.last < 1) throw new Error("last must be a positive whole number.");
    pick = (list) => list.slice(-args.last);
  } else if (keys === "date") {
    if (!isDay(args.date)) throw new Error("date must be a real day in YYYY-MM-DD form.");
    pick = (list) => list.filter((s) => day.format(s.at) === args.date);
  } else if (keys === "from,to") {
    if (!isDay(args.from) || !isDay(args.to)) throw new Error("from and to must be real days in YYYY-MM-DD form.");
    if (args.from > args.to) throw new Error("from must not be after to.");
    pick = (list) => list.filter((s) => day.format(s.at) >= args.from && day.format(s.at) <= args.to);
  } else if (keys === "ids") {
    if (!Array.isArray(args.ids) || !args.ids.length || !args.ids.every((id) => idPattern.test(id))) throw new Error("ids must be a non-empty list of sketch ids.");
    pick = (list) => list.filter((s) => args.ids.includes(s.id));
  } else {
    throw new Error("Pass exactly one of: last, date, from with to, or ids.");
  }
  const found = pick(all());
  const missing = keys === "ids" ? args.ids.filter((id) => !found.some((s) => s.id === id)) : [];
  const result = deliver(found, "Found");
  if (missing.length) result.content.push({ type: "text", text: `Not found: ${missing.join(", ")}` });
  return result;
}

const instructions = "iPad sketches from the user: screenshots they marked up with drawings and dictated text notes. Call fetch_new only when the user asks, for example \"check my sketches\", \"look at what I drew\" or \"I sent you a screenshot\". Fetching claims the sketches, so never fetch on your own initiative. To see sketches another agent already fetched, call find.";
const day$ = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" };
const tools = [
  {
    name: "fetch_new",
    description: "Get all unread sketches, oldest first. Each comes as a line with its id, local time and file path, followed by the full-resolution image. Each sketch goes only to the first agent that fetches it, so act on every one you get. If none are waiting, the result says so and gives the time of the last upload.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: "find",
    description: "Get earlier sketches again, including ones another agent fetched. Changes nothing. Pass exactly one of last, date, from with to, or ids. Dates are local days in YYYY-MM-DD form.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        last: { type: "integer", minimum: 1, description: "The number of most recent sketches to return." },
        date: { ...day$, description: "One local day, YYYY-MM-DD." },
        from: { ...day$, description: "First local day, inclusive, YYYY-MM-DD. Use with to." },
        to: { ...day$, description: "Last local day, inclusive, YYYY-MM-DD. Use with from." },
        ids: { type: "array", items: { type: "string" }, minItems: 1, description: "Sketch ids from an earlier result." },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

function handle(message) {
  const { id, method, params = {} } = message;
  const reply = (result) => ({ jsonrpc: "2.0", id, result });
  if (id === undefined) return null; // notifications need no reply
  if (method === "initialize") {
    return reply({
      protocolVersion: params.protocolVersion || "2025-06-18",
      capabilities: { tools: {} },
      serverInfo: { name: "sketch", version: "1.0.0" },
      instructions,
    });
  }
  if (method === "ping") return reply({});
  if (method === "tools/list") return reply({ tools });
  if (method === "tools/call") {
    try {
      if (params.name === "fetch_new") return reply(fetchNew());
      if (params.name === "find") return reply(find(params.arguments || {}));
      return { jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown tool: ${params.name}` } };
    } catch (error) {
      return reply({ content: [{ type: "text", text: error.message }], isError: true });
    }
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}` } };
}

const localOrigin = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin && !localOrigin.test(origin)) return res.writeHead(403).end();
  if (req.url !== "/mcp") return res.writeHead(404).end();
  if (req.method !== "POST") return res.writeHead(405, { allow: "POST" }).end();
  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch {
      return res.writeHead(400, { "content-type": "application/json" })
        .end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }));
    }
    const replies = (Array.isArray(body) ? body : [body]).map(handle).filter(Boolean);
    if (!replies.length) return res.writeHead(202).end();
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(Array.isArray(body) ? replies : replies[0]));
  });
}).listen(mcpPort, "127.0.0.1", () => console.log(`sketch: MCP on http://127.0.0.1:${mcpPort}/mcp`));
