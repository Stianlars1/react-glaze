// WebGPU has no generateMipmap. Each level is drawn from the one above it with
// a linear sampler, which averages 2x2 texels.
const shader = `@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var linearSampler: sampler;
struct Corner { @builtin(position) position:vec4f, @location(0) uv:vec2f };
@vertex fn vs(@builtin(vertex_index) i:u32) -> Corner {
 let p=vec2f(f32((i<<1u)&2u),f32(i&2u));
 return Corner(vec4f(2.*p-1.,0.,1.),vec2f(p.x,1.-p.y));
}
@fragment fn fs(@location(0) uv:vec2f) -> @location(0) vec4f {
 return textureSampleLevel(source,linearSampler,uv,0.);
}`;
const tools = new WeakMap<
  GPUDevice,
  { pipeline: GPURenderPipeline; sampler: GPUSampler }
>();
export function createMipmaps(
  device: GPUDevice,
  encoder: GPUCommandEncoder,
  texture: GPUTexture,
) {
  let tool = tools.get(device);
  if (!tool) {
    const module = device.createShaderModule({ code: shader });
    tool = {
      pipeline: device.createRenderPipeline({
        layout: "auto",
        vertex: { module, entryPoint: "vs" },
        fragment: {
          module,
          entryPoint: "fs",
          targets: [{ format: texture.format }],
        },
      }),
      sampler: device.createSampler({
        // Reading level 0 of a view counts as magnification.
        magFilter: "linear",
        minFilter: "linear",
      }),
    };
    tools.set(device, tool);
  }
  const level = (baseMipLevel: number) =>
    texture.createView({ baseMipLevel, mipLevelCount: 1 });
  for (let i = 1; i < texture.mipLevelCount; i++) {
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        { view: level(i), loadOp: "clear", storeOp: "store" },
      ],
    });
    pass.setPipeline(tool.pipeline);
    pass.setBindGroup(
      0,
      device.createBindGroup({
        layout: tool.pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: level(i - 1) },
          { binding: 1, resource: tool.sampler },
        ],
      }),
    );
    pass.draw(3);
    pass.end();
  }
}
