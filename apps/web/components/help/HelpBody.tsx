import Link from "next/link";
import type { ReactNode } from "react";
import { anchor, parseInline } from "../../lib/help/inline";
import type { Block } from "../../lib/help/types";

/** Draws help text as React elements: text is always text, never HTML. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((p, i): ReactNode => {
        if ("code" in p) return <code key={i}>{p.code}</code>;
        if ("bold" in p) return <strong key={i}>{p.bold}</strong>;
        if ("link" in p) {
          return p.href.startsWith("https://") ? (
            <a key={i} href={p.href} rel="noopener noreferrer">
              {p.link}
            </a>
          ) : (
            <Link key={i} href={p.href}>
              {p.link}
            </Link>
          );
        }
        return p.text;
      })}
    </>
  );
}

export function HelpBody({ blocks }: { blocks: Block[] }) {
  return (
    <div className="h-body">
      {blocks.map((b, i) => {
        if ("h2" in b)
          return (
            <h2 key={i} id={anchor(b.h2)}>
              {b.h2}
            </h2>
          );
        if ("p" in b)
          return (
            <p key={i}>
              <Rich text={b.p} />
            </p>
          );
        if ("ul" in b || "ol" in b) {
          const items = "ul" in b ? b.ul : b.ol;
          const Tag = "ul" in b ? "ul" : "ol";
          return (
            <Tag key={i}>
              {items.map((t, j) => (
                <li key={j}>
                  <Rich text={t} />
                </li>
              ))}
            </Tag>
          );
        }
        if ("code" in b)
          return (
            <figure key={i} className="h-code">
              <figcaption>{b.label}</figcaption>
              <pre>
                <code>{b.code}</code>
              </pre>
            </figure>
          );
        if ("note" in b)
          return (
            <p key={i} className={`h-note${b.tone === "warn" ? " h-note-warn" : ""}`}>
              <Rich text={b.note} />
            </p>
          );
        return (
          <div key={i} className="h-table">
            <table>
              <thead>
                <tr>
                  {b.table.head.map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.table.rows.map((r, j) => (
                  <tr key={j}>
                    {r.map((c, k) => (
                      <td key={k}>
                        <Rich text={c} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
