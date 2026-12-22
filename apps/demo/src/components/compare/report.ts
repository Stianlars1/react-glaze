import type { GlassMetrics } from "react-glaze";

/** What one side says about itself. Every value comes from the library. */
export interface Report {
  /** What draws the glass now. Empty while nothing draws it. */
  backend: string;
  /** How many times onReady has been called since the engine was mounted. */
  calls: number;
  /** Milliseconds from mounting the engine to its first onReady. */
  first?: number;
  /** Milliseconds from the last failure to the next onReady. */
  recovered?: number;
  /** Milliseconds the main thread spent on the last measured draw. */
  draw?: number;
  error: string;
}
export const NO_REPORT: Report = { backend: "", calls: 0, error: "" };

/**
 * The library reports 0 for a frame it could reuse, and so does a clock that is
 * too coarse for a short draw. Neither is a measurement, so the last one stays.
 */
export const withMetrics = (
  report: Report,
  { backend, renderMs }: Pick<GlassMetrics, "backend" | "renderMs">,
): Report => ({
  ...report,
  backend,
  draw: renderMs > 0 ? renderMs : report.draw,
});

export const milliseconds = (value?: number, digits = 0) =>
  value === undefined ? "-" : `${value.toFixed(digits)} ms`;

/** One plain sentence about what the library just reported. */
export function describe(report: Report | undefined, webgl: boolean) {
  if (!report || (!report.backend && !report.error)) return "Starting.";
  if (!report.backend)
    return /\blost\b/i.test(report.error)
      ? "The GPU is gone. The CSS background shows until the glass is back."
      : `No glass now: ${report.error}. The CSS background shows instead.`;
  if (report.recovered !== undefined)
    return `The glass came back in ${milliseconds(report.recovered)}.`;
  if (report.backend === "three-webgl2")
    return "This preset is always drawn with WebGL2.";
  if (!webgl && report.backend === "contour-webgl2")
    return "WebGPU did not start in this browser, so WebGL2 took over.";
  return "The glass is running.";
}
