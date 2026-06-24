# PROJECT: sf-admin-mcp

## Status: BLOCKED (awaiting consolidation decision in sf-ai)
## Last Updated: 2026-06-24 — coworker session refresh

---

## ACTIVE TASK

**Task:** Confirm the sf-ai ↔ sf-admin-mcp relationship is live (sf-ai calls this via `SF_ADMIN_MCP_URL`) and verify current health WITHOUT building new features — the repo's future hinges on the consolidation decision still open in sf-ai/TASKS.md.
**Phase:** Holding pattern — paired-server verification only
**Acceptance criteria:**
- [ ] Read both this repo and sf-ai; reference the sf-ai consolidation decision before any feature work
- [ ] Confirm sf-ai depends on this server via `SF_ADMIN_MCP_URL` (currently `http://localhost:8080/mcp` in dev)
- [ ] `npm ci && npm run build && npm test` all pass locally (node_modules is currently MISSING — install first)
- [ ] Do NOT add features or merge/retire anything until the consolidation decision lands

---

## CONTEXT

JWT-gated Streamable HTTP MCP server. It exposes Salesforce admin tools (Tooling/Metadata/SOQL/limits) plus GitHub lifecycle tools (repo/branch/commit/PR), and is called by the **sf-ai** Next.js BFF with a short-lived HS256 JWT carrying the user's Salesforce access token and GitHub token. Listens on **:8080** (`/healthz`, `POST /mcp`).

**Why this is paused:** Bobby suspects sf-ai and sf-admin-mcp may overlap. A RESEARCH task in `sf-ai/TASKS.md` must decide: **retire** this repo, **merge** its code into sf-ai, or **keep both separate**. Until that resolves, do NOT build new features here and do NOT delete the repo. sf-ai references it via `SF_ADMIN_MCP_URL`, so it is currently a live dependency, not dead code.

**OFF LIMITS until decision:** new tools, refactors that change the public MCP surface, deleting/retiring the repo, or merging into sf-ai.

---

## COMPLETED

- [2026-04-25] Initial skeleton + MCP handshake (`2da262e`)
- [2026-04-25] Render deploy workflow — CI runs `npm ci → build → test → Render hook` on push to main (`b67e5f0`)
- [2026-04-25] Populated admin MCP server with SF + GitHub tools (`c78553d`):
  - SF: `sf.runSOQL`, `sf.getOrgLimits`, `sf.describeSObject`, `sf.retrieveMetadata`
  - GH: `gh.createOrFindRepo`, `gh.createBranch`, `gh.commitFiles`
- [2026-04-25] Added `gh.openPullRequest` tool (`8ab7fdc`) — closes the sf-ai TODO for PR creation
- [2026-06-09] Added per-project TASKS.md store (`b5d9e92`)
- Live behavior already in place: HS256 JWT gating (`verifyAdminJwt`), origin allowlist, per-`sub` session ownership + 10-min TTL, GH tools only register when JWT carries `gh` claim, `/healthz`

---

## IN PROGRESS

- Nothing in flight. Repo is clean on `main`, in sync with `origin/main`. Last code change 2026-04-25.

---

## NEXT (ordered by priority)

> All items below are GATED on the consolidation decision (see BLOCKERS). Item 1 is the only thing
> safe to do unconditionally; items 2–6 execute ONLY if the decision is "keep separate" or "merge".

1. **Verify, don't build.** `cd /Users/bobbymacbook/projects/sf-admin-mcp && npm ci && npm run build && npm test`. node_modules is currently missing, so `npm test`/`vitest` will fail until `npm ci` runs. Existing tests cover handshake, `/healthz`, and tool registration by JWT content (SF-only vs SF+GH).
2. **Confirm the live link from sf-ai.** Verify `SF_ADMIN_MCP_URL` + `SF_ADMIN_JWT_SECRET` in sf-ai's `.env.local` point at this server, and that the secret here matches sf-ai's exactly (JWT verification fails as `invalid_jwt` otherwise).
3. **(if kept) Smoke-test a real round-trip from sf-ai.** Run this server on :8080, run sf-ai, exercise an admin-mode tool call end-to-end (sf-ai e2e script 10 hits this server directly). Confirm `/healthz` and an `sf.*` + `gh.*` round-trip.
4. **(REFINE) Fix the stale README.** README still says "Phase 0 ships with no tools — handshake-only … Phase 2 populates the tool inventory." Tools ARE shipped — update the Toolsets section to list the 4 SF + 4 GH tools actually registered, and note `:8080` / JWT requirement.
5. **(REFINE) macOS setup note.** README + sf-ai's CLAUDE.md still use Windows `C:\projects\...` paths; on this Mac the repo is `/Users/bobbymacbook/projects/sf-admin-mcp`. Add/confirm a macOS-accurate local-dev section (`cp .env.example .env`, generate a base64url 32-byte `SF_ADMIN_JWT_SECRET`, `npm install`, `npm run dev`).
6. **(BUILD, only if "keep separate") Harden `sf.retrieveMetadata`.** Per sf-ai/TODOS.md it builds the full base64 zip in memory before returning and can OOM the container for very large orgs (5000+ Apex classes etc.). Defer until a real Approach-B consultant report hits an OOM/timeout — do not pre-build.

---

## BLOCKERS

- **Consolidation decision is unresolved.** The research task in `sf-ai/TASKS.md` (classify this repo vs sf-ai; decide retire / merge / keep-separate) has NOT landed. No new features, no repo retirement, no merge until it does. This is the gate on NEXT items 2–6.
- Decision authority lives in `sf-ai/TASKS.md`, NOT here. Read it first every session.

---

## DEAD ENDS

(none recorded yet)

---

## SESSION HANDOFF NOTES

- **Do NOT delete or retire this repo** until the sf-ai consolidation research resolves — it is a live dependency of sf-ai (`SF_ADMIN_MCP_URL`).
- **node_modules is not present** in the working tree — any test/build needs `npm ci` first. Tests use vitest + supertest against `buildMcpApp()`.
- The README is stale: it claims "no tools" but 4 SF + 4 GH tools are implemented and registered in `src/mcp/server.ts`. Don't trust the README's phase note.
- `SF_ADMIN_JWT_SECRET` must match sf-ai's value byte-for-byte; mismatch surfaces only as a generic `401 invalid_jwt`, not a clear error.
- GH tools register only when the JWT includes a `gh` claim (`buildServer` in `src/mcp/server.ts`) — an SF-only JWT will (correctly) not list `gh.*` tools.
- `gh.openPullRequest` is already built (was an open sf-ai TODO; now done as of `8ab7fdc`).
- This is a personal-brand sub-project paired with sf-ai; keep them in lockstep — when you change the MCP surface here, the sf-ai BFF tool-calling expectations must match.
