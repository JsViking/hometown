/**
 * After a graphics failure the browser may refuse the GPU for a short while,
 * so ask again a few times before settling for WebGL 2.
 */
export async function waitForGPU(gpu: any = (navigator as any).gpu, onRetry = () => {}, pause = 2000, tries = 4): Promise<boolean> {
  if (!gpu) return false;
  for (let i = 0; i < tries; i++) {
    if (i) { onRetry(); await new Promise((r) => setTimeout(r, pause)); }
    try {
      const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
      const device = await adapter?.requestDevice();
      if (device) { device.destroy(); return true; }
    } catch { /* try again */ }
  }
  return false;
}

/**
 * Draws once with every new shader compiled in the background, all at the same time, and returns the unfinished jobs.
 * An ordinary first frame compiles them one after another, which takes about twice as long.
 * Objects whose shader is not ready are simply left out of this frame.
 */
export function compileTogether(renderer: any, draw: () => void) {
  const backend = renderer.backend, own = backend.createRenderPipeline, jobs: Promise<unknown>[] = [];
  backend.createRenderPipeline = (object: unknown, promises: unknown[] | null) => own.call(backend, object, promises ?? jobs);
  try { draw(); } finally { delete backend.createRenderPipeline; }
  return jobs;
}
