import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

import { authenticateMcp } from "@/server/mcp/auth";
import { createMcpServer } from "@/server/mcp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * MCP over Streamable HTTP. Stateless: every request gets its own server and a
 * plain JSON answer, so it works on serverless without session storage.
 */
export async function POST(request: Request) {
  const caller = await authenticateMcp(request);
  if ("denied" in caller) return caller.denied;

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  await createMcpServer(caller.userId).connect(transport);
  return transport.handleRequest(request);
}
