import * as Sentry from "@sentry/nextjs";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
const parsedRate = Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? "0.2");

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.ENVIRONMENT ?? process.env.NODE_ENV,
    release: process.env.VERCEL_GIT_COMMIT_SHA,
    tracesSampleRate: Number.isFinite(parsedRate) ? parsedRate : 0.2,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      urlQueryParams: false,
      httpBodies: [],
    },
    tracePropagationTargets: [
      process.env.API_BASE_URL ?? "http://127.0.0.1:8000",
    ],
    initialScope: { tags: { service: "web" } },
  });
}
