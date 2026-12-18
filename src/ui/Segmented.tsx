/** A row of toggle buttons where exactly one is chosen (iOS-style segmented control). */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  variant = 'seg',
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  variant?: 'seg' | 'chips';
}) {
  return (
    <div className={variant} role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          className={variant === 'chips' ? 'chip' : undefined}
          aria-pressed={v === value}
          onClick={() => onChange(v)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
