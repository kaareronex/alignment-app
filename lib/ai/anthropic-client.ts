import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { getAiProvider } from "./config";

/**
 * Shared Anthropic client setup. Together with the two model files this is
 * the only code in the app that knows which provider is in use.
 */
export function createAnthropicClient(options?: {
  maxRetries?: number;
  timeoutMs?: number;
}): Anthropic {
  getAiProvider(); // throws on an unsupported AI_PROVIDER
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set.");
  }
  return new Anthropic({
    apiKey,
    maxRetries: options?.maxRetries,
    timeout: options?.timeoutMs,
  });
}

/** Observability for one provider call. Never contains prompt text or keys. */
export type AiCallMeta = {
  model: string;
  latencyMs: number;
  /** Provider requests made for this turn (2 when the no-question retry fired). */
  attempts: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** anthropic-ratelimit-* and retry-after response headers of the last request. */
  rateLimit: Record<string, string>;
};

export function buildCallMeta(
  model: string,
  startedAt: number,
  usage: Anthropic.Usage,
  http: Response
): AiCallMeta {
  const rateLimit: Record<string, string> = {};
  http.headers.forEach((value, key) => {
    if (key.startsWith("anthropic-ratelimit-") || key === "retry-after") {
      rateLimit[key] = value;
    }
  });
  return {
    model,
    latencyMs: Date.now() - startedAt,
    attempts: 1,
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
    rateLimit,
  };
}
