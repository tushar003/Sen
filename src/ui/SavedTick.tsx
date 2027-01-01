/** The word shown under the tick: Spanish for "done". */
export const SAVED_WORD = 'Listo!';

/**
 * The big green tick shown for a moment after an entry is saved, with "Listo!" under it.
 * It sits over the screen without taking taps; screen readers hear `message` instead.
 */
export function SavedTick({ message }: { message: string }) {
  return (
    <>
      <div className="saved-tick" data-testid="saved-tick">
        <svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true" focusable="false">
          <circle className="saved-tick-circle" cx="60" cy="60" r="60" />
          <path className="saved-tick-check" d="M36 62l16 16 32-34" pathLength={1} />
        </svg>
        <span className="saved-tick-word" lang="es" aria-hidden="true">
          {SAVED_WORD}
        </span>
      </div>
      <span className="visually-hidden">{message}</span>
    </>
  );
}
