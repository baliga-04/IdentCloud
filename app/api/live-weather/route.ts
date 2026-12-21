import { handleWeather } from "../../../lib/live-weather";

export const runtime = "nodejs";

export function POST(request: Request) {
  // Local Next.js may rewrite request.url to localhost when bound to a loopback IP.
  const host = request.headers.get("host") ?? new URL(request.url).host;
  return handleWeather(request, process.env.APP_ORIGIN || "http://" + host);
}
