import type { GlassBackdrop } from "../../types.js";
export type Pixels = GlassBackdrop["image"];
export type Params = Record<string, number[]>;
export interface Backend {
  name: "contour-webgpu" | "contour-webgl2";
  upload(image: Pixels): void;
  draw(
    canvas: HTMLCanvasElement,
    params: Params,
    width: number,
    height: number,
  ): number;
  release(canvas: HTMLCanvasElement): void;
  dispose(): void;
}

// The adapter and pipeline are shared, GPU buffers belong to a single pane.
// The last backdrop releases the device, including any queued GPU work.
let shared: Promise<GPUDevice> | undefined;
let users = 0;
export async function acquire(
  onLoss: (reason: Error) => void,
): Promise<Backend> {
  if (navigator.gpu) {
    try {
      const mod = await import("./webgpu.js");
      const creating = (shared ??= navigator.gpu
        .requestAdapter()
        .then((adapter) => {
          if (!adapter) throw new Error("No WebGPU adapter");
          return adapter.requestDevice();
        }));
      const device = await creating;
      const backend = await mod.webgpu(
        device,
        navigator.gpu.getPreferredCanvasFormat(),
        onLoss,
      );
      users++;
      return {
        ...backend,
        dispose() {
          backend.dispose();
          if (!--users && shared === creating) {
            shared = undefined;
            device.destroy();
          }
        },
      };
    } catch {
      if (!users) shared = undefined;
    }
  }
  return (await import("./webgl.js")).webgl(onLoss);
}
