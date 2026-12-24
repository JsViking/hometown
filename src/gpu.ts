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
