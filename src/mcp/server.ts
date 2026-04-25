import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AdminJwtClaims } from "../auth/jwt.js";
import { registerRunSOQL } from "../sf/tools/runSOQL.js";
import { registerGetOrgLimits } from "../sf/tools/getOrgLimits.js";
import { registerDescribeSObject } from "../sf/tools/describeSObject.js";
import { registerRetrieveMetadata } from "../sf/tools/retrieveMetadata.js";
import { registerCreateOrFindRepo } from "../gh/tools/createOrFindRepo.js";
import { registerCreateBranch } from "../gh/tools/createBranch.js";
import { registerCommitFiles } from "../gh/tools/commitFiles.js";
import { registerOpenPullRequest } from "../gh/tools/openPullRequest.js";

export function buildServer(claims?: AdminJwtClaims) {
  const server = new McpServer({ name: "sf-admin", version: "0.1.0" });
  if (claims) {
    registerRunSOQL(server, claims);
    registerGetOrgLimits(server, claims);
    registerDescribeSObject(server, claims);
    registerRetrieveMetadata(server, claims);
    if (claims.gh) {
      registerCreateOrFindRepo(server, claims);
      registerCreateBranch(server, claims);
      registerCommitFiles(server, claims);
      registerOpenPullRequest(server, claims);
    }
  }
  return server;
}
