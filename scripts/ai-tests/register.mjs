// Lets plain `node` run the app's TypeScript modules for the manual AI tests:
// resolves extensionless relative imports and the "@/" alias to .ts files and
// stubs the "server-only" marker package. Test tooling only - not used by the app.
import { register } from "node:module";
register("./hooks.mjs", import.meta.url);
