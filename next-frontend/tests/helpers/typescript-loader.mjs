import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
const root = fileURLToPath(new URL("../../", import.meta.url));
const nativeRequire = createRequire(import.meta.url);
export function typescriptLoader(cwd = root, env = process.env) {
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    if (file.endsWith(".json")) return JSON.parse(readFileSync(file, "utf8"));
    const module = { exports: {} }; cache.set(file, module);
    const transpiled = ts.transpileModule(readFileSync(file, "utf8"), { reportDiagnostics: true, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } });
    const problems = (transpiled.diagnostics ?? []).filter(item => item.category === ts.DiagnosticCategory.Error);
    if (problems.length) throw Error(file + ": " + problems.map(item => ts.flattenDiagnosticMessageText(item.messageText, " ")).join("; "));
    const compiled = transpiled.outputText;
    const localRequire = id => {
      if (!id.startsWith(".") && !id.startsWith("@/")) return nativeRequire(id);
      const target = id.startsWith("@/") ? path.join(root, "src", id.slice(2)) : path.resolve(path.dirname(file), id);
      const resolved = [target, target + ".ts", target + ".tsx", target + ".json"].find(existsSync);
      if (!resolved) throw Error("Unresolved test import: " + id);
      return load(resolved);
    };
    new Function("module", "exports", "require", "process", compiled)(module, module.exports, localRequire, { ...process, env, cwd: () => cwd });
    return module.exports;
  }
  return relative => load(path.join(root, relative));
}
