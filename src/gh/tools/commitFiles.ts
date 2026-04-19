import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AdminJwtClaims } from "../../auth/jwt.js";
import { getGhClient, splitRepoSlug } from "../client.js";
import { ok, err, safeErrorMessage } from "../../util/result.js";

export function registerCommitFiles(server: McpServer, claims: AdminJwtClaims) {
  server.tool(
    "gh.commitFiles",
    "Commit one or more files to a branch via the Git Data API. Each file's content is a utf-8 string (for binary use base64 with encoding:'base64'). Creates blobs → tree → commit → updates ref.",
    {
      repo: z.string().optional(),
      branch: z.string().min(1),
      message: z.string().min(1),
      files: z
        .array(
          z.object({
            path: z.string(),
            content: z.string(),
            encoding: z.enum(["utf-8", "base64"]).optional()
          })
        )
        .min(1)
    },
    async ({ repo, branch, message, files }) => {
      try {
        const gh = getGhClient(claims);
        const repoSlug = repo ?? claims.gh?.defaultRepo;
        if (!repoSlug) return err("no_repo_specified");
        const { owner, repo: r } = splitRepoSlug(repoSlug);

        const branchRef = await gh.git.getRef({ owner, repo: r, ref: `heads/${branch}` });
        const parentSha = branchRef.data.object.sha;
        const parentCommit = await gh.git.getCommit({ owner, repo: r, commit_sha: parentSha });

        const blobs = await Promise.all(
          files.map(async (f) => {
            const resp = await gh.git.createBlob({
              owner,
              repo: r,
              content: f.content,
              encoding: f.encoding ?? "utf-8"
            });
            return {
              path: f.path,
              mode: "100644" as const,
              type: "blob" as const,
              sha: resp.data.sha
            };
          })
        );

        const tree = await gh.git.createTree({
          owner,
          repo: r,
          base_tree: parentCommit.data.tree.sha,
          tree: blobs
        });

        const commit = await gh.git.createCommit({
          owner,
          repo: r,
          message,
          tree: tree.data.sha,
          parents: [parentSha]
        });

        await gh.git.updateRef({
          owner,
          repo: r,
          ref: `heads/${branch}`,
          sha: commit.data.sha
        });

        return ok(
          {
            commitSha: commit.data.sha,
            branch,
            filesCommitted: files.length,
            url: commit.data.html_url
          },
          `Committed ${files.length} file${files.length === 1 ? "" : "s"} to ${branch}`
        );
      } catch (e) {
        return err(`commit_error: ${safeErrorMessage(e)}`);
      }
    }
  );
}
