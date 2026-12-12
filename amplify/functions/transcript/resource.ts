import { defineFunction, secret } from '@aws-amplify/backend';

export const transcriptFunction = defineFunction({
  name: 'transcriptFunction',
  entry: './handler.ts',
  timeoutSeconds: 60,
  memoryMB: 512,
  runtime: 20,

  environment: {
    DEFAULT_MODEL_ID: 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
    EMBEDDING_MODEL_ID: 'amazon.titan-embed-text-v2:0',
    SLIDING_WINDOW_TURNS: '6',
    POLLY_REGION: process.env.POLLY_REGION || 'us-east-1',
    SUPABASE_URL: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '',
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '',
    // §5.2: set sizing is frozen with the service role only (M-2 guard).
    SUPABASE_SERVICE_ROLE_KEY: secret('SUPABASE_SERVICE_ROLE_KEY') || '',
    RECOMMENDATION_ENGINE_MODE: process.env.RECOMMENDATION_ENGINE_MODE || 'on'
  }
});
