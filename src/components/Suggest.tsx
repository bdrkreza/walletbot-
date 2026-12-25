"use client";

/**
 * Names used before (shops, a business's customers), offered as chips under a field while it is
 * being typed in: tap one to fill it. The fields are one-line boxes (components/LineInput), which
 * the browser's own list (a datalist) can't serve. Shown while focus is in the box that holds the
 * field and these (`group` with focus-within), so they take no room otherwise; a tap keeps the
 * keyboard, since focus goes back to the field.
 */
export default function Suggest({
  options,
  value,
  onPick,
  label,
  field,
  className = "",
}: {
  options: string[];
  value: string;
  onPick: (name: string) => void;
  label: string;
  /** The field's id, to give it focus back after a pick. */
  field: string;
  className?: string;
}) {
  const typed = value.trim().toLowerCase();
  const shown = options.filter((o) => o.toLowerCase() !== typed && (!typed || o.toLowerCase().includes(typed))).slice(0, 8);
  if (!shown.length) return null;
  return (
    <div role="group" aria-label={label} data-no-swipe className={`no-scrollbar hidden gap-1.5 overflow-x-auto group-focus-within:flex ${className}`}>
      {shown.map((o) => (
        <button
          key={o}
          type="button"
          // Pressed, it doesn't take focus from the field, so the keyboard stays up.
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => {
            onPick(o);
            document.getElementById(field)?.focus();
          }}
          className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:border-emerald-400"
        >
          {o}
        </button>
      ))}
    </div>
  );
}
