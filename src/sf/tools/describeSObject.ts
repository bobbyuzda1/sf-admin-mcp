import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AdminJwtClaims } from "../../auth/jwt.js";
import { getSfConnection } from "../client.js";
import { ok, err, safeErrorMessage } from "../../util/result.js";

export function registerDescribeSObject(server: McpServer, claims: AdminJwtClaims) {
  server.tool(
    "sf.describeSObject",
    "Describe a standard or custom sObject. Returns field metadata (name, type, picklist values), record-type info, child relationships, and key flags. Results may be truncated to reduce token load.",
    {
      sobjectName: z.string().min(1),
      includeAllFields: z.boolean().optional()
    },
    async ({ sobjectName, includeAllFields }) => {
      try {
        const conn = getSfConnection(claims);
        const d = await conn.sobject(sobjectName).describe();
        const fields = d.fields.map((f) => ({
          name: f.name,
          label: f.label,
          type: f.type,
          length: f.length,
          required: !f.nillable && !f.defaultedOnCreate,
          externalId: f.externalId,
          custom: f.custom,
          picklist: f.picklistValues?.slice(0, 20).map((v) => v.value) ?? []
        }));
        return ok(
          {
            name: d.name,
            label: d.label,
            custom: d.custom,
            keyPrefix: d.keyPrefix,
            recordTypeInfos: d.recordTypeInfos?.map((r) => ({
              name: r.name,
              available: r.available,
              defaultRecordTypeMapping: r.defaultRecordTypeMapping,
              master: r.master
            })),
            fields: includeAllFields ? fields : fields.slice(0, 80),
            fieldCountTotal: fields.length,
            childRelationships: d.childRelationships?.slice(0, 30).map((c) => ({
              childSObject: c.childSObject,
              field: c.field,
              relationshipName: c.relationshipName
            }))
          },
          `${sobjectName}: ${fields.length} fields`
        );
      } catch (e) {
        return err(`describe_error: ${safeErrorMessage(e)}`);
      }
    }
  );
}
