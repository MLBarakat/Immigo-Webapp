import { defineBackend } from '@aws-amplify/backend';
import { auth } from './auth/resource';
import { storage } from './storage/resource';
import { transcriptFunction } from './functions/transcript/resource';
import { aggregateSessionFunction } from './functions/aggregateSession/resource';
import { deleteAccountFunction } from './functions/deleteAccount/resource';
import { recommendationFunction } from './functions/recommendation/resource';
import { PolicyStatement, Effect } from 'aws-cdk-lib/aws-iam';
import { LambdaIntegration, RestApi, Cors } from 'aws-cdk-lib/aws-apigateway';
import { Function as CDKFunction } from 'aws-cdk-lib/aws-lambda';
import { Duration } from 'aws-cdk-lib';

/**
 * Authoritative AWS Amplify Gen 2 Cloud Stack Orchestrator.
 */
const backend = defineBackend({
  auth,
  transcriptFunction,
  aggregateSessionFunction,
  deleteAccountFunction,
  recommendationFunction,
  storage,
});

// Extract references to native CDK L2 Lambda constructs
const transcriptLambdaInstance = backend.transcriptFunction.resources.lambda as CDKFunction;
const aggregateLambdaInstance = backend.aggregateSessionFunction.resources.lambda as CDKFunction;
const deleteAccountLambdaInstance = backend.deleteAccountFunction.resources.lambda as CDKFunction;
const recommendationLambdaInstance = backend.recommendationFunction.resources.lambda as CDKFunction;

// Corrected IAM Policy for Bedrock Model Invocation
const bedrockStatement = new PolicyStatement({
  effect: Effect.ALLOW,
  actions: [
    'bedrock:InvokeModel',
    'bedrock:InvokeModelWithResponseStream'
  ],
  resources: [
    'arn:aws:bedrock:*::foundation-model/*',
    'arn:aws:bedrock:*:*:inference-profile/*',
    'arn:aws:bedrock:*:*:provisioned-model/*'
  ],
});

const pollyStatement = new PolicyStatement({
  effect: Effect.ALLOW,
  actions: [
    'polly:SynthesizeSpeech',
    'polly:DescribeVoices'
  ],
  resources: ['*'],
});

if (transcriptLambdaInstance.role) {
  transcriptLambdaInstance.role.addToPrincipalPolicy(bedrockStatement);
  transcriptLambdaInstance.role.addToPrincipalPolicy(pollyStatement);
  transcriptLambdaInstance.addEnvironment('DEFAULT_MODEL_ID', 'us.anthropic.claude-haiku-4-5-20251001-v1:0');
  transcriptLambdaInstance.addEnvironment('EMBEDDING_MODEL_ID', 'amazon.titan-embed-text-v2:0');
  transcriptLambdaInstance.addEnvironment('POLLY_REGION', process.env.POLLY_REGION || 'us-east-1');
}

if (aggregateLambdaInstance.role) {
  aggregateLambdaInstance.role.addToPrincipalPolicy(bedrockStatement);
  aggregateLambdaInstance.addEnvironment('DEFAULT_MODEL_ID', 'us.anthropic.claude-haiku-4-5-20251001-v1:0');
  aggregateLambdaInstance.addEnvironment('EMBEDDING_MODEL_ID', 'amazon.titan-embed-text-v2:0');
}

if (deleteAccountLambdaInstance.role) {
  deleteAccountLambdaInstance.addEnvironment('SUPABASE_SERVICE_ROLE_KEY', process.env.SUPABASE_SERVICE_ROLE_KEY || '');
}

const apiGatewayCustomStack = backend.createStack('ImmigoApiGatewayStack');

const restApiGateway = new RestApi(apiGatewayCustomStack, 'ImmigoRestApiGateway', {
  restApiName: 'ImmigoVoiceServiceGateway',
  description: 'Production cloud gateway orchestrating real-time audio transcriptions, session aggregations, and Bedrock LLM loops.',
  deployOptions: {
    throttlingRateLimit: 25,
    throttlingBurstLimit: 50,
  },
  defaultCorsPreflightOptions: {
    allowOrigins: Cors.ALL_ORIGINS,
    allowMethods: Cors.ALL_METHODS,
    allowHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'x-correlation-trace-id'],
    maxAge: Duration.seconds(300)
  }
});

const transcriptRouteResource = restApiGateway.root.addResource('transcript');
const transcriptLambdaIntegration = new LambdaIntegration(transcriptLambdaInstance, {
  proxy: true,
  allowTestInvoke: false
});
transcriptRouteResource.addMethod('POST', transcriptLambdaIntegration);

const completeSessionRouteResource = restApiGateway.root.addResource('complete-session');
const aggregateLambdaIntegration = new LambdaIntegration(aggregateLambdaInstance, {
  proxy: true,
  allowTestInvoke: false
});
completeSessionRouteResource.addMethod('POST', aggregateLambdaIntegration);

const deleteAccountRouteResource = restApiGateway.root.addResource('delete-account');
const deleteAccountLambdaIntegration = new LambdaIntegration(deleteAccountLambdaInstance, {
  proxy: true,
  allowTestInvoke: false
});
deleteAccountRouteResource.addMethod('POST', deleteAccountLambdaIntegration);

const recommendationsRouteResource = restApiGateway.root.addResource('recommendations');
const recommendationLambdaIntegration = new LambdaIntegration(recommendationLambdaInstance, {
  proxy: true,
  allowTestInvoke: false
});
recommendationsRouteResource.addMethod('POST', recommendationLambdaIntegration);

backend.addOutput({
  custom: {
    apiBaseUrl: restApiGateway.url
  },
});

export default backend;