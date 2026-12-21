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
// The last backdrop releases the device, including any queued GPU work. Users
// are counted per device: a lost one is replaced while others still hold it.
interface Shared {
  device: Promise<GPUDevice>;
  users: number;
}
let shared: Shared | undefined;
function open(gpu: GPU): Shared {
  const entry: Shared = {
    users: 0,
    device: gpu.requestAdapter().then((adapter) => {
      if (!adapter) throw new Error("No WebGPU adapter");
      return adapter.requestDevice();
    }),
  };
  const forget = () => {
    if (shared === entry) shared = undefined;
  };
  entry.device.then((device) => device.lost.then(forget), forget);
  return entry;
}
export async function acquire(
  onLoss: (reason: Error) => void,
): Promise<Backend> {
  if (navigator.gpu) {
    let entry: Shared | undefined;
    const release = (device?: GPUDevice) => {
      if (!entry || --entry.users) return;
      if (shared === entry) shared = undefined;
      device?.destroy();
    };
    try {
      const mod = await import("./webgpu.js");
      entry = shared ??= open(navigator.gpu);
      entry.users++;
      const device = await entry.device;
      try {
        const backend = await mod.webgpu(
          device,
          navigator.gpu.getPreferredCanvasFormat(),
          onLoss,
        );
        return {
          ...backend,
          dispose() {
            backend.dispose();
            release(device);
          },
        };
      } catch (error) {
        release(device);
        entry = undefined;
        throw error;
      }
    } catch {
      release();
    }
  }
  return (await import("./webgl.js")).webgl(onLoss);
}
