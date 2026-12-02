import "dotenv/config";
import express from "express";
import helmet from "helmet";
import session from "express-session";
import MongoStore from "connect-mongo";
import bcrypt from "bcryptjs";
import { MongoClient, ObjectId } from "mongodb";
import rateLimit from "express-rate-limit";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;
const mongoUri = process.env.MONGODB_URI;
const sessionSecret = process.env.SESSION_SECRET;
const adminPin = process.env.ADMIN_PIN || "8500";

if (!mongoUri || !sessionSecret || sessionSecret.length < 32) {
  console.error("Set MONGODB_URI and a SESSION_SECRET of at least 32 characters in .env");
  process.exit(1);
}

const client = new MongoClient(mongoUri);
await client.connect();
const db = client.db();
const programs = db.collection("programs");
const pinHash = await bcrypt.hash(adminPin, 12);

app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false })); // Monaco is loaded from CDN in this starter.
app.use(express.json({ limit: "1mb" }));
app.use(session({
  name: "auracode.sid",
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({ client, dbName: db.databaseName, collectionName: "sessions" }),
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: "draft-7", legacyHeaders: false });
function requireAuth(req, res, next) {
  if (req.session?.authenticated) return next();
  return res.status(401).json({ error: "Please unlock AuraCode first." });
}

app.post("/api/login", loginLimiter, async (req, res) => {
  const pin = String(req.body?.pin ?? "");
  if (!/^\d{4}$/.test(pin) || !(await bcrypt.compare(pin, pinHash))) {
    return res.status(401).json({ error: "Incorrect PIN." });
  }
  req.session.authenticated = true;
  res.json({ ok: true });
});
app.get("/api/session", (req, res) => res.json({ authenticated: !!req.session?.authenticated }));
app.post("/api/logout", requireAuth, (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.get("/api/programs", requireAuth, async (req, res) => {
  const items = await programs.find({ owner: "owner" }).sort({ updatedAt: -1 }).toArray();
  res.json(items.map(p => ({ ...p, _id: p._id.toString() })));
});
app.post("/api/programs", requireAuth, async (req, res) => {
  const { title, language, category = "General", code = "", output = "" } = req.body || {};
  if (!String(title || "").trim() || !["java","python","c"].includes(language) || typeof code !== "string") {
    return res.status(400).json({ error: "A title, supported language and code are required." });
  }
  const now = new Date();
  const doc = { owner: "owner", title: String(title).trim().slice(0,100), language, category: String(category).slice(0,80), code: code.slice(0,100000), output: String(output).slice(0,20000), favorite: false, createdAt: now, updatedAt: now };
  const result = await programs.insertOne(doc);
  res.status(201).json({ ...doc, _id: result.insertedId.toString() });
});
app.put("/api/programs/:id", requireAuth, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid program ID." });
  const allowed = {};
  for (const k of ["title","language","category","code","output","favorite"]) if (req.body?.[k] !== undefined) allowed[k] = req.body[k];
  if (allowed.language && !["java","python","c"].includes(allowed.language)) return res.status(400).json({ error: "Unsupported language." });
  allowed.updatedAt = new Date();
  const result = await programs.findOneAndUpdate({ _id: new ObjectId(req.params.id), owner: "owner" }, { $set: allowed }, { returnDocument: "after" });
  if (!result) return res.status(404).json({ error: "Program not found." });
  res.json({ ...result, _id: result._id.toString() });
});
app.delete("/api/programs/:id", requireAuth, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid program ID." });
  const result = await programs.deleteOne({ _id: new ObjectId(req.params.id), owner: "owner" });
  res.json({ deleted: result.deletedCount === 1 });
});



// Wandbox compiler execution
app.post("/api/run", async (req, res) => {
  const { language, code, stdin = "" } = req.body || {};

  const languageName = {
    python: "Python",
    java: "Java",
    c: "C"
  }[language];

  if (!languageName || typeof code !== "string" ||
      code.length > 50000 || String(stdin).length > 10000) {
    return res.status(400).json({ error: "Invalid code or language." });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const listResponse = await fetch("https://wandbox.org/api/list.json", {
      signal: controller.signal
    });

    if (!listResponse.ok) {
      throw new Error("Could not get Wandbox compiler list.");
    }

    const compilers = await listResponse.json();

    const available = compilers
      .filter(c =>
        c.language?.toLowerCase() === languageName.toLowerCase() &&
        !/head|trunk|experimental/i.test(c.name + " " + c.version)
      )
      .sort((a, b) =>
        b.version.localeCompare(a.version, undefined, { numeric: true })
      );

    if (!available.length) {
      throw new Error("No compiler found for " + languageName);
    }

    const response = await fetch("https://wandbox.org/api/compile.json", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        compiler: available[0].name,
        code,
        stdin: String(stdin),
        options: ""
      }),
      signal: controller.signal
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error("Wandbox returned HTTP " + response.status);
    }

    res.json({
      output: data.program_output || "",
      stderr: data.program_error || "",
      compile_output: data.compiler_message || data.compiler_error || "",
      code: Number(data.status),
      signal: data.signal || null
    });

  } catch (error) {
    console.error("Wandbox error:", error);
    res.status(502).json({
      error: error.name === "AbortError"
        ? "Execution timed out."
        : error.message
    });
  } finally {
    clearTimeout(timeout);
  }
});




app.use(express.static(path.join(__dirname, "public")));
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`AuraCode running on http://localhost:${PORT}`));
