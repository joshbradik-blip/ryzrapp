// Test-only resolver: lets node's built-in TypeScript type-stripping run our
// app sources, which use extensionless relative imports (the TS/Metro
// convention) that plain ESM resolution does not understand.
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.[mc]?[jt]sx?$/.test(specifier)) {
      const parent = context.parentURL ? fileURLToPath(context.parentURL) : process.cwd();
      const base = new URL(specifier, pathToFileURL(parent));
      // fileURLToPath, not .pathname: on Windows a pathname is "/C:/...".
      const path = fileURLToPath(base);
      for (const candidate of [`${path}.ts`, `${path}/index.ts`]) {
        if (existsSync(candidate)) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
  // App sources import JSON the Metro way, with no import attribute. Plain
  // node refuses that, so serve a .json file as a module exporting it.
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && url.endsWith('.json')) {
      const json = readFileSync(fileURLToPath(url), 'utf8');
      return { format: 'module', source: `export default ${json};`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
