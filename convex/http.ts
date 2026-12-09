import { httpRouter } from "convex/server";
import { auth } from "./auth";
import { stripeWebhook, stripeConnectWebhook } from "./stripeWebhook";

const http = httpRouter();

auth.addHttpRoutes(http);

http.route({
  path: "/api/stripe-webhook",
  method: "POST",
  handler: stripeWebhook,
});

http.route({
  path: "/api/stripe-connect-webhook",
  method: "POST",
  handler: stripeConnectWebhook,
});

export default http;
