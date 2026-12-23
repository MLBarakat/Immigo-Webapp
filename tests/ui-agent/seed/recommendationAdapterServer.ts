/**
 * Local Node adapter for the recommendation Lambda (plan Phase 6).
 *
 * Wraps the production handler `amplify/functions/recommendation/handler.ts`
 * in a small HTTP server so the UI can be tested against the real handler and
 * the local Supabase. It adds no framework: only `node:http`.
 *
 * Run through tsx, which can load the handler's JSON imports:
 *   node node_modules/tsx/dist/cli.mjs tests/ui-agent/seed/recommendationAdapterServer.ts [port]
 * With no port, a free one is chosen. The server prints one line:
 *   __RECO_ADAPTER__ {"port":<n>}
 *
 * Refuses to start unless SUPABASE_URL points at the local stack, so it can
 * never read or write a hosted project.
 */
import { createServer } from 'node:http';
import { config as dotenvConfig } from 'dotenv';
import path from 'node:path';

dotenvConfig({ path: path.resolve(process.cwd(), '.env.e2e') });
dotenvConfig({ path: path.resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
let host = '';
try {
  host = new URL(supabaseUrl).hostname;
} catch {
  host = '';
}
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) {
  console.error(`BLOCKED: the recommendation adapter only runs against local Supabase (got "${supabaseUrl}").`);
  process.exit(2);
}

const { handler } = await import('../../../amplify/functions/recommendation/handler');

const server = createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on('data', (chunk: Buffer) => chunks.push(chunk));
  req.on('end', async () => {
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(req.headers)) {
      if (typeof value === 'string') headers[name] = value;
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'Content-Type,Authorization,X-API-Key,x-correlation-trace-id',
        'access-control-allow-methods': 'POST,OPTIONS',
      });
      res.end();
      return;
    }
    try {
      const result = await handler({
        httpMethod: req.method ?? 'POST',
        path: req.url ?? '/recommendations',
        headers,
        body: Buffer.concat(chunks).toString('utf8'),
        isBase64Encoded: false,
      } as never);
      res.writeHead(result.statusCode, result.headers as Record<string, string>);
      res.end(result.body);
    } catch (error) {
      console.error('adapter failure', error instanceof Error ? error.message : String(error));
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'Adapter failure' }));
    }
  });
});

const requested = Number(process.argv[2] ?? 0);
server.listen(requested, '127.0.0.1', () => {
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : requested;
  console.log(`__RECO_ADAPTER__ ${JSON.stringify({ port })}`);
});
