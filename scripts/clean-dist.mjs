// Run from a package directory. Removes the last build, so that deleted source
// files don't linger in it.
import { rmSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
rmSync("tsconfig.tsbuildinfo", { force: true });
