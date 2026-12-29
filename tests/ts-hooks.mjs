import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

// Minimal test-only TypeScript loader: resolves extensionless relative imports
// and transpiles .ts files so the pure mapper module can be tested with node:test
// without adding a test framework dependency.
registerHooks({
  resolve(specifier, context, nextResolve) {
    // Next.js resolves "server-only" to its own marker module. Tests import
    // server-only repository modules directly under Node, where that package
    // isn't installed, so provide an inert module for the test process.
    if (specifier === "server-only") {
      return {
        url: "data:text/javascript,export%20%7B%7D%3B",
        shortCircuit: true,
      };
    }
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      path.extname(specifier) === "" &&
      context.parentURL?.startsWith("file:")
    ) {
      const parentDirectory = path.dirname(fileURLToPath(context.parentURL));
      for (const extension of [".ts", ".tsx"]) {
        const candidate = path.resolve(
          parentDirectory,
          `${specifier}${extension}`
        );
        if (existsSync(candidate)) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && /\.tsx?$/.test(url)) {
      const fileName = fileURLToPath(url);
      const source = readFileSync(fileName, "utf8");
      const transpiled = ts.transpileModule(source, {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
        },
        fileName,
      });
      return { format: "module", source: transpiled.outputText, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
