import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("playground", "routes/playground.tsx"),
  route("headless", "routes/headless.tsx"),
  route("live", "routes/live.tsx"),
] satisfies RouteConfig;
