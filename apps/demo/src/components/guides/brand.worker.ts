import { brandLooks, type Contrast } from "../../guides/brand-looks";

addEventListener(
  "message",
  ({ data }: MessageEvent<{ color: string; contrast: Contrast }>) => {
    try {
      postMessage({ ...data, looks: brandLooks(data.color, data.contrast) });
    } catch {
      postMessage({ ...data, looks: null });
    }
  },
);
