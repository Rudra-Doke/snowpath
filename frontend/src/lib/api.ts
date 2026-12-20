const configuredBase = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
const normalizedBase = (configuredBase || "http://127.0.0.1:3002").replace(/\/+$/, "");

export const API_BASE = normalizedBase.endsWith("/v1")
  ? normalizedBase
  : `${normalizedBase}/v1`;
