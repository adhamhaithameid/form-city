/** What a model service must do for us: take a question with a JSON schema, and give back JSON. */
export interface Ask {
  system: string;
  user: string;
  /** JSON schema of the reply. The caller still checks the reply: a schema is a request, not a promise. */
  schema: Record<string, unknown>;
  maxTokens: number;
  signal?: AbortSignal;
}
export interface Provider {
  /** Saved with the themes, so that a reader knows what made them. */
  readonly model: string;
  /** The name of the company and the host, for the consent text. */
  readonly company: string;
  readonly host: string;
  /** US dollars for one million tokens. */
  readonly price: { input: number; output: number };
  ask(request: Ask): Promise<unknown>;
}

export type AiReason = 'key' | 'limit' | 'credit' | 'network' | 'refused' | 'invalid' | 'stopped' | 'service';
/** A failure with a reason that the page can explain. It never holds an answer or a key. */
export class AiError extends Error {
  readonly reason: AiReason;
  constructor(reason: AiReason) {
    super(reason);
    this.name = 'AiError';
    this.reason = reason;
  }
}
