import type { Info } from "./generated/Info";

export async function getInfo(): Promise<Info> {
  const response = await fetch("/api/info");
  if (!response.ok) throw new Error(`GET /api/info answered ${response.status}`);
  const info: Info = await response.json();
  return info;
}
