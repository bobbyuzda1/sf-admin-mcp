# sf-admin-mcp

Streamable HTTP MCP server providing Salesforce admin tools (Tooling, Metadata, Apex REST) plus GitHub lifecycle tools. Called by the SF-AI chat BFF with a short-lived JWT carrying the user's Salesforce access token and GitHub token.

## Local development

```bash
cp .env.example .env   # generate a random value for SF_ADMIN_JWT_SECRET
npm install
npm run dev
```

Health check: `curl http://localhost:8080/healthz`
MCP endpoint: `POST http://localhost:8080/mcp` (requires JWT)

## Toolsets

Phase 0 ships with no tools — handshake-only for DNS/deploy smoke test. Phase 2 populates the tool inventory.
