import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AdminJwtClaims } from "../../auth/jwt.js";
import { getGhClient, splitRepoSlug } from "../client.js";
import { ok, err, safeErrorMessage } from "../../util/result.js";

export function registerOpenPullRequest(
  server: McpServer,
  claims: AdminJwtClaims
) {
  server.tool(
    "gh.openPullRequest",
    "Open a pull request from a head branch into a base branch. If a PR already exists for the same head, returns the existing PR rather than failing. Body supports markdown.",
    {
      repo: z
        .string()
        .optional()
        .describe("owner/name slug; omit to use the JWT's default repo"),
      title: z.string().min(1),
      head: z.string().min(1).describe("source branch with the changes"),
      base: z
        .string()
        .optional()
        .describe("target branch; defaults to the JWT's default branch (or 'main')"),
      body: z.string().optional().describe("PR description; markdown supported"),
      draft: z.boolean().optional()
    },
    async ({ repo, title, head, base, body, draft }) => {
      try {
        const gh = getGhClient(claims);
        const repoSlug = repo ?? claims.gh?.defaultRepo;
        if (!repoSlug) return err("no_repo_specified");
        const { owner, repo: r } = splitRepoSlug(repoSlug);
        const targetBase = base ?? claims.gh?.defaultBranch ?? "main";

        const existing = await gh.pulls.list({
          owner,
          repo: r,
          state: "open",
          head: `${owner}:${head}`,
          per_page: 1
        });
        if (existing.data.length > 0) {
          const pr = existing.data[0];
          return ok(
            {
              number: pr.number,
              url: pr.html_url,
              state: pr.state,
              head: pr.head.ref,
              base: pr.base.ref,
              created: false
            },
            `PR #${pr.number} already open for ${head}`
          );
        }

        const created = await gh.pulls.create({
          owner,
          repo: r,
          title,
          head,
          base: targetBase,
          body,
          draft
        });

        return ok(
          {
            number: created.data.number,
            url: created.data.html_url,
            state: created.data.state,
            head: created.data.head.ref,
            base: created.data.base.ref,
            created: true
          },
          `Opened PR #${created.data.number}: ${title}`
        );
      } catch (e) {
        return err(`pr_error: ${safeErrorMessage(e)}`);
      }
    }
  );
}
