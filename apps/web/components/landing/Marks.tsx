/** A small arrow in a circle, the mark on every button that moves you on. */
export function ArrowDot({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <span className={`l-arrow l-arrow-${tone}`} aria-hidden>
      <svg viewBox="0 0 16 16" width="12" height="12">
        <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

/** The logo mark: a six-armed snowflake. */
export function Flake({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden className="l-flake">
      <g stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" fill="none">
        {[0, 60, 120].map((a) => (
          <g key={a} transform={`rotate(${a} 12 12)`}>
            <path d="M12 2.5v19" />
            <path d="M9.3 4.6 12 7l2.7-2.4M9.3 19.4 12 17l2.7 2.4" />
          </g>
        ))}
      </g>
    </svg>
  );
}
