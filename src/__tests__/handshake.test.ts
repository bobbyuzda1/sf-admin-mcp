import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import express from "express";
import { randomUUID } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { buildServer } from "../mcp/server.js";
import { signTestJwt, verifyAdminJwt } from "../auth/jwt.js";

beforeAll(() => {
  process.env.SF_ADMIN_JWT_SECRET = "test-secret-test-secret-test-secret-pad";
});

function buildTestApp() {
  const app = express();
  app.use(express.json());
  app.post("/mcp", async (req, res) => {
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
  return app;
}

describe("MCP handshake", () => {
  it("401s without bearer", async () => {
    const resp = await request(buildTestApp())
      .post("/mcp")
      .send({ jsonrpc: "2.0", id: 1, method: "initialize" });
    expect(resp.status).toBe(401);
  });

  it("accepts initialize with a valid JWT", async () => {
    const jwt = await signTestJwt({
      sub: "00000000-0000-0000-0000-000000000001",
      sf: {
        accessToken: "x",
        instanceUrl: "https://example.my.salesforce.com",
        apiVersion: "v62.0"
      }
    });
    const resp = await request(buildTestApp())
      .post("/mcp")
      .set("Authorization", `Bearer ${jwt}`)
      .set("Accept", "application/json, text/event-stream")
      .send({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "test", version: "0.0.0" }
        }
      });
    expect(resp.status).toBe(200);
    const text = resp.text ?? JSON.stringify(resp.body);
    expect(text).toContain("serverInfo");
  });
});
