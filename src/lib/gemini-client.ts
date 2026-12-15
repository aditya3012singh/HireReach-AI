import { GoogleGenAI } from '@google/genai';

/**
 * Ordered list of active Gemini models to try.
 * `gemini-2.5-flash` is no longer available to new API keys/users (returns 404),
 * so we prefer current Flash models and evergreen `-latest` aliases with automatic
 * fallback if a model is unavailable, deprecated, or rate-limited.
 */
const DEFAULT_GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-flash-latest',
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
];

function getCandidateModels(): string[] {
  const configured = process.env.GEMINI_MODEL?.trim();
  const list = configured
    ? [configured, ...DEFAULT_GEMINI_MODELS]
    : DEFAULT_GEMINI_MODELS;
  return Array.from(new Set(list));
}

function isApiKeyAuthError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('permission_denied')
  );
}

export async function generateGeminiJsonText(params: {
  apiKey: string;
  contents: string;
  systemInstruction: string;
  temperature?: number;
}): Promise<{ text: string; modelUsed: string }> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });
  const models = getCandidateModels();
  let lastError: unknown;

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          temperature: params.temperature ?? 0.4,
        },
      });

      const text = response.text?.trim() || '';
      if (!text) {
        lastError = new Error(`Model ${model} returned an empty response.`);
        continue;
      }

      return { text, modelUsed: model };
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (isApiKeyAuthError(msg)) {
        throw err;
      }
      console.warn(`Gemini model "${model}" failed (${msg.slice(0, 120)}); trying next candidate...`);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('All Gemini model candidates failed.');
}
