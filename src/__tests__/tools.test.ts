import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { signTestJwt } from "../auth/jwt.js";
import { splitRepoSlug } from "../gh/client.js";
import { buildMcpApp } from "../index.js";

beforeAll(() => {
  process.env.SF_ADMIN_JWT_SECRET = "tools-test-secret-tools-test-secret-pad";
});

describe("gh.client helpers", () => {
  it("splitRepoSlug splits owner/repo", () => {
    const { owner, repo } = splitRepoSlug("acme/metadata");
    expect(owner).toBe("acme");
    expect(repo).toBe("metadata");
  });
  it("splitRepoSlug rejects bad input", () => {
    expect(() => splitRepoSlug("no-slash")).toThrow();
  });
});

async function initAndListTools(jwt: string) {
  const app = buildMcpApp();
  const init = await request(app)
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
  const sessionId =
    (init.headers["mcp-session-id"] as string | undefined) ??
    (init.headers["Mcp-Session-Id"] as string | undefined);
  const list = await request(app)
    .post("/mcp")
    .set("Authorization", `Bearer ${jwt}`)
    .set("Accept", "application/json, text/event-stream")
    .set("Mcp-Session-Id", String(sessionId ?? ""))
    .send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  return list.text ? list.text : JSON.stringify(list.body);
}

describe("tool registration by JWT content", () => {
  it("SF-only JWT exposes sf.* tools, no gh.* tools", async () => {
    const jwt = await signTestJwt({
      sub: "00000000-0000-0000-0000-000000000001",
      sf: {
        accessToken: "x",
        instanceUrl: "https://example.my.salesforce.com",
        apiVersion: "v62.0"
      }
    });
    const body = await initAndListTools(jwt);
    expect(body).toContain("sf.runSOQL");
    expect(body).toContain("sf.getOrgLimits");
    expect(body).toContain("sf.describeSObject");
    expect(body).toContain("sf.retrieveMetadata");
    expect(body).not.toContain("gh.createOrFindRepo");
  });

  it("SF + GH JWT exposes both namespaces", async () => {
    const jwt = await signTestJwt({
      sub: "00000000-0000-0000-0000-000000000001",
      sf: {
        accessToken: "x",
        instanceUrl: "https://example.my.salesforce.com",
        apiVersion: "v62.0"
      },
      gh: { token: "gh_x", defaultRepo: "a/b", defaultBranch: "main" }
    });
    const body = await initAndListTools(jwt);
    expect(body).toContain("sf.runSOQL");
    expect(body).toContain("gh.createOrFindRepo");
    expect(body).toContain("gh.createBranch");
    expect(body).toContain("gh.commitFiles");
    expect(body).toContain("gh.openPullRequest");
  });
});
