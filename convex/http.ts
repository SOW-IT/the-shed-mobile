import { httpRouter } from "convex/server";
import { auth } from "./auth";
import { join, milestone } from "./plainsServer";

const http = httpRouter();

auth.addHttpRoutes(http);
http.route({ path: "/plains/join", method: "POST", handler: join });
http.route({ path: "/plains/milestone", method: "POST", handler: milestone });

export default http;
