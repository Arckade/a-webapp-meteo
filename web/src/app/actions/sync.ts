"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";

import { ApiClientError, postSync } from "@/lib/api";

export type SyncActionResult =
  | {
      ok: true;
      runId: number;
      rows: number;
      locations: number;
      durationMs: number;
    }
  | { ok: false; code: string; message: string; eventId?: string };

export async function syncNow(): Promise<SyncActionResult> {
  try {
    const result = await postSync();
    revalidatePath("/");
    revalidatePath("/locations/[slug]", "page");
    return { ok: true, ...result };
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
      message: "errore inatteso durante la sync",
      eventId,
    };
  }
}
