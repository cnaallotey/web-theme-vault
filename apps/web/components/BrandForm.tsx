"use client";

import { useState } from "react";
import type { ActionResult } from "../lib/next/action-result";
import { ActionForm } from "./forms";
import { Field, inputClass } from "./ui";

type Action = (prev: ActionResult, form: FormData) => Promise<ActionResult>;

/** Ink or white on a colour, the same rule as the server's textOn. */
function textOn(hex: string): string {
  const lum = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.058 ? "#ffffff" : "#0f1430";
}

/**
 * How clients see the agency (white label, Dec 12), with a preview of the
 * client pages' header as it changes.
 */
export function BrandForm({
  action,
  accountName,
  initial,
  images,
  assetBase,
}: {
  action: Action;
  accountName: string;
  initial: { name: string | null; logo: string | null; colour: string | null; contact: string | null; hidePlatform: boolean };
  images: { key: string; name: string }[];
  assetBase: string;
}) {
  const [name, setName] = useState(initial.name ?? "");
  const [logo, setLogo] = useState(initial.logo ?? "");
  const [useColour, setUseColour] = useState(initial.colour !== null);
  const [colour, setColour] = useState(initial.colour ?? "#1f8a5b");
  const [hide, setHide] = useState(initial.hidePlatform);
  const shown = name.trim() || accountName;
  const bar = useColour ? { background: colour, color: textOn(colour) } : undefined;
  return (
    <ActionForm action={action} submit="Save how clients see you" keepValues>
      <input type="hidden" name="colour" value={useColour ? colour : ""} />
      <div className="a-brand-preview" aria-label="Preview of the client pages' header" role="img">
        <div className="a-brand-preview-bar" style={bar}>
          {logo && (
            <span className="a-brand-logo">
              {/* eslint-disable-next-line @next/next/no-img-element -- a file from the delivery host */}
              <img src={`${assetBase}/v1/assets/${logo}`} alt="" />
            </span>
          )}
          <strong>{shown}</strong>
          <span className="a-brand-preview-help">{hide ? "Contact" : "Help"}</span>
        </div>
        <div className="a-brand-preview-body">
          <span className="a-brand-preview-button" style={bar}>
            Approve
          </span>
          {!hide && <small>Made with themejs</small>}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Name clients see" hint={`Empty uses your account name, ${accountName}.`}>
          <input name="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={inputClass} placeholder={accountName} />
        </Field>
        <Field label="Logo" hint={images.length ? "PNG, JPEG or GIF also show in emails." : "Upload a picture on the Files page first."}>
          <select name="logo" value={logo} onChange={(e) => setLogo(e.target.value)} className={inputClass}>
            <option value="">No logo</option>
            {images.map((i) => (
              <option key={i.key} value={i.key}>
                {i.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Contact for clients" hint="An email address or a web address starting with https://.">
          <input name="contact" defaultValue={initial.contact ?? ""} maxLength={200} className={inputClass} placeholder="hello@your-agency.com" />
        </Field>
        <div className="space-y-2">
          <label className="a-toggle">
            <input type="checkbox" role="switch" className="a-switch" checked={useColour} onChange={(e) => setUseColour(e.target.checked)} /> Use a brand colour
          </label>
          {useColour && (
            <input type="color" value={colour} onChange={(e) => setColour(e.target.value)} aria-label="Brand colour" className="a-brand-colour" />
          )}
        </div>
      </div>
      <label className="a-toggle">
        <input type="checkbox" role="switch" className="a-switch" name="hidePlatform" checked={hide} onChange={(e) => setHide(e.target.checked)} /> Leave out the themejs name on client pages, approval links and
        client emails
      </label>
    </ActionForm>
  );
}
