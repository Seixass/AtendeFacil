export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export interface HealthResponse {
  status: string;
  service: string;
  time: string;
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const res = await fetch(`${API_URL}/health`, { signal, cache: 'no-store' });
  if (!res.ok) throw new Error(`API respondeu ${res.status}`);
  return (await res.json()) as HealthResponse;
}
