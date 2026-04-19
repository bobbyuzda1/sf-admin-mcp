import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AdminJwtClaims } from "../../auth/jwt.js";
import { ok, err, safeErrorMessage } from "../../util/result.js";

const POLL_INTERVAL_MS = 3000;
const MAX_POLLS = 60; // 3 minutes cap
const SAFE_DEFAULT_TYPES: Array<{ name: string; members: string[] }> = [
  { name: "ApexClass", members: ["*"] },
  { name: "ApexTrigger", members: ["*"] },
  { name: "LightningComponentBundle", members: ["*"] },
  { name: "AuraDefinitionBundle", members: ["*"] },
  { name: "Flow", members: ["*"] },
  { name: "PermissionSet", members: ["*"] },
  { name: "CustomMetadata", members: ["*"] }
  // NOTE: CustomObject members must be enumerated — "*" doesn't include custom-only.
  // We handle that separately via listMetadata before retrieve.
];

function buildPackageXml(
  apiVersion: string,
  types: Array<{ name: string; members: string[] }>
): string {
  const typesXml = types
    .map(
      (t) =>
        `  <types>\n${t.members
          .map((m) => `    <members>${escapeXml(m)}</members>`)
          .join("\n")}\n    <name>${t.name}</name>\n  </types>`
    )
    .join("\n");
  const ver = apiVersion.replace(/^v/, "");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Package xmlns="http://soap.sforce.com/2006/04/metadata">\n${typesXml}\n  <version>${ver}</version>\n</Package>\n`;
}

function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) =>
    c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === "&" ? "&amp;" : c === '"' ? "&quot;" : "&apos;"
  );
}

async function listCustomObjectMembers(
  instanceUrl: string,
  accessToken: string,
  apiVersion: string
): Promise<string[]> {
  const url = `${instanceUrl}/services/data/${apiVersion}/tooling/query/?q=${encodeURIComponent(
    "SELECT QualifiedApiName FROM EntityDefinition WHERE IsCustomizable = true AND QualifiedApiName LIKE '%__c'"
  )}`;
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!r.ok) return [];
  const d = (await r.json()) as { records?: Array<{ QualifiedApiName: string }> };
  return (d.records ?? []).map((x) => x.QualifiedApiName);
}

export function registerRetrieveMetadata(
  server: McpServer,
  claims: AdminJwtClaims
) {
  server.tool(
    "sf.retrieveMetadata",
    "Start a Metadata API retrieveRequest and poll to completion. Returns a base64-encoded zip of the metadata. Default safe-list: ApexClass, ApexTrigger, LWC, Aura, Flow, PermissionSet, CustomMetadata, plus custom (__c) objects. Skips managed packages and standard-object customization.",
    {
      types: z
        .array(
          z.object({
            name: z.string(),
            members: z.array(z.string())
          })
        )
        .optional()
    },
    async ({ types }) => {
      try {
        const apiVersion = claims.sf.apiVersion;
        const { instanceUrl, accessToken } = claims.sf;

        const effectiveTypes =
          types ?? [
            ...SAFE_DEFAULT_TYPES,
            {
              name: "CustomObject",
              members: await listCustomObjectMembers(
                instanceUrl,
                accessToken,
                apiVersion
              )
            }
          ];

        const packageXml = buildPackageXml(apiVersion, effectiveTypes);

        // Metadata REST retrieveRequest
        const retrieveUrl = `${instanceUrl}/services/data/${apiVersion}/metadata/retrieveRequest`;
        const startResp = await fetch(retrieveUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            apiVersion: Number(apiVersion.replace(/^v/, "")),
            singlePackage: true,
            unpackaged: {
              types: effectiveTypes.map((t) => ({
                members: t.members,
                name: t.name
              })),
              version: apiVersion.replace(/^v/, "")
            }
          })
        });
        if (!startResp.ok) {
          return err(
            `retrieve_start_failed_${startResp.status}`,
            await startResp.text().catch(() => "")
          );
        }
        const { id } = (await startResp.json()) as { id: string };

        for (let i = 0; i < MAX_POLLS; i++) {
          await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
          const pollResp = await fetch(
            `${retrieveUrl}/${id}?includeZip=true`,
            {
              headers: { Authorization: `Bearer ${accessToken}` }
            }
          );
          if (!pollResp.ok) {
            return err(
              `retrieve_poll_failed_${pollResp.status}`,
              await pollResp.text().catch(() => "")
            );
          }
          const payload = (await pollResp.json()) as {
            done: boolean;
            status: string;
            success?: boolean;
            errorMessage?: string;
            zipFile?: string;
            fileProperties?: Array<{ fullName: string; type: string }>;
            messages?: Array<{ problem: string; fileName?: string }>;
          };
          if (payload.done) {
            if (!payload.success) {
              return err(
                `retrieve_failed: ${payload.errorMessage ?? payload.status}`,
                payload.messages
              );
            }
            return ok(
              {
                id,
                status: payload.status,
                fileCount: payload.fileProperties?.length ?? 0,
                zipBase64: payload.zipFile,
                packageXml,
                typesRequested: effectiveTypes.map((t) => ({
                  name: t.name,
                  count: t.members.length
                }))
              },
              `Retrieved ${payload.fileProperties?.length ?? 0} components`
            );
          }
        }
        return err("retrieve_timeout", { id });
      } catch (e) {
        return err(`retrieve_error: ${safeErrorMessage(e)}`);
      }
    }
  );
}
