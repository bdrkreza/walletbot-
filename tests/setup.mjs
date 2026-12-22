// Lets `node --test` load the app's TypeScript as Next does: "@/x" is src/x, and an import
// without an extension is the .ts or .tsx file of that name. The project's TypeScript turns each
// file into JavaScript (Node's own type stripping can't take everything the app uses, such as
// parameter properties in lib/parse.ts).
import { existsSync, readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const ts = createRequire(import.meta.url)("typescript");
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
  load(url, context, next) {
    if (!url.startsWith("file:") || !/\.tsx?$/.test(url)) return next(url, context);
    const file = fileURLToPath(url);
    const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
      fileName: file,
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});
