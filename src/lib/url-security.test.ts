import assert from "node:assert/strict";
import test from "node:test";
import { assertSafeMonitoringUrl } from "./url-security";

test("accepts a public HTTP(S) URL", async () => {
  const result = await assertSafeMonitoringUrl("https://1.1.1.1");
  assert.equal(result, "https://1.1.1.1/");
});

test("rejects localhost", async () => {
  await assert.rejects(() => assertSafeMonitoringUrl("http://localhost:3000"));
  await assert.rejects(() => assertSafeMonitoringUrl("http://foo.localhost"));
});

test("rejects loopback addresses", async () => {
  await assert.rejects(() => assertSafeMonitoringUrl("http://127.0.0.1"));
  await assert.rejects(() => assertSafeMonitoringUrl("http://[::1]"));
});

test("rejects private and link-local IPv4 ranges, including the cloud metadata endpoint", async () => {
  await assert.rejects(() => assertSafeMonitoringUrl("http://10.0.0.5"));
  await assert.rejects(() => assertSafeMonitoringUrl("http://172.16.0.5"));
  await assert.rejects(() => assertSafeMonitoringUrl("http://192.168.1.1"));
  await assert.rejects(() => assertSafeMonitoringUrl("http://169.254.169.254"));
});

test("rejects credentials embedded in the URL", async () => {
  await assert.rejects(() => assertSafeMonitoringUrl("https://user:pass@example.com"));
});

test("rejects non-HTTP(S) protocols", async () => {
  await assert.rejects(() => assertSafeMonitoringUrl("file:///etc/passwd"));
  await assert.rejects(() => assertSafeMonitoringUrl("ftp://example.com"));
});
