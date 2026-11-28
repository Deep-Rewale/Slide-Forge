const selected = process.argv[2];
if (!['openai', 'gemini'].includes(selected)) {
  throw new Error('Select a provider: npm run test:ai:integration -- openai|gemini');
}
if (process.env.SLIDEFORGE_LIVE_AI_TEST !== '1') {
  console.log(`SKIP ${selected}: set SLIDEFORGE_LIVE_AI_TEST=1 to authorize a billable request.`);
  process.exit(0);
}
if (!process.env.AI_API_KEY?.trim()) {
  throw new Error('Set AI_API_KEY explicitly for the selected provider before starting a live test.');
}

process.env.AI_PROVIDER = selected;
const { createProvider } = await import('../src/services/ai/aiProvider.js');
const { presentationPlanSchema } = await import('../src/services/ai/schemas/presentationPlanSchema.js');
const provider = createProvider();
const model = provider.model === process.env.AI_API_KEY?.trim() ? '[redacted]' : provider.model;
const start = performance.now();
const evidence = { provider: selected, model, request: 'failed', json: 'not run', validation: 'not run' };
try {
  const result = await provider.complete({
    system: 'Return only a JSON presentation plan for the supplied synthetic QA example.',
    user: 'Return this JSON object: {"title":"Provider QA","estimatedSlideCount":1,"slides":[{"slideNumber":1,"type":"title","title":"Provider QA","speakerNotes":"Synthetic fixture."}]}',
    retry: false,
  });
  evidence.request = 'succeeded';
  evidence.json = 'failed';
  const parsed = JSON.parse(result.text);
  evidence.json = 'passed';
  evidence.validation = presentationPlanSchema.safeParse(parsed).success ? 'passed' : 'failed';
  evidence.usageReturned = result.usage.totalTokens > 0;
} catch (error) {
  // Never print the response, raw exception, credential, or Zod input.
  evidence.error = evidence.request === 'failed' ? (error.code || 'PROVIDER_FAILURE') : 'INVALID_JSON';
}
evidence.latencyMs = Math.round(performance.now() - start);
evidence.status = evidence.validation === 'passed' && evidence.usageReturned ? 'PASS' : 'FAIL';
console.log(JSON.stringify(evidence));
if (evidence.status !== 'PASS') process.exitCode = 1;
