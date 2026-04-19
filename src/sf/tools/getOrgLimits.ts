import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AdminJwtClaims } from "../../auth/jwt.js";
import { ok, err, safeErrorMessage } from "../../util/result.js";

export function registerGetOrgLimits(server: McpServer, claims: AdminJwtClaims) {
  server.tool(
    "sf.getOrgLimits",
    "Fetch the org's daily API usage, data storage, file storage, governor remaining headroom, and other limit counters via REST /services/data/vXX.0/limits.",
    {},
    async () => {
      try {
        const url = `${claims.sf.instanceUrl}/services/data/${claims.sf.apiVersion}/limits`;
        const r = await fetch(url, {
          headers: { Authorization: `Bearer ${claims.sf.accessToken}` }
        });
        if (!r.ok) {
          return err(`limits_http_${r.status}`, await r.text().catch(() => ""));
        }
        const data = (await r.json()) as Record<
          string,
          { Max: number; Remaining: number }
        >;
        const interesting = [
          "DailyApiRequests",
          "DataStorageMB",
          "FileStorageMB",
          "ConcurrentAsyncGetReportInstances",
          "DurableStreamingApiConcurrentClients",
          "DailyBulkApiBatches",
          "DailyBulkV2QueryJobs",
          "DailyAsyncApexExecutions"
        ];
        const highlights: Record<
          string,
          { max: number; remaining: number; usedPct: number }
        > = {};
        for (const key of interesting) {
          const v = data[key];
          if (!v) continue;
          const used = v.Max - v.Remaining;
          highlights[key] = {
            max: v.Max,
            remaining: v.Remaining,
            usedPct: v.Max > 0 ? Math.round((used / v.Max) * 1000) / 10 : 0
          };
        }
        return ok(
          { highlights, all: data },
          `Org limits snapshot (${Object.keys(data).length} counters)`
        );
      } catch (e) {
        return err(`limits_error: ${safeErrorMessage(e)}`);
      }
    }
  );
}
