import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "../../..");
export const readJson = (path: string): any => JSON.parse(readFileSync(join(root, path), "utf8"));
export const demoConfig = () => readJson("demo/site-config.json");
export const christmas = () => readJson("themes/christmas.json");
