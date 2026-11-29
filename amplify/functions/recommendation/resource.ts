import { defineFunction } from '@aws-amplify/backend';

export const recommendationFunction = defineFunction({
  name: 'recommendationFunction',
  entry: './handler.ts',
  timeoutSeconds: 30,
  memoryMB: 512,
  runtime: 20,

  environment: {
    SUPABASE_URL: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '',
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '',
    RECOMMENDATION_ENGINE_MODE: process.env.RECOMMENDATION_ENGINE_MODE || 'shadow',
  },
});
