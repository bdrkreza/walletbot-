// Lets `node --test` load the app's TypeScript as Next does: "@/x" is src/x, and an import
// without an extension is the .ts or .tsx file of that name. Node strips the types itself.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    let spec = specifier.startsWith("@/") ? new URL(specifier.slice(2), src).href : specifier;
    const local = spec.startsWith(".") || spec.startsWith("file:");
    if (local && !/\.[cm]?[jt]sx?$/.test(spec)) {
      for (const ext of [".ts", ".tsx", "/index.ts"]) {
        const url = new URL(spec + ext, context.parentURL);
        if (existsSync(url)) {
          spec = url.href;
          break;
        }
      }
    }
    return next(spec, context);
  },
  // The app's files are ES modules: said here, so Node doesn't try them as CommonJS first and warn.
  load(url, context, next) {
    if (url.startsWith("file:") && /\.tsx?$/.test(url)) return next(url, { ...context, format: "module-typescript" });
    return next(url, context);
  },
});
