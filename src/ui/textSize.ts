/** Normal or Large text, kept per phone. Large zooms the whole app by 1.2 (see index.css). */
export type TextSize = 'normal' | 'large';

export const TEXT_SIZE_KEY = 'sen.textSize';

export function readTextSize(): TextSize {
  try {
    return localStorage.getItem(TEXT_SIZE_KEY) === 'large' ? 'large' : 'normal';
  } catch {
    return 'normal';
  }
}

/** Set `data-text` on <html>, and remember the choice when `save` is true. */
export function applyTextSize(size: TextSize, save = false): void {
  if (size === 'large') document.documentElement.dataset.text = 'large';
  else delete document.documentElement.dataset.text;
  if (!save) return;
  try {
    localStorage.setItem(TEXT_SIZE_KEY, size);
  } catch {
    // Private mode: it applies now, just isn't remembered.
  }
}
