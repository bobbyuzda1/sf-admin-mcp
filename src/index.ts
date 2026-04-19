import express from "express";
import pinoHttp from "pino-http";
import { randomUUID } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { buildServer } from "./mcp/server.js";
import { verifyAdminJwt } from "./auth/jwt.js";

const app = express();
app.use(
  pinoHttp({
    redact: ["req.headers.authorization", "req.headers.cookie"]
  })
);
app.use(express.json({ limit: "4mb" }));

app.get("/healthz", (_req, res) => {
  res.json({ ok: true });
});

app.post("/mcp", async (req, res) => {
  const origin = req.headers.origin;
  const allowedOrigins = ["https://uzdavines.ai", "http://localhost:3000"];
  if (origin && !allowedOrigins.includes(origin)) {
    res.status(403).json({ error: "origin_not_allowed" });
    return;
  }

  const auth = req.headers.authorization ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token) {
    res.status(401).json({ error: "missing_bearer" });
    return;
  }

  try {
    await verifyAdminJwt(token);
  } catch {
    res.status(401).json({ error: "invalid_jwt" });
    return;
  }

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID()
  });
  const server = buildServer();
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

const PORT = Number(process.env.PORT ?? 8080);
app.listen(PORT, () => {
  console.log(`sf-admin-mcp listening on :${PORT}`);
});
