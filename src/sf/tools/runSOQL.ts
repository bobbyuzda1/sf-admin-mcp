import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AdminJwtClaims } from "../../auth/jwt.js";
import { getSfConnection } from "../client.js";
import { ok, err, safeErrorMessage } from "../../util/result.js";

const MAX_ROWS = 2000;
const FORBIDDEN_PATTERNS = [/\bWITH\s+SYSTEM_MODE\b/i];

export function registerRunSOQL(server: McpServer, claims: AdminJwtClaims) {
  server.tool(
    "sf.runSOQL",
    "Run a SOQL query. Respects the user's sharing, FLS, and CRUD. Set `useTooling: true` for Tooling API queries (ApexClass, ApexCodeCoverageAggregate, Flow, ValidationRule, etc.). Auto-paginates up to 2,000 rows. Never use WITH SYSTEM_MODE — it is rejected.",
    {
      soql: z.string().min(1),
      useTooling: z.boolean().optional()
    },
    async ({ soql, useTooling }) => {
      for (const rx of FORBIDDEN_PATTERNS) {
        if (rx.test(soql)) return err(`forbidden_in_query: ${rx.source}`);
      }
      try {
        const conn = getSfConnection(claims);
        const api = useTooling ? conn.tooling : conn;
        const first = await api.query(soql);
        const records = [...(first.records ?? [])];
        let more = first;
        while (
          !(more as { done?: boolean }).done &&
          (more as { nextRecordsUrl?: string }).nextRecordsUrl &&
          records.length < MAX_ROWS
        ) {
          const next = await api.queryMore(
            (more as { nextRecordsUrl: string }).nextRecordsUrl
          );
          records.push(...(next.records ?? []));
          more = next;
        }
        return ok(
          {
            totalSize: first.totalSize,
            returned: Math.min(records.length, MAX_ROWS),
            truncated: records.length > MAX_ROWS,
            records: records.slice(0, MAX_ROWS)
          },
          `Returned ${Math.min(records.length, MAX_ROWS)} rows${records.length > MAX_ROWS ? " (truncated)" : ""}`
        );
      } catch (e) {
        return err(`soql_error: ${safeErrorMessage(e)}`);
      }
    }
  );
}
