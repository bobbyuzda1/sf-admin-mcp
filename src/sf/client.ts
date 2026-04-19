import jsforce from "jsforce";
import type { AdminJwtClaims } from "../auth/jwt.js";

export function getSfConnection(claims: AdminJwtClaims) {
  return new jsforce.Connection({
    accessToken: claims.sf.accessToken,
    instanceUrl: claims.sf.instanceUrl,
    version: claims.sf.apiVersion.replace(/^v/, "")
  });
}
