import { useSyncExternalStore } from 'react';
import type { CardDefaults, CardRow } from '../domain/botCard';
import type { Entry, ISODate, Paise } from '../domain/types';

/**
 * Sen's chat, kept on this phone only (localStorage `sen.chat.v1`): the last 50
 * messages and any unsaved card. Never pictures: a screenshot's thumbnail lives
 * in memory for this visit only.
 */

export const CHAT_KEY = 'sen.chat.v1';
export const MAX_MESSAGES = 50;
/** Set once this phone agreed to send screenshots to OpenAI (C1). */
export const CONSENT_KEY = 'sen.aiConsent';
/** Screenshots sent today on this phone: `{ day, n }`. */
export const COUNT_KEY = 'sen.aiCount';
export const MAX_SCREENSHOTS_PER_DAY = 20;

export interface Card {
  source: 'text' | 'screenshot';
  /** What the user typed, put back in the composer after Undo. */
  text?: string;
  defaults: CardDefaults;
  rows: CardRow[];
  status: 'open' | 'saved' | 'undone';
  /** Set by Save: exactly what was saved, so Undo can check nothing changed since. */
  saved?: { entries: Entry[]; total: Paise };
}

export type ChatMessage =
  | { id: string; from: 'me'; type: 'text'; text: string }
  | { id: string; from: 'me'; type: 'image'; failed?: boolean }
  | { id: string; from: 'sen'; type: 'welcome' }
  | {
      id: string;
      from: 'sen';
      type: 'text';
      text: string;
      /** Part of `text` that links somewhere, e.g. "Month tab" → /month. */
      link?: { text: string; to: string };
      /** A button that puts text in the composer, e.g. [Add an amount]. */
      fill?: { label: string; text: string };
      /** [Try again] / [Retry] reads this screenshot again (only while its picture is still in memory). */
      retryImage?: string;
    }
  | { id: string; from: 'sen'; type: 'card'; card: Card };

export type CardMessage = Extract<ChatMessage, { type: 'card' }>;

export interface Chat {
  v: 1;
  /** The first-visit welcome has been shown on this phone. */
  welcomed: boolean;
  messages: ChatMessage[];
}

const EMPTY: Chat = { v: 1, welcomed: false, messages: [] };

let cache: { raw: string | null; chat: Chat } = { raw: null, chat: EMPTY };
const listeners = new Set<() => void>();

function parse(raw: string | null): Chat {
  if (!raw) return EMPTY;
  try {
    const c = JSON.parse(raw) as Partial<Chat>;
    if (c.v !== 1 || !Array.isArray(c.messages)) return EMPTY;
    return { v: 1, welcomed: Boolean(c.welcomed), messages: c.messages };
  } catch {
    return EMPTY;
  }
}

export function readChat(): Chat {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(CHAT_KEY);
  } catch {
    // Storage blocked: the chat lives for this visit only.
    return cache.chat;
  }
  if (raw !== cache.raw) cache = { raw, chat: parse(raw) };
  return cache.chat;
}

/** What is kept: the last 50 messages, plus any older card that isn't saved yet. */
export function trimChat(chat: Chat): Chat {
  const { messages } = chat;
  if (messages.length <= MAX_MESSAGES) return chat;
  const cut = messages.length - MAX_MESSAGES;
  const older = messages.slice(0, cut).filter((m) => m.type === 'card' && m.card.status === 'open');
  return { ...chat, messages: [...older, ...messages.slice(cut)] };
}

export function writeChat(chat: Chat): void {
  const next = trimChat(chat);
  const raw = JSON.stringify(next);
  cache = { raw, chat: next };
  try {
    localStorage.setItem(CHAT_KEY, raw);
  } catch {
    // Full or blocked: keep it in memory.
  }
  listeners.forEach((l) => l());
}

export function updateChat(f: (chat: Chat) => Chat): void {
  writeChat(f(readChat()));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === CHAT_KEY && listener();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useChat(): Chat {
  return useSyncExternalStore(subscribe, readChat, readChat);
}

/** How many unsaved cards there are (the tab's dot). */
export const openCards = (chat: Chat) => chat.messages.filter((m) => m.type === 'card' && m.card.status === 'open').length;

// ---------- screenshots: thumbnails in memory, consent and the daily count on this phone ----------

const pictures = new Map<string, string>();
export const rememberPicture = (id: string, dataUrl: string) => pictures.set(id, dataUrl);
export const pictureFor = (id: string) => pictures.get(id);

export function hasConsent(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === '1';
  } catch {
    return false;
  }
}

export function giveConsent(): void {
  try {
    localStorage.setItem(CONSENT_KEY, '1');
  } catch {
    // Asked again next time.
  }
}

/** Screenshots already sent today (IST), on this phone. */
export function screenshotsToday(today: ISODate): number {
  try {
    const c = JSON.parse(localStorage.getItem(COUNT_KEY) ?? 'null') as { day?: string; n?: number } | null;
    return c && c.day === today && typeof c.n === 'number' ? c.n : 0;
  } catch {
    return 0;
  }
}

export function countScreenshot(today: ISODate): void {
  try {
    localStorage.setItem(COUNT_KEY, JSON.stringify({ day: today, n: screenshotsToday(today) + 1 }));
  } catch {
    // Not counted; the OpenAI budget is the backstop.
  }
}

/** Give back a count for a read that failed on OpenAI's side (an `error`): it shouldn't use up the day's limit. */
export function uncountScreenshot(today: ISODate): void {
  try {
    const n = screenshotsToday(today);
    localStorage.setItem(COUNT_KEY, JSON.stringify({ day: today, n: Math.max(0, n - 1) }));
  } catch {
    // Nothing to give back.
  }
}
