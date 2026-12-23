/**
 * Claude, called from the browser with the key of the owner. The key goes to api.anthropic.com and to no other place.
 * The page loads this file only after the owner agrees, so the SDK is not in the first download.
 */
import Anthropic from '@anthropic-ai/sdk';
import { ANTHROPIC } from './price';
import { AiError, type Provider } from './provider';

type Reply = Pick<Anthropic.Beta.BetaMessage, 'content' | 'stop_reason'>;

/** The JSON of a reply. The reply is not used when the model stopped early or refused. */
export function readReply(reply: Reply): unknown {
  if (reply.stop_reason === 'refusal') throw new AiError('refused');
  if (reply.stop_reason !== 'end_turn') throw new AiError('invalid');
  const text = reply.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AiError('invalid');
  }
}

/** Why a call failed, in the words of the page. */
export function reasonOf(e: unknown): AiError {
  if (e instanceof AiError) return e;
  if (e instanceof Anthropic.APIUserAbortError) return new AiError('stopped');
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return new AiError('key');
  if (e instanceof Anthropic.RateLimitError) return new AiError('limit');
  if (e instanceof Anthropic.APIConnectionError) return new AiError('network');
  // The service answers 400 when the account has no credit left. The message is not shown or saved.
  if (e instanceof Anthropic.BadRequestError && /credit/i.test(e.message)) return new AiError('credit');
  return new AiError('service');
}

export function anthropic(apiKey: string): Provider {
  // The owner types the key into this page for their own account. That is the case that this option exists for.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 3 });
  return {
    ...ANTHROPIC,
    async ask({ system, user, schema, maxTokens, signal }) {
      try {
        const reply = await client.beta.messages.create(
          {
            model: ANTHROPIC.model,
            max_tokens: maxTokens,
            system,
            messages: [{ role: 'user', content: user }],
            output_config: { effort: 'low', format: { type: 'json_schema', schema } },
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default'
          },
          { signal }
        );
        return readReply(reply);
      } catch (e) {
        throw reasonOf(e);
      }
    }
  };
}
