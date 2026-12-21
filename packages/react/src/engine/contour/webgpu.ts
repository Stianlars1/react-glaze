import { shader } from "./wgsl.js";
import type { Backend } from "./device.js";
import { createMipmaps } from "./mipmaps.js";
// WebGPU's usage flags are constants in the WebGPU IDL. The TypeScript
// DOM types in this workspace expose GPU interfaces without the flag globals.
const textureUsage = 0x02 | 0x04 | 0x10; // COPY_DST | TEXTURE_BINDING | RENDER_ATTACHMENT
const bufferUsage = 0x40 | 0x08; // UNIFORM | COPY_DST
const listeners = new WeakMap<GPUDevice, Set<(e: Error) => void>>();
const gone = new WeakSet<GPUDevice>();
const pipelines = new WeakMap<GPUDevice, Promise<GPURenderPipeline>>();
interface Binding {
  context: GPUCanvasContext;
  buffer: GPUBuffer;
  bind?: GPUBindGroup;
  image?: GPUTexture;
}
export async function webgpu(
  device: GPUDevice,
  format: GPUTextureFormat,
  onLoss: (e: Error) => void,
): Promise<Backend> {
  let pipeline = pipelines.get(device);
  if (!pipeline) {
    const module = device.createShaderModule({ code: shader });
    pipeline = device.createRenderPipelineAsync({
      layout: "auto",
      vertex: { module, entryPoint: "vs_main" },
      fragment: { module, entryPoint: "fs_main", targets: [{ format }] },
    });
    pipelines.set(device, pipeline);
  }
  const program = await pipeline;
  // Its listeners have already been called, so nobody would tell this one.
  if (gone.has(device)) throw new Error("WebGPU device lost");
  const sampler = device.createSampler({
    minFilter: "linear",
    magFilter: "linear",
    mipmapFilter: "linear",
  });
  const views = new Map<HTMLCanvasElement, Binding>();
  let texture: GPUTexture;
  let mipmapped = false;
  const notify = listeners.get(device) ?? new Set<(e: Error) => void>();
  if (!listeners.has(device)) {
    listeners.set(device, notify);
    void device.lost.then((info) => {
      gone.add(device);
      for (const cb of notify)
        cb(new Error("WebGPU device lost: " + info.message));
    });
  }
  notify.add(onLoss);
  function release(canvas: HTMLCanvasElement) {
    const v = views.get(canvas);
    if (v) {
      v.buffer.destroy();
      v.context.unconfigure();
      views.delete(canvas);
    }
  }
  return {
    name: "contour-webgpu",
    upload(image) {
      const width =
        image instanceof HTMLImageElement ? image.naturalWidth : image.width;
      const height =
        image instanceof HTMLImageElement ? image.naturalHeight : image.height;
      if (!texture || texture.width !== width || texture.height !== height) {
        texture?.destroy();
        texture = device.createTexture({
          size: [width, height],
          mipLevelCount: 1 + Math.floor(Math.log2(Math.max(width, height))),
          format: "rgba8unorm",
          usage: textureUsage,
        });
      }
      device.queue.copyExternalImageToTexture({ source: image }, { texture }, [
        width,
        height,
      ]);
      mipmapped = false;
    },
    draw(canvas, params, w, h) {
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const values = new Float32Array(Object.values(params).flat());
      let v = views.get(canvas);
      if (!v) {
        const context = canvas.getContext("webgpu") as GPUCanvasContext | null;
        if (!context) throw Error("WebGPU canvas unavailable");
        context.configure({ device, format, alphaMode: "premultiplied" });
        v = {
          context,
          buffer: device.createBuffer({
            size: values.byteLength,
            usage: bufferUsage,
          }),
        };
        views.set(canvas, v);
      }
      if (v.image !== texture) {
        v.image = texture;
        v.bind = device.createBindGroup({
          layout: program.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: v.buffer } },
            { binding: 1, resource: texture.createView() },
            { binding: 2, resource: sampler },
          ],
        });
      }
      device.queue.writeBuffer(v.buffer, 0, values);
      const encoder = device.createCommandEncoder();
      // Only frosted panes read the smaller levels, once per backdrop upload.
      if (params.material[3] > 0 && !mipmapped) {
        createMipmaps(device, encoder, texture);
        mipmapped = true;
      }
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: v.context.getCurrentTexture().createView(),
            clearValue: [0, 0, 0, 0],
            loadOp: "clear",
            storeOp: "store",
          },
        ],
      });
      pass.setPipeline(program);
      pass.setBindGroup(0, v.bind!);
      pass.draw(3);
      pass.end();
      device.queue.submit([encoder.finish()]);
      return 0;
    },
    release,
    dispose() {
      notify.delete(onLoss);
      for (const canvas of views.keys()) release(canvas);
      texture?.destroy();
    },
  };
}
