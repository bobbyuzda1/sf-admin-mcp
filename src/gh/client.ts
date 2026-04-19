import { Octokit } from "@octokit/rest";
import type { AdminJwtClaims } from "../auth/jwt.js";

export function getGhClient(claims: AdminJwtClaims): Octokit {
  if (!claims.gh) throw new Error("no_github_token_in_jwt");
  return new Octokit({ auth: claims.gh.token, userAgent: "sf-admin-mcp/0.1" });
}

export function splitRepoSlug(repo: string): { owner: string; repo: string } {
  const [owner, name] = repo.split("/");
  if (!owner || !name) throw new Error("repo must be 'owner/name'");
  return { owner, repo: name };
}
