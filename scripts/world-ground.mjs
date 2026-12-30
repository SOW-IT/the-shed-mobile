import { writeFileSync } from "node:fs";
import { floors, leavesPicture, paint, painting, paintLeaves } from "./lib/worldGround.mjs";

for (const name of Object.keys(floors)) writeFileSync(painting(name), paint(name));
writeFileSync(leavesPicture, paintLeaves());
