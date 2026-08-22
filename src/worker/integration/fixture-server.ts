import http from "node:http";
import type { AddressInfo } from "node:net";

// A controlled local target for integration tests to run the real check/browser engines against,
// instead of a real third-party site. Covers the scenarios SitePulse is meant to detect: a working
// and a broken checkout, a missing button, a changed selector, a client-side JS error, a slow
// response, a 500, and a redirect loop.
export type FixtureServer = { url: string; close: () => Promise<void> };

const PAGES: Record<string, string> = {
  "/checkout/working": `<html><body><button id="confirm">Pay now</button><script>document.getElementById("confirm").onclick=()=>{document.body.innerHTML="<p>Thank you for your order</p>";};</script></body></html>`,
  // The button exists but does nothing — clicking it never produces the confirmation text.
  "/checkout/broken": `<html><body><button id="confirm">Pay now</button></body></html>`,
  "/checkout/missing-button": `<html><body><p>Checkout page — the pay button is gone.</p></body></html>`,
  // The site's markup changed since a test was authored against #confirm.
  "/checkout/changed-selector": `<html><body><button id="submit-order">Pay now</button></body></html>`,
  // The confirmation text is only ever written by this handler, which throws before it gets there.
  "/checkout/js-error": `<html><body><button id="confirm">Pay now</button><script>document.getElementById("confirm").onclick=()=>{ throw new Error("boom"); };</script></body></html>`,
};

export async function startFixtureServer(): Promise<FixtureServer> {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://fixture.local");
    if (url.pathname === "/500") { res.writeHead(500, { "Content-Type": "text/plain" }); res.end("Internal Server Error"); return; }
    if (url.pathname === "/redirect-loop") { res.writeHead(302, { Location: "/redirect-loop" }); res.end(); return; }
    if (url.pathname === "/slow") {
      const delayMs = Number(url.searchParams.get("ms") ?? "3000");
      setTimeout(() => { res.writeHead(200, { "Content-Type": "text/plain" }); res.end("ok, eventually"); }, delayMs);
      return;
    }
    const page = PAGES[url.pathname];
    if (page) { res.writeHead(200, { "Content-Type": "text/html" }); res.end(page); return; }
    res.writeHead(200, { "Content-Type": "text/plain" }); res.end("ok");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}
