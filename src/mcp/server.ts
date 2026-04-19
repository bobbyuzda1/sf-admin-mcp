import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function buildServer() {
  const server = new McpServer({ name: "sf-admin", version: "0.1.0" });
  return server;
}
