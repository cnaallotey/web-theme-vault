"use client";

import { isUploadKey, UPLOAD_LIMITS } from "@theme/shared";
import { createContext, useContext, useRef, useState, useTransition, type ReactNode } from "react";
import { uploadFileAction } from "../app/(app)/actions";
import type { Upload } from "../lib/server/uploads";
import { Field, inputClass } from "./ui";

/**
 * The account's own pictures and fonts inside the theme editor. Files
 * uploaded from the editor join the list at once, so they can be used before
 * the theme is saved.
 */

interface UploadsValue {
  files: Upload[];
  /** The delivery origin the files are served from. */
  base?: string;
  add: (u: Upload) => void;
}

const UploadsContext = createContext<UploadsValue>({ files: [], add: () => {} });

export function UploadsProvider({ initial, base, children }: { initial: Upload[]; base?: string; children: ReactNode }) {
  const [files, setFiles] = useState(initial);
  return <UploadsContext.Provider value={{ files, base, add: (u) => setFiles((f) => [u, ...f.filter((x) => x.id !== u.id)]) }}>{children}</UploadsContext.Provider>;
}

export const useUploads = () => useContext(UploadsContext);
export const usePictures = () => useUploads().files.filter((f) => f.kind === "image");
export const useFonts = () => useUploads().files.filter((f) => f.kind === "font");

export const assetUrl = (base: string, key: string) => `${base}/v1/assets/${key}`;

const ACCEPT = {
  image: "image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.png,.jpg,.jpeg,.webp,.gif,.svg",
  font: ".woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf",
  any: "",
} as const;

/**
 * A button that uploads one file. Not a form of its own, so it works inside
 * the theme form: it sends the file straight to the upload action.
 */
export function UploadButton({ kind = "any", label, onUploaded }: { kind?: keyof typeof ACCEPT; label?: string; onUploaded?: (u: Upload) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const { add } = useUploads();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const send = (file: File) => {
    const form = new FormData();
    form.set("file", file);
    setMessage(null);
    start(async () => {
      const r = await uploadFileAction(form);
      if (r.ok && r.data) {
        add(r.data);
        onUploaded?.(r.data);
        setMessage({ ok: true, text: r.message ?? "Uploaded" });
      } else setMessage({ ok: false, text: r.message ?? "That file could not be uploaded." });
    });
  };

  return (
    <span className="a-upload">
      <input
        ref={input}
        type="file"
        hidden
        accept={ACCEPT[kind] || undefined}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) send(file);
        }}
      />
      <button type="button" className="a-btn a-btn-secondary" disabled={pending} onClick={() => input.current?.click()}>
        {pending ? "Uploading…" : (label ?? (kind === "font" ? "Upload a font" : kind === "image" ? "Upload a picture" : "Upload a file"))}
      </button>
      {!pending && !message && <small className="a-upload-hint">Up to {UPLOAD_LIMITS.imageBytes / (1024 * 1024)} MB.</small>}
      {message && (
        <small role={message.ok ? "status" : "alert"} className={message.ok ? "a-upload-hint" : "a-upload-error"}>
          {message.text}
        </small>
      )}
    </span>
  );
}

/** A small preview of an uploaded picture or a built-in artwork key: both are served by the assets route. */
export function PictureThumb({ value, size = 48 }: { value?: string; size?: number }) {
  const { base } = useUploads();
  if (!value || !base) return null;
  return <img src={assetUrl(base, value)} alt="" width={size} height={size} className="a-thumb" style={{ width: size, height: size }} />;
}

/**
 * Chooses one of the account's pictures, or uploads a new one. `extra` adds
 * choices before the uploads, such as the theme's own icon.
 */
export function PictureField({
  label,
  value,
  onChange,
  none,
  extra = [],
  hint,
  path,
}: {
  label: string;
  value?: string;
  onChange: (key?: string) => void;
  /** The label for no picture; leave out when one is required. */
  none?: string;
  extra?: readonly (readonly [string, string])[];
  hint?: string;
  path?: string;
}) {
  const pictures = usePictures();
  const known = value === undefined || extra.some(([k]) => k === value) || pictures.some((p) => p.key === value);
  return (
    <Field
      label={label}
      hint={hint}
      path={path}
      error={known ? (none === undefined && !value ? "Choose a picture, or upload one." : null) : "This picture is no longer in your files: choose another."}
      after={<UploadButton kind="image" onUploaded={(u) => onChange(u.key)} />}
    >
      <div className="a-picture-field">
        <PictureThumb value={value} />
        <select className={inputClass} value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)}>
          {none !== undefined ? <option value="">{none}</option> : !value && <option value="">Choose a picture</option>}
          {extra.map(([k, name]) => (
            <option key={k} value={k}>
              {name}
            </option>
          ))}
          {pictures.length > 0 && (
            <optgroup label="Your pictures">
              {pictures.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          )}
          {!known && <option value={value}>A picture that is no longer in your files</option>}
        </select>
      </div>
    </Field>
  );
}

/** An icon for the banner or popup: none, the theme's built-in icon, or one of the account's pictures. */
export function IconField({ value, themeIcon, onChange }: { value?: string; themeIcon?: string; onChange: (key?: string) => void }) {
  const extra = themeIcon && !isUploadKey(themeIcon) ? ([[themeIcon, "The theme's icon"]] as const) : [];
  return <PictureField label="Icon" value={value} onChange={onChange} none="No icon" extra={extra} />;
}
