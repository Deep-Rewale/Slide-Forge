import ApiError from '../../../utils/ApiError.js';
import { checkPrompt, completionResult, MAX_OUTPUT_TOKENS, postCompletion } from './providerHttp.js';

export default {
  id: 'openai',
  defaultModel: 'gpt-4o-mini',

  create({ apiKey, model, timeoutMs }) {
    return {
      async complete({ system, user, signal, retry, maxOutputTokens = MAX_OUTPUT_TOKENS }) {
        checkPrompt(system, user);
        const data = await postCompletion({
          provider: 'openai',
          url: 'https://api.openai.com/v1/chat/completions',
          headers: { Authorization: `Bearer ${apiKey}` },
          body: {
            model,
            max_completion_tokens: Math.min(maxOutputTokens, MAX_OUTPUT_TOKENS),
            response_format: { type: 'json_object' },
            messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          },
          timeoutMs,
          signal,
          retry,
        });
        const choice = data?.choices?.[0];
        if (choice?.finish_reason !== 'stop' || choice.message?.refusal) {
          throw ApiError.unprocessable('The AI provider did not complete the requested output.');
        }
        return completionResult(choice.message?.content, data.usage?.prompt_tokens,
          data.usage?.completion_tokens, data.usage?.total_tokens);
      },
    };
  },
};
