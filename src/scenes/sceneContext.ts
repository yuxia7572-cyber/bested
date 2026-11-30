import * as THREE from 'three';
import type { GfxKernel } from '../core/gfx';
import type { PitchFreeFoleyEngine } from '../core/sfx';
import type { SceneRenderProfile } from '../core/timeline';
import type { S3OverlayLayer } from '../core/type';

export type PortalQuadPoints = [
  number, number,
  number, number,
  number, number,
  number, number,
];

export interface SceneUpdateParams {
  t: number; // Local scene time in seconds [0, durationSec]
  dt: number; // Delta time in seconds
  globalSec: number;
  bpm: number;
  width: number;
  height: number;
  profile: SceneRenderProfile;
  overlay: S3OverlayLayer;
  sfx: PitchFreeFoleyEngine;
  gfx: GfxKernel;
}

export interface CinemaScene {
  readonly id: string;
  /** Optional custom matte crop override (e.g., S14 hydraulic dynamic squeeze 16:9 -> 1:1) */
  getMatteOverride?: (t: number, width: number, height: number) => { cropX: number; cropY: number } | undefined;
  /** Optional 4-corner normalized [0..1] portal target quad for projective 3D portal transitions */
  getPortalQuad?: (t: number, width: number, height: number) => PortalQuadPoints | undefined;
  /** Render the 3D/2D scene into the currently bound HDR render target */
  render(params: SceneUpdateParams): void;
  /** Submit all Post-ToneMap sculpted typography blocks into S3OverlayLayer (never bloomed/grayed!) */
  renderOverlay(params: SceneUpdateParams): void;
  /** Optional camera near/far for DepthTexture DoF linearization */
  getCameraRange?: () => { near: number; far: number };
  dispose(): void;
}

export type SceneFactory = (gfx: GfxKernel) => CinemaScene;

/** Apply SceneRenderProfile.fog deterministically onto a Three.js Scene */
export function syncSceneFog(scene: THREE.Scene, profile: SceneRenderProfile): void {
  if (!profile.fog.enabled || profile.fog.mode === 'none' || profile.fog.density <= 0) {
    if (scene.fog) scene.fog = null;
    return;
  }
  const color = new THREE.Color(profile.fog.color);
  if (profile.fog.mode === 'linear') {
    const near = Math.max(4, 0.28 / Math.max(profile.fog.density, 0.002));
    const far = Math.max(near + 12, 1.35 / Math.max(profile.fog.density, 0.002));
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(color);
      scene.fog.near = near;
      scene.fog.far = far;
    } else {
      scene.fog = new THREE.Fog(color, near, far);
    }
  } else {
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(color);
      scene.fog.density = profile.fog.density;
    } else {
      scene.fog = new THREE.FogExp2(color, profile.fog.density);
    }
  }
}

/** Helper to recursively dispose Three.js scene graph cleanly (zero VRAM leak) */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        for (const val of Object.values(m)) {
          if (val && typeof val === 'object' && 'isTexture' in val && (val as THREE.Texture).isTexture) {
            (val as THREE.Texture).dispose();
          }
        }
        m.dispose();
      }
    }
  });
}
