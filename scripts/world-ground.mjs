import { writeFileSync } from "node:fs";
import { floors, paint, painting } from "./lib/worldGround.mjs";

for (const name of Object.keys(floors)) writeFileSync(painting(name), paint(name));
