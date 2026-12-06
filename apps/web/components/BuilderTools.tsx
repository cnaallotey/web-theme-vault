"use client";

import type { ThemeDocument } from "@theme/shared";
import { useRef, useState, useTransition } from "react";
import { savePaletteAction } from "../app/(app)/actions";
import { readThemeFile, themeFileName, themeFileText } from "../lib/client/theme-file";
import { toHex6 } from "./controls";

/** Tools around the theme editor: undo and redo, theme files, brand colours and section resets. */

const PALETTE_MAX = 8;
const toolClass = "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40";

export function EditorToolbar({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  doc,
  name,
  onImport,
}: {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  doc: ThemeDocument;
  name: string;
  onImport: (doc: ThemeDocument) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string; details?: string[] } | null>(null);

  const download = () => {
    const url = URL.createObjectURL(new Blob([themeFileText(name, doc)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = themeFileName(name);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const read = async (f: File | undefined) => {
    if (!f) return;
    const result = readThemeFile(await f.text());
    if (file.current) file.current.value = "";
    if (!result.ok) return setNote({ ok: false, text: `${f.name} could not be used:`, details: result.errors.slice(0, 8) });
    onImport(result.document);
    setNote({ ok: true, text: `Loaded ${result.name ?? f.name}. Save the theme to keep it, or undo to go back.` });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={toolClass} disabled={!canUndo} onClick={onUndo} aria-keyshortcuts="Control+Z Meta+Z">
          Undo
        </button>
        <button type="button" className={toolClass} disabled={!canRedo} onClick={onRedo} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z">
          Redo
        </button>
        <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden />
        <button type="button" className={toolClass} onClick={download}>
          Download theme file
        </button>
        <button type="button" className={toolClass} onClick={() => file.current?.click()}>
          Load a theme file
        </button>
        <input ref={file} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => read(e.target.files?.[0])} />
      </div>
      {note && (
        <div role={note.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-sm ${note.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
          <p>{note.text}</p>
          {note.details && (
            <ul className="mt-1 list-disc pl-5 text-xs">
              {note.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/** The account's brand colours. Saved straight away, for every theme in the account. */
export function BrandPalette({ palette, onChange, suggestion }: { palette: string[]; onChange: (p: string[]) => void; suggestion: string }) {
  const [adding, setAdding] = useState(toHex6(suggestion));
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const save = (next: string[]) => {
    const before = palette;
    onChange(next);
    start(async () => {
      const r = await savePaletteAction(next);
      if (r.ok && r.data) onChange(r.data);
      else onChange(before);
      setMessage({ ok: r.ok, text: r.message ?? "" });
    });
  };
  const full = palette.length >= PALETTE_MAX;
  const has = palette.includes(adding.toLowerCase());

  return (
    <div className="space-y-2 rounded-lg bg-slate-50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-slate-700">Brand colours</span>
        {palette.length === 0 && <span className="text-xs text-slate-500">None yet. Saved colours show as swatches under every colour picker.</span>}
        {palette.map((c) => (
          <span key={c} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white py-0.5 pl-0.5 pr-2 text-xs text-slate-700">
            <span className="h-5 w-5 rounded-full border border-slate-300" style={{ background: c }} aria-hidden />
            {c}
            <button type="button" disabled={pending} onClick={() => save(palette.filter((x) => x !== c))} aria-label={`Remove ${c} from brand colours`} className="ml-0.5 text-slate-400 hover:text-red-700">
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input type="color" aria-label="Colour to add" value={adding} onChange={(e) => setAdding(e.target.value)} className="h-8 w-12 cursor-pointer rounded border border-slate-300 bg-white" />
        <button type="button" className={toolClass} disabled={pending || full || has} onClick={() => save([...palette, adding.toLowerCase()])}>
          Add to brand colours
        </button>
        <span className="text-xs text-slate-500">{full ? `Up to ${PALETTE_MAX} colours.` : "Shared by every theme in your account."}</span>
        {message && (
          <span role={message.ok ? "status" : "alert"} className={`text-xs ${message.ok ? "text-emerald-700" : "text-red-700"}`}>
            {message.text}
          </span>
        )}
      </div>
    </div>
  );
}

/** Shown on a section only while it differs from the saved theme. */
export function ResetButton({ show, onReset, section }: { show: boolean; onReset: () => void; section: string }) {
  if (!show) return null;
  return (
    <button type="button" onClick={onReset} className="text-xs font-medium text-slate-600 underline hover:text-slate-900" aria-label={`Reset ${section} to the saved version`}>
      Reset to saved
    </button>
  );
}
