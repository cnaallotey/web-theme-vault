import { env } from "cloudflare:workers";
import { UPLOAD_LIMITS, fontFaceCss, fontFamily, type FontRef } from "@theme/shared";
import { FilesUpload } from "../../../components/FilesUpload";
import { ActionForm } from "../../../components/forms";
import { Card, Empty, PageHead } from "../../../components/ui";
import { requireAccount } from "../../../lib/next/session";
import { listUploads } from "../../../lib/server";
import { deleteUploadAction } from "../actions";

const size = (bytes: number) =>
  bytes === 0 ? "0 KB" : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;

/** The account's own pictures and fonts, for icons, ornaments, holiday logos and text. */
export default async function FilesPage() {
  const session = await requireAccount();
  const files = await listUploads(env, session.accountId);
  const base = env.DELIVERY_ORIGIN;
  const used = files.reduce((n, f) => n + f.bytes, 0);
  const fonts = files.filter((f) => f.kind === "font").map((f) => f.key as FontRef);

  return (
    <>
      <PageHead title="Files">
        <p className="a-head-note">Your own pictures and fonts. Use them for banner and popup icons, ornaments, a holiday logo and text in any of your themes.</p>
      </PageHead>
      {fonts.length > 0 && <style>{fontFaceCss(base, fonts)}</style>}

      <Card
        title="Your files"
        aside={
          <p className="a-files-usage">
            {files.length} of {UPLOAD_LIMITS.perAccount} files, {size(used)} of {size(UPLOAD_LIMITS.accountBytes)}
          </p>
        }
      >
        <FilesUpload />
        <p className="a-files-help">
          Pictures: PNG, JPEG, WebP, GIF or SVG. Fonts: WOFF2, WOFF, TTF or OTF. Up to {size(UPLOAD_LIMITS.imageBytes)} each. Only upload fonts your licence
          lets you use on your website.
        </p>
        {files.length === 0 ? (
          <Empty>No files yet. Upload a picture or a font to use it in your themes.</Empty>
        ) : (
          <ul className="a-files">
            {files.map((f) => (
              <li key={f.id} className="a-file">
                <span className="a-file-look" aria-hidden>
                  {f.kind === "image" ? (
                    <img src={`${base}/v1/assets/${f.key}`} alt="" loading="lazy" />
                  ) : (
                    <span style={{ fontFamily: fontFamily(f.key as FontRef) }}>Aa</span>
                  )}
                </span>
                <span className="a-file-text">
                  <span className="a-file-name">{f.name}</span>
                  <span className="a-file-meta">
                    {f.kind === "image" ? "Picture" : "Font"}, {size(f.bytes)}, added {f.createdAt.slice(0, 10)}
                  </span>
                </span>
                <ActionForm action={deleteUploadAction} hidden={{ uploadId: f.id }} submit="Delete" variant="danger" className="a-file-delete" />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
