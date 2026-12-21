import { handleWeather } from "./lib/live-weather";

type Bindings = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  WEATHER_LIMIT: { limit(options: {key: string}): Promise<{ success: boolean }> };
};

const worker = {
  async fetch(request: Request, env: Bindings) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/live-weather") return env.ASSETS.fetch(request);
    // A shared per-location budget, independent of the visitor's IP, GPS and cookies.
    const allowed = await env.WEATHER_LIMIT.limit({key: "live-weather"}).catch(() => null);
    if (!allowed?.success) {
      return Response.json({ error: "busy" }, { status: allowed ? 429 : 503, headers: {
        "Retry-After": "60", "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      }});
    }
    return handleWeather(request, url.origin);
  },
};

export default worker;
