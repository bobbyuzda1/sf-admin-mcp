import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AdminJwtClaims } from "../../auth/jwt.js";
import { getGhClient, splitRepoSlug } from "../client.js";
import { ok, err, safeErrorMessage } from "../../util/result.js";

export function registerCreateBranch(
  server: McpServer,
  claims: AdminJwtClaims
) {
  server.tool(
    "gh.createBranch",
    "Create a new branch at the tip of a base branch. If the branch already exists, returns its current sha. Use this for feature branches off main or for creating environment branches (uat, sit).",
    {
      repo: z
        .string()
        .describe("owner/name slug; omit to use the JWT's default repo"),
      name: z.string().min(1),
      baseBranch: z.string().optional()
    },
    async ({ repo, name, baseBranch }) => {
      try {
        const gh = getGhClient(claims);
        const repoSlug = repo ?? claims.gh?.defaultRepo;
        if (!repoSlug) return err("no_repo_specified");
        const { owner, repo: r } = splitRepoSlug(repoSlug);

        try {
          const existing = await gh.git.getRef({ owner, repo: r, ref: `heads/${name}` });
          return ok(
            { ref: `refs/heads/${name}`, sha: existing.data.object.sha, created: false },
            `Branch ${name} already existed`
          );
        } catch (e: unknown) {
          const status = (e as { status?: number }).status;
          if (status !== 404) throw e;
        }

        const base = baseBranch ?? claims.gh?.defaultBranch ?? "main";
        const baseRef = await gh.git.getRef({ owner, repo: r, ref: `heads/${base}` });
        const created = await gh.git.createRef({
          owner,
          repo: r,
          ref: `refs/heads/${name}`,
          sha: baseRef.data.object.sha
        });
        return ok(
          { ref: created.data.ref, sha: created.data.object.sha, created: true },
          `Created branch ${name} at ${base}`
        );
      } catch (e) {
        return err(`branch_error: ${safeErrorMessage(e)}`);
      }
    }
  );
}
