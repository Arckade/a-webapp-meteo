"use server";

import * as Sentry from "@sentry/nextjs";

import { ApiClientError, triggerApiError } from "@/lib/api";

export type DebugActionResult = {
  ok: false;
  code: string;
  message: string;
  eventId?: string;
};

export async function triggerDebugError(): Promise<DebugActionResult> {
  try {
    await triggerApiError();
  } catch (error) {
    if (error instanceof ApiClientError) {
      const eventId =
        error.status >= 500 ? Sentry.captureException(error) : undefined;
      return {
        ok: false,
        code: error.code,
        message: error.message,
        eventId,
      };
    }
    const eventId = Sentry.captureException(error);
    return {
      ok: false,
      code: "internal",
      message: "errore inatteso",
      eventId,
    };
  }

  return {
    ok: false,
    code: "unexpected",
    message: "l'endpoint di debug non ha restituito un errore",
  };
}
