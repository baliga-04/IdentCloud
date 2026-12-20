import { execFileSync } from "node:child_process";

// Workers Builds runs npm run build. Keep the local Next.js server build separate.
const target = process.env.WORKERS_CI === "1" ? "build:worker" : "build:server";
execFileSync(process.execPath, [process.env.npm_execpath, "run", target], { stdio: "inherit" });
