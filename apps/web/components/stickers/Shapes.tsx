import type { CSSProperties, ReactNode } from "react";

/** Shapes the sticker page is cut from: bursts, scallops, printer's marks, scissors. */

/** A star burst with n points, as an SVG polygon on a 100 by 100 box. */
export function burstPoints(n: number, inner = 0.78): string {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? 50 * inner : 50;
    const a = (Math.PI * i) / n - Math.PI / 2;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(" ");
}

/** A round seal with a scalloped edge: n bumps on a 100 by 100 box. */
export function scallopPath(n: number, r = 44, bump = 6): string {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a0 = (2 * Math.PI * i) / n;
    const a1 = (2 * Math.PI * (i + 1)) / n;
    const am = (a0 + a1) / 2;
    const p = (a: number, rr: number) => `${(50 + rr * Math.cos(a)).toFixed(2)} ${(50 + rr * Math.sin(a)).toFixed(2)}`;
    d += `${i === 0 ? `M${p(a0, r)}` : ""} Q${p(am, r + bump * 2)} ${p(a1, r)}`;
  }
  return `${d}Z`;
}

export function Burst({ n = 14, inner = 0.8, color, children, className = "", style }: { n?: number; inner?: number; color: string; children?: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <span className={`s-burst ${className}`} style={style}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <polygon points={burstPoints(n, inner)} fill={color} />
      </svg>
      {children && <span className="s-burst-in">{children}</span>}
    </span>
  );
}

/** The crosshair printers use to line colours up. */
export function RegMark({ className = "" }: { className?: string }) {
  return (
    <svg className={`s-reg ${className}`} viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="6.5" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 0v24M0 12h24" />
    </svg>
  );
}

/** Crop marks at the four corners of a printed sheet. */
export function CropMarks() {
  return (
    <span className="s-crops" aria-hidden>
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

export function Flake({ size = 24, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden>
      <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" fill="none">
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

export function Scissors({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
        <circle cx="9" cy="11" r="5.5" />
        <circle cx="9" cy="29" r="5.5" />
        <path d="M13.5 14.5 36 27M13.5 25.5 36 13" />
      </g>
      <circle cx="21" cy="20" r="1.6" fill="currentColor" />
    </svg>
  );
}
