---
name: threejs-3d-craftsman
description: Project-level 3D craft constitution for the《上海商帅》pure-Three.js 24-scene concept film. Enforces Macro→Meso→Micro procedural modeling, zero bare-primitive hero geometry, full-duration multi-beat camera choreography, linear-space IBL/shadows/fog, and 3-layer world micro-motion.
---

# Three.js 3D Craftsman Constitution

## 1. Zero Bare Primitives for Hero Subjects
- **Forbidden**: Using a bare `BoxGeometry`, `SphereGeometry`, `CylinderGeometry`, or `PlaneGeometry` as a primary hero monument, architecture piece, or focal prop.
- **Required**: Every hero object must be constructed as a multi-part hierarchical assembly combining `ExtrudeGeometry` (with bevels), `LatheGeometry`, `TubeGeometry` along `CatmullRomCurve3`, chamfered/stepped plinths, inset brass/metallic trim rings, and custom procedural PBR maps (`src/kits/pbrMaterials.ts`).

## 2. Mandatory Macro → Meso → Micro Layering
Every 3D scene must visibly organize depth across three scale tiers:
1. **Macro (Environment & Stage)**: Custom gradient IBL (`gfx.createGradientEnvMap(...)`), grounded architectural floor/waterline/sky dome, coherent fog (`syncSceneFog(scene, profile)`), and directional key light with real `castShadow = true` (`PCFSoftShadowMap`).
2. **Meso (Articulated Assemblies)**: Sculptural hero structures with bevels, ribs, trusses, frames, mullions, or concentric rings that cast and receive real shadows (`castShadow`, `receiveShadow`).
3. **Micro (Surface & Material Detail)**: Procedural canvas albedo/bump/roughness maps (oak planks, brushed metal, frosted porcelain, glacial ice/basalt, cleanroom etched tiles), specular edge highlights, and contact shadow decals.

## 3. Continuous Full-Duration Camera Choreography
- **Forbidden**: Static zero-displacement cameras or cameras that freeze after the first 2–3 seconds.
- **Required**: Every scene's `render(ctx)` must drive `camera.position` and `camera.lookAt` across the entire `durationSec` using multi-beat eased curves (`easeOutCubic`, `easeInOutQuart`, spring-damped offsets, and subtle handheld breathing drift) so the frame remains alive from `localSec = 0` through outgoing transition handoff.

## 4. Three-Layer World Micro-Motion
1. **Foreground Air Layer**: Floating CoC golden dust motes, mist wisps, or underwater caustic particles with gentle parallax drift.
2. **Midground Mechanical/Organic Layer**: Subtle rotation, breathing sway, pulsing emissive conduits, flapping wings, or sliding kinetic modules synced to the 120 BPM master clock (`ctx.beatPhase`).
3. **Far Parallax Layer**: Volumetric god-rays, distant horizon strata, cloud banks, city beacons, or oceanic depth ridges moving in slow parallax behind the hero plane.

## 5. Pure-Code & Linear-Space Discipline
- 100% pure Three.js + procedural `<canvas>` textures + GLSL shaders. Zero external `.glb`, `.gltf`, `.hdr`, `.png`, or `.jpg` runtime assets.
- All WebGL transitions blend in linear light (`srgbToLinear` → blend → `linearToSrgb`).
- Never place CSS `backdrop-filter: blur(...)` overlays on top of the active WebGL canvas.
