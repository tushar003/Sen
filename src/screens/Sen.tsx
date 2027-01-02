import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { pictureToDataUrl } from '../bot/attach';
import {
  countScreenshot,
  giveConsent,
  hasConsent,
  MAX_SCREENSHOTS_PER_DAY,
  pictureFor,
  rememberPicture,
  screenshotsToday,
  uncountScreenshot,
  updateChat,
  useChat,
  type Card,
  type ChatMessage,
} from '../bot/chat';
import { ConsentSheet } from '../bot/ConsentSheet';
import { ProposalCard } from '../bot/ProposalCard';
import { buildRows, cardEntries, cardTotal, markDuplicates, rememberedLine, type CardDefaults, type CardRow } from '../domain/botCard';
import { categoriseRow } from '../domain/botCategory';
import { parseSpendList } from '../domain/botParse';
import { classifyMessage } from '../domain/botRoute';
import { HouseholdError, newId } from '../domain/household';
import { formatINR } from '../domain/money';
import type { ReadResult } from '../domain/receiptRead';
import { useHousehold } from '../state/appContext';
import { categoryName, memberName } from '../ui/helpers';
import { COPY, EXAMPLES, READ_TIMEOUT_MS, SLOW_READ_MS } from '../bot/copy';
import { MoreIcon, PictureIcon, SendIcon } from '../ui/icons';

class ReadTimeout extends Error {}

const sen = (text: string, extra: Partial<Extract<ChatMessage, { from: 'sen'; type: 'text' }>> = {}): ChatMessage => ({
  id: newId(),
  from: 'sen',
  type: 'text',
  text,
  ...extra,
});

const add = (...messages: ChatMessage[]) => updateChat((c) => ({ ...c, messages: [...c.messages, ...messages] }));

const setMessage = (id: string, f: (m: ChatMessage) => ChatMessage) =>
  updateChat((c) => ({ ...c, messages: c.messages.map((m) => (m.id === id ? f(m) : m)) }));

const setCard = (id: string, f: (card: Card) => Card) => setMessage(id, (m) => (m.type === 'card' ? { ...m, card: f(m.card) } : m));

