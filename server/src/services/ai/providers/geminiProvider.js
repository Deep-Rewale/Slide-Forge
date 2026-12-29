import ApiError from '../../../utils/ApiError.js';
import { checkPrompt, completionResult, MAX_OUTPUT_TOKENS, postCompletion } from './providerHttp.js';

export default {
  id: 'gemini',
  defaultModel: 'gemini-2.5-flash',

  create({ apiKey, model, timeoutMs }) {
    return {
      async complete({ system, user, signal, retry, maxOutputTokens = MAX_OUTPUT_TOKENS }) {
        checkPrompt(system, user);
        const data = await postCompletion({
          provider: 'gemini',
          url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          headers: { 'x-goog-api-key': apiKey },
          body: {
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: user }] }],
            generationConfig: { responseMimeType: 'application/json', maxOutputTokens: Math.min(maxOutputTokens, MAX_OUTPUT_TOKENS) },
          },
          timeoutMs,
          signal,
          retry,
        });
        const candidate = data?.candidates?.[0];
        if (candidate?.finishReason !== 'STOP' || data.promptFeedback?.blockReason) {
          throw ApiError.unprocessable('The AI provider did not complete the requested output.');
        }
        const text = candidate.content?.parts?.filter((part) => !part.thought)
          .map((part) => part.text || '').join('');
        const usage = data.usageMetadata;
        return completionResult(text, usage?.promptTokenCount, usage?.candidatesTokenCount, usage?.totalTokenCount);
      },
    };
  },
};
