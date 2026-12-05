import { httpRouter } from "convex/server";
import { auth } from "./auth";
import { admit, claim, join, milestone } from "./plainsServer";

const http = httpRouter();

auth.addHttpRoutes(http);
http.route({ path: "/plains/join", method: "POST", handler: join });
http.route({ path: "/plains/admit", method: "POST", handler: admit });
http.route({ path: "/plains/milestone", method: "POST", handler: milestone });
http.route({ path: "/plains/claim", method: "POST", handler: claim });

export default http;
