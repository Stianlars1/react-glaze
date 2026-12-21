import type { GlassCallbacks } from "../types.js";

/** Calls onError. One that throws is reported, but never stops the engine. */
export function notifyError(callbacks: GlassCallbacks, error: Error) {
  try {
    callbacks.onError?.(error);
  } catch (thrown) {
    queueMicrotask(() => {
      throw thrown;
    });
  }
}