/** /sen: the chat where Sen turns typed lists and payment screenshots into spends to confirm. */
export function Sen() {
  const { state, today, actions } = useHousehold();
  const chat = useChat();
  const h = state.household;
  const todayDate = today();
  const [text, setText] = useState('');
  const [reading, setReading] = useState<null | 'reading' | 'slow'>(null);
  const [screenshots, setScreenshots] = useState<boolean | null>(null);
  const [consentFor, setConsentFor] = useState<string | null>(null);
  const [busyCard, setBusyCard] = useState<string | null>(null);
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({});
  const [menuOpen, setMenuOpen] = useState(false);
  // A card just saved: its summary takes focus once it has rendered.
  const focusSaved = useRef<string | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const shown = useRef(chat.messages.length);

  // First visit on this phone: the welcome. Later, an empty log shows W4 instead.
  useEffect(() => {
    updateChat((c) => (c.welcomed ? c : { ...c, welcomed: true, messages: [...c.messages, { id: newId(), from: 'sen', type: 'welcome' }] }));
  }, []);

  useEffect(() => {
    let alive = true;
    void actions.botStatus().then((s) => alive && setScreenshots(s.screenshots));
    return () => {
      alive = false;
    };
  }, [actions]);

  // Keyboard: keep the composer above it (iOS ignores interactive-widget, so measure), and hide the tab bar while typing.
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const onResize = () => {
      if (!vv) return;
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      root.style.setProperty('--kb', `${Math.round(kb)}px`);
    };
    vv?.addEventListener('resize', onResize);
    vv?.addEventListener('scroll', onResize);
    return () => {
      vv?.removeEventListener('resize', onResize);
      vv?.removeEventListener('scroll', onResize);
      root.style.removeProperty('--kb');
      root.classList.remove('sen-typing');
    };
  }, []);

  // New messages: bring the first new reply from Sen to the top of the log (a card's first row, not its end).
  useLayoutEffect(() => {
    const log = logRef.current;
    if (!log) return;
    const before = shown.current;
    shown.current = chat.messages.length;
    const fresh = chat.messages.slice(before);
    const target = fresh.find((m) => m.from === 'sen') ?? fresh[fresh.length - 1];
    const el = target ? log.querySelector<HTMLElement>(`[data-msg="${target.id}"]`) : null;
    if (el && fresh.length > 0 && el.offsetTop > 0) log.scrollTop = el.offsetTop - 8;
    else log.scrollTop = log.scrollHeight;
  }, [chat.messages]);

  useEffect(() => {
    if (reading && logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [reading]);

  useEffect(() => {
    if (!focusSaved.current) return;
    const el = document.querySelector<HTMLElement>(`[data-msg="${focusSaved.current}"] [data-testid="saved-card"]`);
    if (!el) return;
    el.focus();
    focusSaved.current = null;
  }, [chat.messages]);

  const grow = () => {
    const t = textRef.current;
    if (!t) return;
    t.style.height = 'auto';
    const line = parseFloat(getComputedStyle(t).lineHeight) || 24;
    t.style.height = `${Math.min(t.scrollHeight, line * 6 + 20)}px`;
  };
  useEffect(grow, [text]);

  const fill = (value: string) => {
    setText(value);
    textRef.current?.focus();
  };

  // ---------- typed messages ----------

  const send = () => {
    const t = text.trim();
    if (!t) return;
    setText('');
    textRef.current?.blur();
    const me: ChatMessage = { id: newId(), from: 'me', type: 'text', text: t };
    const kind = classifyMessage(t);
    if (kind === 'greeting') return add(me, sen(COPY.W4));
    if (kind === 'question') return add(me, sen(COPY.Q0, { link: { text: 'Month tab', to: '/month' } }));

    const parsed = parseSpendList(t, todayDate);
    if (parsed.tooMany) return add(me, sen(COPY.E11));
    if (parsed.rows.length === 0) return add(me, sen(COPY.E10));
    const defaults: CardDefaults = { date: parsed.date ?? todayDate, mode: state.lastMode, by: state.me };
    const rows = buildRows(parsed.rows, state, defaults, newId);
    const amber = rows.some((r) => r.guessed || r.amount === null || r.amountCheck);
    const skipped = rows.filter((r) => r.dup).length;
    add(
      me,
      sen(skipped > 0 ? COPY.P7(rows.length, skipped) : amber ? COPY.P2(rows.length) : COPY.P1(rows.length)),
      { id: newId(), from: 'sen', type: 'card', card: { source: 'text', text: t, defaults, rows, status: 'open' } },
      ...parsed.unread.map((line) => sen(COPY.P5(line), { fill: { label: 'Add an amount', text: `${line} ` } })),
    );
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    // Enter is a new line (lists!). On a computer, Ctrl/⌘+Enter sends.
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      send();
    }
  };

  // ---------- cards ----------

  const changeCard = (id: string, next: Card) => {
    const before = chat.messages.find((m) => m.id === id);
    const hadRows = before?.type === 'card' && before.card.rows.some((r) => !r.removed);
    setCard(id, () => next);
    setCardErrors((e) => ({ ...e, [id]: '' }));
    if (hadRows && next.rows.every((r) => r.removed)) add(sen(COPY.X2));
  };

  const save = async (id: string) => {
    const msg = chat.messages.find((m) => m.id === id);
    if (msg?.type !== 'card' || busyCard) return;
    const card = msg.card;
    let n = 0;
    const out = cardEntries(card.rows, card.defaults, state, todayDate, () => ({ id: newId(), createdAt: Date.now() + n++ }));
    if (!out.ok) return setCardErrors((e) => ({ ...e, [id]: out.error }));
    setBusyCard(id);
    try {
      await actions.saveEntries(out.entries);
    } catch (e) {
      setCardErrors((x) => ({ ...x, [id]: e instanceof HouseholdError ? `${e.message} Nothing was saved.` : COPY.E2 }));
      setBusyCard(null);
      return;
    }
    const total = cardTotal(card.rows);
    actions.showSaved(COPY.S1(out.entries.length, formatINR(total)));
    const learned = rememberedLine(card.rows, (c) => categoryName(h, c));
    updateChat((c) => ({
      ...c,
      messages: [
        ...c.messages.map((m) => (m.id === id && m.type === 'card' ? { ...m, card: { ...m.card, status: 'saved' as const, saved: { entries: out.entries, total } } } : m)),
        ...(learned ? [sen(learned)] : []),
      ],
    }));
    focusSaved.current = id;
    setBusyCard(null);
  };

  const undo = async (id: string) => {
    const msg = chat.messages.find((m) => m.id === id);
    if (msg?.type !== 'card' || !msg.card.saved || busyCard) return;
    setBusyCard(id);
    try {
      for (const e of msg.card.saved.entries) await actions.deleteEntry(e.id);
    } catch {
      setCardErrors((x) => ({ ...x, [id]: COPY.UNDO_FAILED }));
      setBusyCard(null);
      return;
    }
    setCard(id, (c) => ({ ...c, status: 'undone' }));
    add(sen(COPY.U1));
    setBusyCard(null);
    if (msg.card.text) fill(msg.card.text);
  };

  const makeCategory = async (id: string, name: string) => {
    let catId: string;
    try {
      catId = await actions.addCategory(name);
    } catch (e) {
      setCardErrors((x) => ({ ...x, [id]: e instanceof Error ? e.message : String(e) }));
      return;
    }
    updateChat((c) => {
      const i = c.messages.findIndex((m) => m.id === id);
      const messages = c.messages.map((m) =>
        m.id === id && m.type === 'card'
          ? {
              ...m,
              card: {
                ...m.card,
                rows: m.card.rows.map((r): CardRow =>
                  r.suggestNew?.name === name && r.cat === r.proposedCat ? { ...r, cat: catId, guessed: false } : r,
                ),
              },
            }
          : m,
      );
      // S4 goes just above the card it came from.
      messages.splice(i < 0 ? messages.length : i, 0, sen(COPY.S4(name)));
      return { ...c, messages };
    });
  };

  // ---------- screenshots ----------

  const attach = async () => {
    let on = screenshots;
    if (on === null) {
      on = (await actions.botStatus()).screenshots;
      setScreenshots(on);
    }
    if (!on) return add(sen(COPY.E7));
    fileRef.current?.click();
  };

  const onFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = '';
    if (!file) return;
    let picture: string;
    try {
      picture = await pictureToDataUrl(file);
    } catch (e) {
      return add(sen(e instanceof Error ? e.message : COPY.E3));
    }
    if (!hasConsent()) return setConsentFor(picture);
    void readPicture(picture);
  };

  const readPicture = async (picture: string, retryOf?: string) => {
    if (reading) return;
    if (screenshotsToday(todayDate) >= MAX_SCREENSHOTS_PER_DAY) return add(sen(COPY.E8));
    countScreenshot(todayDate);
    const msgId = retryOf ?? newId();
    rememberPicture(msgId, picture);
    if (retryOf) setMessage(retryOf, (m) => (m.type === 'image' ? { ...m, failed: false } : m));
    else add({ id: msgId, from: 'me', type: 'image' });

    setReading('reading');
    const slow = setTimeout(() => setReading((r) => (r ? 'slow' : r)), SLOW_READ_MS);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let result: ReadResult;
    try {
      result = await Promise.race([
        actions.readScreenshot(picture),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new ReadTimeout()), READ_TIMEOUT_MS);
        }),
      ]);
    } catch (e) {
      if (e instanceof ReadTimeout) add(sen(COPY.E9, { retryImage: msgId }));
      else {
        setMessage(msgId, (m) => (m.type === 'image' ? { ...m, failed: true } : m));
        add(sen(COPY.E1));
      }
      return;
    } finally {
      clearTimeout(slow);
      clearTimeout(timer);
      setReading(null);
    }
    showResult(result, msgId);
  };

  const showResult = (r: ReadResult, msgId: string) => {
    switch (r.kind) {
      case 'payment':
      case 'no_amount': {
        const defaults: CardDefaults = { date: todayDate, mode: state.lastMode, by: state.me };
        const c = categoriseRow(r.payee, state.entries, h);
        const row: CardRow = {
          id: newId(),
          line: r.payee,
          note: r.payee,
          amount: r.kind === 'payment' ? r.amount : null,
          ...(r.kind === 'payment' && r.amountCheck ? { amountCheck: true } : {}),
          cat: c.cat,
          guessed: c.guessed,
          proposedCat: c.cat,
          ...(c.suggestNew ? { suggestNew: c.suggestNew } : {}),
          date: r.date,
          mode: r.mode,
          ...(r.dateCheck ? { dateCheck: true } : {}),
          ...(r.modeCheck ? { modeCheck: true } : {}),
        };
        const card: Card = { source: 'screenshot', defaults, rows: markDuplicates([row], state.entries, defaults), status: 'open' };
        return add(sen(r.kind === 'payment' ? COPY.P3(r.payee) : COPY.E6), { id: newId(), from: 'sen', type: 'card', card });
      }
      case 'failed':
        return add(sen(COPY.E4('Failed')));
      case 'pending':
        return add(sen(COPY.E4('Pending')));
      case 'received':
        return add(sen(COPY.E5));
      case 'multiple':
        return add(sen(COPY.E12));
      case 'error':
        // OpenAI failed, not the picture: say so, offer Try again, and don't use up one of today's reads.
        uncountScreenshot(todayDate);
        return add(sen(COPY.E13, { retryImage: msgId }));
      case 'unavailable':
        setScreenshots(false);
        return add(sen(COPY.E7));
      default:
        return add(sen(COPY.E3));
    }
  };

  // ---------- render ----------

  const latestSavedId = [...chat.messages].reverse().find((m) => m.type === 'card' && m.card.status === 'saved')?.id;
  const myName = memberName(h, state.me);

  const renderMessage = (m: ChatMessage, i: number) => {
    const prev = chat.messages[i - 1];
    const firstOfSen = m.from === 'sen' && prev?.from !== 'sen';
    if (m.from === 'me') {
      if (m.type === 'image') {
        const picture = pictureFor(m.id);
        return (
          <div key={m.id} data-msg={m.id} className="msg me">
            <div className="bubble me-bubble picture-bubble">
              {picture ? <img src={picture} alt="Your screenshot" className="thumb" /> : <span>Screenshot</span>}
              {m.failed && (
                <span className="small not-sent">
                  Not sent ·{' '}
                  {picture && (
                    <button type="button" className="link inline" onClick={() => void readPicture(picture, m.id)}>
                      Retry
                    </button>
                  )}
                </span>
              )}
            </div>
          </div>
        );
      }
      return (
        <div key={m.id} data-msg={m.id} className="msg me">
          <div className="bubble me-bubble">{m.text}</div>
        </div>
      );
    }
    const avatar = (
      <span className={`sen-av${firstOfSen ? '' : ' hidden-av'}`} aria-hidden="true">
        S
      </span>
    );
    if (m.type === 'card') {
      return (
        <div key={m.id} data-msg={m.id} className="msg sen card-msg">
          {avatar}
          <div className="grow">
            <ProposalCard
              card={m.card}
              latestSaved={m.id === latestSavedId}
              busy={busyCard === m.id}
              error={cardErrors[m.id] ?? ''}
              onChange={(next) => changeCard(m.id, next)}
              onSave={() => void save(m.id)}
              onUndo={() => void undo(m.id)}
              onMakeCategory={(name) => makeCategory(m.id, name)}
            />
          </div>
        </div>
      );
    }
    if (m.type === 'welcome') {
      return (
        <div key={m.id} data-msg={m.id} className="msg sen">
          {avatar}
          <div className="sen-stack">
            <div className="bubble sen-bubble">{COPY.W1(myName)}</div>
            <div className="bubble sen-bubble">
              {COPY.W2}
              <div className="examples">
                {EXAMPLES.map((x) => (
                  <button key={x} type="button" className="chip" onClick={() => fill(x)}>
                    {x}
                  </button>
                ))}
                <button type="button" className="chip" onClick={() => void attach()}>
                  <span aria-hidden="true">📷 </span>Send a payment screenshot
                </button>
              </div>
            </div>
            <p className="muted small w3">{COPY.W3}</p>
          </div>
        </div>
      );
    }
    let body: ReactNode = m.text;
    if (m.link && m.text.includes(m.link.text)) {
      const [a, b] = m.text.split(m.link.text);
      body = (
        <>
          {a}
          <Link to={m.link.to}>{m.link.text}</Link>
          {b}
        </>
      );
    }
    const retry = m.retryImage ? pictureFor(m.retryImage) : undefined;
    return (
      <div key={m.id} data-msg={m.id} className="msg sen">
        {avatar}
        <div className="bubble sen-bubble">
          {body}
          {m.fill && (
            <button type="button" className="chip bubble-action" onClick={() => fill(m.fill!.text)}>
              {m.fill.label}
            </button>
          )}
          {retry && (
            <button type="button" className="chip bubble-action" onClick={() => void readPicture(retry, m.retryImage)}>
              Try again
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <main className="chat">
      <header className="chat-head">
        <div className="grow">
          <h1>Sen</h1>
          <p className="muted subtitle">Type what you spent, or send a payment screenshot.</p>
        </div>
        <div className="menu-wrap">
          <button type="button" className="icon" aria-label="More" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
            <MoreIcon />
          </button>
          {menuOpen && (
            <div className="menu-pop">
              <button
                type="button"
                className="link"
                onClick={() => {
                  updateChat((c) => ({ ...c, messages: [] }));
                  setMenuOpen(false);
                }}
              >
                Clear chat
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="chat-log" ref={logRef} role="log" aria-live="polite" aria-label="Chat with Sen">
        {chat.messages.length === 0 && chat.welcomed && (
          <div className="msg sen">
            <span className="sen-av" aria-hidden="true">
              S
            </span>
            <div className="bubble sen-bubble">{COPY.W4}</div>
          </div>
        )}
        {chat.messages.map(renderMessage)}
        {reading && (
          <div className="msg sen" data-testid="reading">
            <span className="sen-av" aria-hidden="true">
              S
            </span>
            <div className="bubble sen-bubble reading">
              <span className="dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              {reading === 'slow' ? COPY.R2 : COPY.R1}
            </div>
          </div>
        )}
      </div>

      <div className="composer">
        <button type="button" className="icon attach" aria-label="Send a screenshot" onClick={() => void attach()} disabled={reading !== null}>
          <PictureIcon />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          data-testid="screenshot-input"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        <textarea
          ref={textRef}
          className="composer-text"
          rows={1}
          value={text}
          placeholder="Type spends, one per line"
          aria-label="Message to Sen"
          enterKeyHint="enter"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => document.documentElement.classList.add('sen-typing')}
          onBlur={() => document.documentElement.classList.remove('sen-typing')}
        />
        <button
          type="button"
          className="send"
          aria-label="Send"
          disabled={!text.trim()}
          // Keep the keyboard's focus until send() blurs on purpose.
          onMouseDown={(e) => e.preventDefault()}
          onClick={send}
        >
          <SendIcon />
        </button>
      </div>

      {consentFor && (
        <ConsentSheet
          picture={consentFor}
          onCancel={() => setConsentFor(null)}
          onSend={() => {
            giveConsent();
            const picture = consentFor;
            setConsentFor(null);
            void readPicture(picture);
          }}
        />
      )}
    </main>
  );
}
