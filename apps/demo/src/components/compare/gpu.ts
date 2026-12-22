/** The part of WebGPU used here. TypeScript 5 has no types for it yet. */
interface Device {
  readonly lost: Promise<unknown>;
  destroy(): void;
}
interface AdapterClass {
  prototype: { requestDevice(...args: unknown[]): Promise<Device> };
}

/**
 * Test tools for one frame. They change browser functions, so they must only
 * run inside /compare/pane, before the glass starts. Returns a function that
 * takes the GPU away, as a driver reset would.
 */
export function installGpuTools(hideWebGpu: boolean) {
  const devices = new Set<Device>();
  const contexts = new Set<WebGL2RenderingContext>();
  if (hideWebGpu)
    Object.defineProperty(navigator, "gpu", {
      value: undefined,
      configurable: true,
    });
  else if ("GPUAdapter" in window) {
    const { prototype } = window.GPUAdapter as AdapterClass;
    const { requestDevice } = prototype;
    prototype.requestDevice = async function (...args) {
      const device = await requestDevice.apply(this, args);
      devices.add(device);
      void device.lost.then(() => devices.delete(device));
      return device;
    };
  }
  const { prototype } = HTMLCanvasElement;
  const getContext = prototype.getContext as (
    this: HTMLCanvasElement,
    ...args: unknown[]
  ) => RenderingContext | null;
  prototype.getContext = function (
    this: HTMLCanvasElement,
    ...args: unknown[]
  ) {
    const context = getContext.apply(this, args);
    if (context instanceof WebGL2RenderingContext) contexts.add(context);
    return context;
  } as typeof prototype.getContext;
  return () => {
    for (const device of devices) device.destroy();
    for (const context of contexts) {
      const tool = context.getExtension("WEBGL_lose_context");
      // A context that was replaced after an earlier loss stays lost.
      if (!tool || context.isContextLost()) continue;
      tool.loseContext();
      setTimeout(() => tool.restoreContext(), 300);
    }
  };
}
