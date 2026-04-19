import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AdminJwtClaims } from "../../auth/jwt.js";
import { getGhClient } from "../client.js";
import { ok, err, safeErrorMessage } from "../../util/result.js";

export function registerCreateOrFindRepo(
  server: McpServer,
  claims: AdminJwtClaims
) {
  server.tool(
    "gh.createOrFindRepo",
    "Create a new private GitHub repo under the authenticated user, or return the existing repo if it already exists. Returns { fullName, defaultBranch, cloneUrl, created: boolean }.",
    {
      name: z.string().min(1),
      description: z.string().optional(),
      private: z.boolean().optional()
    },
    async ({ name, description, private: isPrivate }) => {
      try {
        const gh = getGhClient(claims);
        const me = await gh.users.getAuthenticated();
        const owner = me.data.login;
        try {
          const existing = await gh.repos.get({ owner, repo: name });
          return ok(
            {
              fullName: existing.data.full_name,
              defaultBranch: existing.data.default_branch,
              cloneUrl: existing.data.clone_url,
              htmlUrl: existing.data.html_url,
              created: false
            },
            `Found existing repo ${existing.data.full_name}`
          );
        } catch (e: unknown) {
          const status = (e as { status?: number }).status;
          if (status !== 404) throw e;
        }
        const created = await gh.repos.createForAuthenticatedUser({
          name,
          description: description ?? "Salesforce metadata managed by sf-ai",
          private: isPrivate ?? true,
          auto_init: true
        });
        return ok(
          {
            fullName: created.data.full_name,
            defaultBranch: created.data.default_branch,
            cloneUrl: created.data.clone_url,
            htmlUrl: created.data.html_url,
            created: true
          },
          `Created new repo ${created.data.full_name}`
        );
      } catch (e) {
        return err(`repo_error: ${safeErrorMessage(e)}`);
      }
    }
  );
}
