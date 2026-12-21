import { randomBytes } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  const dev = process.env.NODE_ENV === "development";
  const nonce = randomBytes(18).toString("base64");
  const csp = [
    "default-src 'self'",
    // ONNX Runtime compiles WebAssembly locally. JavaScript eval stays off in production.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "media-src 'self' blob:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");

  // Next reads the nonce from the request CSP when rendering dynamic HTML.
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

// Keep streaming uploads out of the HTML proxy.
export const config = {
  matcher: ["/((?!api/|_next/|clouds/|hero\\.webp|icon\\.svg|credits\\.txt|favicon\\.ico).*)"],
};
