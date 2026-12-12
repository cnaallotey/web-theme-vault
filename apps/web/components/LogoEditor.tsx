"use client";

import type { LogoSwap, ThemeDocument } from "@theme/shared";
import { useState, type ReactNode } from "react";
import { Toggle } from "./controls";
import { EditorSection } from "./EditorStatus";
import { SelectorField } from "./SelectorField";
import { PictureField, usePictures } from "./Uploads";

/**
 * Swaps the site's logo for a holiday version while the campaign runs. The
 * logo is found the way ornaments find it, or by an ID or class the owner
 * names; the original comes back when the campaign ends.
 */
export function LogoSection({ doc, update, aside }: { doc: ThemeDocument; update: (patch: Partial<ThemeDocument>) => void; aside?: ReactNode }) {
  const pictures = usePictures();
  const logo = doc.logo;
  // On without a picture yet: shown here, not saved, until one is chosen.
  const [wanted, setWanted] = useState(false);
  const on = !!logo || wanted;
  const setLogo = (next?: LogoSwap) => update({ logo: next });

  return (
    <EditorSection id="logo" title="Holiday logo" aside={aside}>
      <Toggle
        label="Swap the site's logo for a holiday version"
        checked={on}
        onChange={(v) => {
          setWanted(v && !pictures[0]);
          setLogo(v && pictures[0] ? { image: pictures[0].key } : undefined);
        }}
      />
      {on && (
        <div className="space-y-3">
          <PictureField
            label="Holiday logo"
            value={logo?.image}
            onChange={(image) => {
              if (image) setLogo({ ...logo, image });
            }}
            hint="Use the same shape as your usual logo so the page does not shift. It fills the logo's space and keeps its proportions."
            path="logo.image"
          />
          <Toggle
            label="Name the logo's ID or class myself"
            checked={logo?.selector !== undefined}
            disabled={!logo}
            onChange={(v) => logo && setLogo(v ? { ...logo, selector: "" } : { image: logo.image })}
          />
          {logo?.selector !== undefined && (
            <SelectorField
              value={logo.selector}
              onChange={(selector) => setLogo({ ...logo, selector })}
              hint="Only when the logo is not found on its own: the preview shows whether it is. Pick the logo image itself, or the link around it."
              path="logo.selector"
            />
          )}
        </div>
      )}
    </EditorSection>
  );
}
