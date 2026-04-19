import express from "express";
import pinoHttp from "pino-http";
import { randomUUID } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { buildServer } from "./mcp/server.js";
import { verifyAdminJwt, type AdminJwtClaims } from "./auth/jwt.js";

interface Session {
  transport: StreamableHTTPServerTransport;
  sub: string;
  expiresAt: number;
}

const sessions = new Map<string, Session>();
const SESSION_TTL_MS = 10 * 60 * 1000;

function pruneSessions() {
  const now = Date.now();
  for (const [sid, s] of sessions) {
    if (s.expiresAt < now) {
      s.transport.close?.();
      sessions.delete(sid);
    }
  }
}
setInterval(pruneSessions, 60_000).unref?.();

export function buildMcpApp() {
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
    const allowedOrigins = [
      "https://uzdavines.ai",
      "http://localhost:3000"
    ];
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

    let claims: AdminJwtClaims;
    try {
      claims = await verifyAdminJwt(token);
    } catch {
      res.status(401).json({ error: "invalid_jwt" });
      return;
    }

    const existingSessionId = req.headers["mcp-session-id"] as
      | string
      | undefined;
    let session = existingSessionId ? sessions.get(existingSessionId) : undefined;

    if (session && session.sub !== claims.sub) {
      res.status(403).json({ error: "session_owner_mismatch" });
      return;
    }

    if (!session) {
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (sid: string) => {
          sessions.set(sid, {
            transport,
            sub: claims.sub,
            expiresAt: Date.now() + SESSION_TTL_MS
          });
        }
      });
      const server = buildServer(claims);
      await server.connect(transport);
      session = { transport, sub: claims.sub, expiresAt: Date.now() + SESSION_TTL_MS };
    } else {
      session.expiresAt = Date.now() + SESSION_TTL_MS;
    }

    await session.transport.handleRequest(req, res, req.body);
  });

  app.delete("/mcp", async (req, res) => {
    const sid = req.headers["mcp-session-id"] as string | undefined;
    if (sid) {
      const s = sessions.get(sid);
      s?.transport.close?.();
      sessions.delete(sid);
    }
    res.status(204).end();
  });

  return app;
}

if (!process.env.VITEST) {
  const app = buildMcpApp();
  const PORT = Number(process.env.PORT ?? 8080);
  app.listen(PORT, () => {
    console.log(`sf-admin-mcp listening on :${PORT}`);
  });
}
