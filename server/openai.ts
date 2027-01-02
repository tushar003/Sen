/**
 * Reading a payment screenshot with OpenAI's Responses API, over plain fetch
 * (no SDK). The model only transcribes what is printed into a strict JSON
 * schema; server/api.ts turns that into paise with src/domain/receiptRead.ts.
 *
 * Request shape, from OpenAI's docs (checked 2 Jan 2027):
 * - image input: https://developers.openai.com/api/docs/guides/images-vision
 *   (`{ type: "input_image", image_url: "data:image/jpeg;base64,…", detail }`)
 * - structured output: https://developers.openai.com/api/docs/guides/structured-outputs
 *   (`text: { format: { type: "json_schema", name, strict: true, schema } }`; the
 *   answer is the `output_text` part of the `message` output item; a `refusal`
 *   part or `status: "incomplete"` means no usable answer)
 * - `store: false`: https://developers.openai.com/api/docs/guides/your-data
 *
 * Never logs or returns the image or the model's text.
 */

export interface AiConfig {
  key: string;
  model: string;
  /** e.g. https://api.openai.com/v1 (tests point this at a fake server). */
  baseUrl: string;
  fetch: typeof fetch;
  /** Give up on OpenAI after this long. */
  timeoutMs?: number;
}

/**
 * Default model: GPT-6.1 Terra, which OpenAI's models page describes as "a fast,
 * efficient model for visual reasoning" ($1 / $5 per million tokens). Reading one
 * receipt is visual transcription, not deep reasoning, so the flagship is not
 * needed; set OPENAI_MODEL to change it (e.g. gpt-6-luna to spend less).
 */
export const DEFAULT_OPENAI_MODEL = 'gpt-6.1-terra';
export const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1';
/**
 * Netlify's synchronous functions may run 60 s (docs.netlify.com/build/functions/configuration);
 * the phone gives up at 20 s, so the server stops waiting a little before that.
 */
export const OPENAI_TIMEOUT_MS = 18_000;

/**
 * Screenshot reading is on when OPENAI_API_KEY is set and SEN_AI_OFF isn't "1".
 * OPENAI_MODEL and OPENAI_BASE_URL are optional. On Netlify they are site
 * environment variables (scope: Functions), never in a file in the repo.
 */
export function aiConfigFromEnv(
  env: Record<string, string | undefined>,
  fetchFn: typeof fetch = (...args) => fetch(...args),
): AiConfig | undefined {
  const key = env.OPENAI_API_KEY?.trim();
  if (!key || env.SEN_AI_OFF?.trim() === '1') return undefined;
  return {
    key,
    model: env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL,
    baseUrl: env.OPENAI_BASE_URL?.trim() || DEFAULT_OPENAI_BASE_URL,
    fetch: fetchFn,
  };
}

/** Why a read failed, for the log: a status code or a word, never content. */
export class ReadFailed extends Error {
  constructor(readonly reason: string) {
    super(`OpenAI read failed: ${reason}`);
    this.name = 'ReadFailed';
  }

  /** OpenAI couldn't be used (an HTTP error status, the network, or our timeout), as opposed to an unusable answer. */
  get isServiceFailure(): boolean {
    return this.reason === 'timeout' || this.reason === 'network' || this.reason.startsWith('status ');
  }
}

export const RECEIPT_PROMPT = [
  'This is a screenshot a person in India took of a payment screen (a UPI app, a card slip or a bank app).',
  'Copy what is printed into the JSON fields. Do not guess or calculate anything.',
  'status: "success" if it says the payment was paid or successful; "failed" or "pending" if it says so;',
  '"not_a_payment" if the picture is not a payment screen.',
  'direction: "paid" if money was paid or sent, "received" if money was received, otherwise "unknown".',
  'paymentCount: how many separate payments the screen lists (1 for a single receipt).',
  'amountDigits: the paid amount exactly as printed in digits, e.g. "₹1,250.50", or null.',
  'amountWords: the amount in words exactly as printed, or null if it is not written in words.',
  'amountCount: how many different rupee amounts are shown for this payment.',
  'payee: who was paid, as printed (the business or person), or null.',
  'upiId: the payee UPI id if printed, or null.',
  'dateText: the date (and time) as printed, or null.',
  'method: "upi", "card" or "bank" if the screen shows it, otherwise "unknown".',
  'Never include the payer’s name, account or card numbers, or reference numbers in any field.',
].join('\n');

const nullable = (type: string) => ({ type: [type, 'null'] });

/** Strict JSON schema: every field required, no extra fields (as strict mode asks). */
export const RECEIPT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'status', 'direction', 'paymentCount', 'amountDigits', 'amountWords', 'amountCount', 'payee', 'upiId', 'dateText', 'method',
  ],
  properties: {
    status: { type: 'string', enum: ['success', 'failed', 'pending', 'not_a_payment'] },
    direction: { type: 'string', enum: ['paid', 'received', 'unknown'] },
    paymentCount: { type: 'integer' },
    amountDigits: nullable('string'),
    amountWords: nullable('string'),
    amountCount: { type: 'integer' },
    payee: nullable('string'),
    upiId: nullable('string'),
    dateText: nullable('string'),
    method: { type: 'string', enum: ['upi', 'card', 'bank', 'unknown'] },
  },
} as const;

/** The body sent to POST {baseUrl}/responses. */
export function receiptRequestBody(model: string, image: string) {
  return {
    model,
    store: false,
    input: [
      {
        role: 'user',
        content: [
          { type: 'input_text', text: RECEIPT_PROMPT },
          { type: 'input_image', image_url: image, detail: 'high' },
        ],
      },
    ],
    text: { format: { type: 'json_schema', name: 'payment_screenshot', strict: true, schema: RECEIPT_SCHEMA } },
  };
}

interface ResponsesOutput {
  status?: string;
  output_text?: unknown;
  output?: { type?: string; content?: { type?: string; text?: unknown; refusal?: unknown }[] }[];
}

/** The model's JSON answer, parsed. Throws ReadFailed for anything else. */
export async function readReceipt(ai: AiConfig, image: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ai.timeoutMs ?? OPENAI_TIMEOUT_MS);
  let res: Response;
  try {
    res = await ai.fetch(`${ai.baseUrl.replace(/\/+$/, '')}/responses`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${ai.key}` },
      body: JSON.stringify(receiptRequestBody(ai.model, image)),
      signal: controller.signal,
    });
  } catch {
    throw new ReadFailed(controller.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new ReadFailed(`status ${res.status}`);
  let body: ResponsesOutput;
  try {
    body = (await res.json()) as ResponsesOutput;
  } catch {
    throw new ReadFailed('not json');
  }
  if (body.status && body.status !== 'completed') throw new ReadFailed(`response ${body.status}`);
  const parts = (body.output ?? []).filter((o) => o.type === 'message').flatMap((o) => o.content ?? []);
  if (parts.some((p) => p.type === 'refusal')) throw new ReadFailed('refusal');
  const out = parts.find((p) => p.type === 'output_text')?.text ?? body.output_text;
  if (typeof out !== 'string') throw new ReadFailed('no output');
  try {
    return JSON.parse(out) as unknown;
  } catch {
    throw new ReadFailed('bad json');
  }
}
