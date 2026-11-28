import { setTimeout as wait } from 'node:timers/promises';
import ApiError from '../../../utils/ApiError.js';
import logger from '../../../utils/logger.js';

export const MAX_OUTPUT_TOKENS = 16_384;
const MAX_RESPONSE_BYTES = 256 * 1024;

export function checkPrompt(system, user) {
  if (Buffer.byteLength(system) + Buffer.byteLength(user) > 96 * 1024) {
    throw ApiError.unprocessable('The AI prompt exceeds the context budget. Select fewer sources.');
  }
}

async function readJson(response) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > MAX_RESPONSE_BYTES) {
      throw ApiError.serviceUnavailable('The AI response exceeded its size limit.');
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw ApiError.serviceUnavailable('The AI provider returned an invalid response.');
  }
}

export async function postCompletion({ provider, url, headers, body, timeoutMs, signal, retry = true }) {
  const timeout = AbortSignal.timeout(timeoutMs);
  const deadline = signal ? AbortSignal.any([timeout, signal]) : timeout;
  try {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      deadline.throwIfAborted();
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
        signal: deadline,
        redirect: 'error',
      });
      if (response.ok) return await readJson(response);
      await response.body?.cancel();
      logger.warn('ai.http_failure', { provider, status: response.status, attempt });
      if (response.status === 429) {
        throw new ApiError(503, 'The AI provider quota or rate limit was reached. Try again later.', 'AI_QUOTA_EXCEEDED');
      }
      if (retry && attempt === 1 && [502, 503, 504].includes(response.status)) {
        await wait(400, undefined, { signal: deadline });
        continue;
      }
      if ([401, 403].includes(response.status)) {
        throw ApiError.serviceUnavailable('The AI provider rejected its credentials or permissions.');
      }
      throw ApiError.serviceUnavailable('The AI provider rejected the request. Please try again later.');
    }
  } catch (error) {
    if (signal?.aborted) throw ApiError.serviceUnavailable('The AI operation was canceled or exceeded its deadline.');
    if (timeout.aborted) throw ApiError.serviceUnavailable('The AI provider timed out. Please try again.');
    if (error instanceof ApiError) throw error;
    throw ApiError.serviceUnavailable('The AI provider could not be reached.');
  }
}

export function completionResult(text, inputTokens, outputTokens, totalTokens) {
  if (typeof text !== 'string' || !text.trim()) {
    throw ApiError.serviceUnavailable('The AI provider returned an empty response.');
  }
  const usage = Object.fromEntries(
    Object.entries({ inputTokens, outputTokens, totalTokens })
      .filter(([, value]) => Number.isSafeInteger(value) && value >= 0),
  );
  return { text, usage };
}
