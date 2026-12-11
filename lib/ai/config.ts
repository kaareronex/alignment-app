import "server-only";

/**
 * Single source of truth for which provider and which models the app uses.
 * The only place a model ID string literal is allowed to live (the two
 * defaults below); everything else reads these functions. Read lazily, on
 * every call, so a changed environment variable takes effect without code
 * changes and test scripts can switch models per run.
 *
 *   AI_PROVIDER         "anthropic" (default). The only supported value - see
 *                       docs/ARCHITECTURE.md for why the OpenAI path was removed.
 *   AI_INTERVIEW_MODEL  model for the live interview turns
 *   AI_SYNTHESIS_MODEL  model for the once-per-project synthesis
 */
export const DEFAULT_INTERVIEW_MODEL = "claude-sonnet-5-5";
export const DEFAULT_SYNTHESIS_MODEL = "claude-opus-5-5";

export type AiProvider = "anthropic";

export function getAiProvider(): AiProvider {
  const raw = (process.env.AI_PROVIDER ?? "").trim().toLowerCase();
  if (raw === "" || raw === "anthropic") return "anthropic";
  throw new Error(
    `AI_PROVIDER is set to "${raw}", but only "anthropic" is supported. Unset it or set it to "anthropic".`
  );
}

function modelFromEnv(name: string, fallback: string): string {
  const value = process.env[name]?.trim();
  return value ? value : fallback;
}

export function getInterviewModel(): string {
  return modelFromEnv("AI_INTERVIEW_MODEL", DEFAULT_INTERVIEW_MODEL);
}

export function getSynthesisModel(): string {
  return modelFromEnv("AI_SYNTHESIS_MODEL", DEFAULT_SYNTHESIS_MODEL);
}
