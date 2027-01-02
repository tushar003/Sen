/** What a typed message to Sen is: a hello, a question (not answered yet), or a list of spends. */
export type MessageKind = 'greeting' | 'question' | 'list';

const GREETING = /^(?:hi+|hello+|hey+|help|namaste|hii+)\s*[!.]*$/i;
const QUESTION_START = /^(?:what|which|how|when|where)\b/i;

export function classifyMessage(text: string): MessageKind {
  const t = text.trim();
  if (GREETING.test(t)) return 'greeting';
  if (t.endsWith('?') || QUESTION_START.test(t)) return 'question';
  return 'list';
}
