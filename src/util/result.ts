export type ToolText = {
  content: [{ type: "text"; text: string }];
  isError?: boolean;
};

export function ok(result: unknown, summary?: string): ToolText {
  const text = summary
    ? `${summary}\n\n${JSON.stringify(result, null, 2)}`
    : JSON.stringify(result, null, 2);
  return { content: [{ type: "text", text }] };
}

export function err(message: string, detail?: unknown): ToolText {
  const text = detail
    ? `${message}\n\n${JSON.stringify(detail, null, 2)}`
    : message;
  return { content: [{ type: "text", text }], isError: true };
}

export function safeErrorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  return "unknown_error";
}
