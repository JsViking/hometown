// Development helpers: free camera shots and frame timing from the browser console.
export function attachDev(g: any) {
  const w = window as any;
  // render passes run once per animation tick, so advance the tick by hand when the loop is stopped
  const tick = () => (g.renderer._nodes ?? g.renderer.nodes)?.nodeFrame.update();
  w.game = g;
  w.freeze = () => { g.renderer.setAnimationLoop(null); g.start(); document.exitPointerLock?.(); };
  w.shot = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => {
    for (let i = 0; i < 2; i++) { tick(); g.renderFrom([x, y, z], [tx, ty, tz]); }
  };
  w.bench = async (n = 12) => {
    const q = g.renderer.backend.device?.queue;
    for (let i = 0; i < 3; i++) { tick(); g.frame(1 / 60); }
    await q?.onSubmittedWorkDone();
    const t = performance.now();
    for (let i = 0; i < n; i++) { tick(); g.frame(1 / 60); await q?.onSubmittedWorkDone(); }
    return +((performance.now() - t) / n).toFixed(1);
  };
  // the same from a fixed point, like `shot`: milliseconds per frame, script plus graphics card
  w.costAt = async (at: number[], n = 24) => {
    const q = g.renderer.backend.device?.queue, all: number[] = [];
    for (let i = 0; i < n + 4; i++) {
      const t = performance.now(); tick(); g.renderFrom(at.slice(0, 3), at.slice(3)); await q?.onSubmittedWorkDone();
      if (i >= 4) all.push(performance.now() - t);
    }
    return +all.sort((x, y) => x - y)[n >> 1].toFixed(1);
  };
  // from the driver's place: median milliseconds per frame, script work alone, and script plus graphics card
  w.cost = async (n = 24) => {
    const q = g.renderer.backend.device?.queue, cpu: number[] = [], all: number[] = [];
    for (let i = 0; i < n + 4; i++) {
      const t = performance.now(); tick(); g.frame(1 / 60); const c = performance.now(); await q?.onSubmittedWorkDone();
      if (i >= 4) { cpu.push(c - t); all.push(performance.now() - t); }
    }
    const mid = (a: number[]) => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(1);
    return { cpu: mid(cpu), all: mid(all) };
  };
}
