/** The bar's look, in its Shadow DOM: shared by the click-to-pick and scan files. */
export const CSS = `
:host{all:initial}
.box{position:fixed;z-index:2147483646;pointer-events:none;box-sizing:border-box;border:2px solid #2563eb;background:rgba(37,99,235,.12);border-radius:3px}
.box.also{border-style:dashed;background:rgba(37,99,235,.05)}
.bar{position:fixed;z-index:2147483647;right:12px;bottom:12px;width:min(340px,calc(100vw - 24px));box-sizing:border-box;padding:14px;border-radius:12px;
background:#fff;color:#0f172a;box-shadow:0 10px 30px rgba(15,23,42,.25),0 0 0 1px rgba(15,23,42,.08);font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
p{margin:0 0 10px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
button{font:inherit;font-weight:600;padding:6px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;cursor:pointer}
button[aria-pressed=true],button.go{background:#2563eb;border-color:#2563eb;color:#fff}
button:focus-visible,input:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
.link{border:0;padding:0;background:none;color:#475569;font-weight:500;text-decoration:underline;margin-left:auto}
ul{list-style:none;margin:0 0 10px;padding:0}
label{display:flex;gap:8px;align-items:baseline;padding:4px 0;cursor:pointer}
code{font:13px ui-monospace,Menlo,monospace;word-break:break-all;background:#f1f5f9;padding:1px 4px;border-radius:4px}
small{color:#475569;font-size:12px}
`;
