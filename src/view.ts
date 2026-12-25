import * as THREE from 'three/webgpu';
import { relief } from './relief';

/** Drawing layers. Layer 0 is seen by every pass. */
export const LAYER = {
  /** Drawn only into the shadow maps. */
  shadow: 1,
  /** Left out of the pass that feeds ambient occlusion: grass, window frames, distant crowns. */
  detail: 2,
} as const;

/** What the camera sees, with a margin, so lists of plants and cars are rebuilt only after a noticeable move. */
export class View {
  readonly at = new THREE.Vector3(1e9, 0, 0);
  private dir = new THREE.Vector3();
  private fov = 0;
  private aspect = 0;
  private planes = new THREE.Frustum();
  private behind = new THREE.Frustum(); private back = new THREE.Vector3(); private both = false;
  private m = new THREE.Matrix4();
  private d = new THREE.Vector3();

  /** Returns true when the lists have to be rebuilt. */
  /** `rear` is a second camera whose picture needs the same lists, for the mirrors. */
  update(camera: THREE.PerspectiveCamera, rear: THREE.PerspectiveCamera | null = null) {
    const turned = !!rear !== this.both || (rear && rear.getWorldDirection(this.d).dot(this.back) < 0.9976);
    camera.updateMatrixWorld();
    camera.getWorldDirection(this.d);
    if (!turned && camera.position.distanceToSquared(this.at) < 9 && this.d.dot(this.dir) > 0.9976 && Math.abs(camera.fov - this.fov) < 3 && camera.aspect === this.aspect) return false;
    this.at.copy(camera.position); this.dir.copy(this.d); this.fov = camera.fov; this.aspect = camera.aspect;
    this.planes.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    this.both = !!rear;
    if (rear) { rear.getWorldDirection(this.back); this.behind.setFromProjectionMatrix(this.m.multiplyMatrices(rear.projectionMatrix, rear.matrixWorldInverse), rear.coordinateSystem); }
    return true;
  }
  /** Is a ball in the picture? The margin covers 3 m of movement, 4 degrees of turning and 3 of zoom. */
  sees(x: number, y: number, z: number, r: number) {
    y += relief(x, z);
    const far = Math.hypot(x - this.at.x, z - this.at.z), R = r + 3 + far * 0.13;
    const within = (f: THREE.Frustum) => { for (let i = 0; i < 4; i++) { const p = f.planes[i], n = p.normal; if (n.x * x + n.y * y + n.z * z + p.constant < -R) return false; } return true; };
    return within(this.planes) || (this.both && far < 160 && within(this.behind));
  }
}
