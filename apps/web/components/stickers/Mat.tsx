import type { ReactNode } from "react";

/**
 * A self-healing cutting mat: a fine grid, heavier lines every five squares,
 * and numbered rulers along the top and left edges. The hero and the closing
 * waitlist sit on it, like a sheet of stickers waiting to be cut.
 */
export function Mat({ children, print, className = "", id }: { children: ReactNode; print: string; className?: string; id?: string }) {
  return (
    <div className={`s-mat ${className}`} id={id}>
      <div className="s-ruler s-ruler-x" aria-hidden>
        {Array.from({ length: 48 }, (_, i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
      <div className="s-ruler s-ruler-y" aria-hidden>
        {Array.from({ length: 40 }, (_, i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
      {children}
      <p className="s-mat-print" aria-hidden>
        {print}
      </p>
    </div>
  );
}
