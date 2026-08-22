import dns from "node:dns/promises";
import net from "node:net";

function isPrivateIpv4(ip: string) {
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export async function assertSafeMonitoringUrl(value: string) {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Only public HTTP(S) URLs are allowed.");
  if (url.hostname === "localhost" || url.hostname.endsWith(".localhost")) throw new Error("Local URLs cannot be monitored.");

  const addresses = net.isIP(url.hostname) ? [{ address: url.hostname }] : await dns.lookup(url.hostname, { all: true });
  if (!addresses.length || addresses.some(({ address }) => net.isIP(address) === 4 && isPrivateIpv4(address))) throw new Error("Private network URLs cannot be monitored.");
  if (addresses.some(({ address }) => address === "::1" || address.toLowerCase().startsWith("fc") || address.toLowerCase().startsWith("fd") || address.toLowerCase().startsWith("fe80"))) throw new Error("Private network URLs cannot be monitored.");
  return url.toString();
}
