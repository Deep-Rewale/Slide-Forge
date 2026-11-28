import env from '../../config/env.js';
import ApiError from '../../utils/ApiError.js';
import openaiProvider from './providers/openaiProvider.js';
import geminiProvider from './providers/geminiProvider.js';
import mockProvider from './providers/mockProvider.js';

/**
 * AI provider selection — the single place provider choice, credentials and
 * model resolution live. Everything above this module (aiService, prompts,
 * controllers) is provider-agnostic.
 *
 * Providers are resolved per request, so configuration mistakes surface as
 * a clean 503 instead of a boot failure, and the smoke suite can swap the
 * provider through the test seam without touching production behaviour.
 */
const registry = Object.freeze({
  openai: openaiProvider,
  gemini: geminiProvider,
  mock: mockProvider,
});

/** Test seam: forces a provider name (null restores env configuration). */
let providerOverride = null;

export function setAiProviderForTests(name) {
  providerOverride = name || null;
}

function resolveName() {
  return providerOverride || env.ai.provider;
}

function apiKeyFor(name) {
  if (name !== 'mock' && name === env.ai.provider && env.ai.apiKey) return env.ai.apiKey;
  if (name === 'openai') return env.ai.openaiApiKey;
  if (name === 'gemini') return env.ai.geminiApiKey;
  return 'mock'; // the mock provider needs no credential
}

/**
 * Resolve the active provider configuration.
 * @throws ApiError 503 for an unknown provider or a missing API key —
 *         never a stack trace, never a hint at which keys exist.
 */
export function resolveAiConfig() {
  const name = resolveName();
  const factory = Object.hasOwn(registry, name) ? registry[name] : null;

  if (!factory) {
    throw ApiError.serviceUnavailable(
      `AI provider "${name}" is not supported. Set AI_PROVIDER to one of: ${Object.keys(registry).join(', ')}.`,
    );
  }

  const apiKey = apiKeyFor(name);
  if (!apiKey) {
    throw ApiError.serviceUnavailable(
      `AI provider "${name}" is not configured. Set AI_API_KEY (or legacy ${name === 'openai' ? 'OPENAI_API_KEY' : 'GEMINI_API_KEY'}) on the server to enable planning.`,
    );
  }

  return {
    name,
    factory,
    apiKey,
    model: env.ai.model || factory.defaultModel,
    timeoutMs: env.ai.requestTimeoutMs,
  };
}

/** Create the provider instance for one request. */
export function createProvider() {
  const config = resolveAiConfig();
  const provider = config.factory.create({
    apiKey: config.apiKey,
    model: config.model,
    timeoutMs: config.timeoutMs,
  });
  return { ...provider, id: config.name, model: config.model };
}

/** Health/status view: never exposes keys, only whether planning can run. */
export function getAiStatus() {
  const name = resolveName();
  const factory = Object.hasOwn(registry, name) ? registry[name] : null;
  const configured = Boolean(factory && apiKeyFor(name));
  return {
    configured,
    provider: name,
    model: env.ai.model || factory?.defaultModel || null,
  };
}

export default { resolveAiConfig, createProvider, getAiStatus, setAiProviderForTests };
