import { rm } from "node:fs/promises";
await rm(new URL("../.test-build", import.meta.url), { recursive: true, force: true });
