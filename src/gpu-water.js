import { effect, frame, init, sampler, surface } from 'vgpu';
import shader from './water.wgsl';

globalThis.GpuWater = class GpuWater {
  /** Rejects when the browser can't run WebGPU. */
  static async open(canvas) {
    const gpu = await init();
    const output = surface(gpu, canvas, { dpr: [1, 1.5] });
    const water = effect(gpu, shader);
    await water.compile(output);
    return new GpuWater(gpu, output, water);
  }

  constructor(gpu, output, water) {
    this.gpu = gpu;
    this.output = output;
    this.water = water;
    this.sampler = sampler(gpu, { magFilter: 'linear', minFilter: 'linear' });
    /** Resolves when the graphics device is gone. */
    this.lost = gpu.lost;
  }

  reflect(picture, layout) {
    if (layout !== this.layout) this.resize(layout);
    this.gpu.gpu.queue.copyExternalImageToTexture({ source: picture }, { texture: this.texture.gpu }, this.size);
  }

  resize(layout) {
    const { width, height, ledge, reflected } = layout;
    const oldTexture = this.texture;
    this.layout = layout;
    this.size = [width, height];
    this.texture = this.gpu.device.createTexture({
      kind: '2d',
      size: this.size,
      format: 'rgba8unorm',
      usage: ['texture_binding', 'copy_dst', 'render_attachment'],
    });
    this.water.set({
      scene_tex: this.texture,
      scene_samp: this.sampler,
      params: { time: 0, width, reach: reflected, ledge: ledge / height },
    });
    oldTexture?.destroy();
  }

  draw(seconds) {
    this.water.set({ params: { time: seconds % 1000 } });
    frame(this.gpu, (pass) => pass.pass(this.output, this.water));
  }
};
