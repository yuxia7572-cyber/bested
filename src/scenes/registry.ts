import type { GfxKernel } from '../core/gfx';
import type { CinemaScene, SceneFactory } from './sceneContext';
import { createS01SunlitDesk } from './S01_SunlitDesk';
import { createS02ClearSkyDepth } from './S02_ClearSkyDepth';
import { createS03AlumniStarSea } from './S03_AlumniStarSea';
import { createS04IndustryChain } from './S04_IndustryChain';
import { createS05HumanitiesAndAcademicians } from './S05_HumanitiesAndAcademicians';
import { createS06ShanghaiZhangjiang } from './S06_ShanghaiZhangjiang';
import { createS07DigitalTransformation } from './S07_DigitalTransformation';
import { createS08AiMatchmakingBoard } from './S08_AiMatchmakingBoard';
import { createS09TrafficShiftAndAeo } from './S09_TrafficShiftAndAeo';
import { createS10AeoInfrastructure } from './S10_AeoInfrastructure';
import { createS11ShanghaiDataPolicy } from './S11_ShanghaiDataPolicy';
import { createS12DualCoreManifesto } from './S12_DualCoreManifesto';
import { createS13SupplyExplosion } from './S13_SupplyExplosion';
import { createS14ScissorsGapAndSqueeze } from './S14_ScissorsGapAndSqueeze';
import { createS15SunsetToLighthouse } from './S15_SunsetToLighthouse';
import { createS16GlobalBdTsunami } from './S16_GlobalBdTsunami';
import { createS17ComplianceReefs } from './S17_ComplianceReefs';
import { createS18FourStepBreakthrough } from './S18_FourStepBreakthrough';
import { createS19AiBubbleSixPercent } from './S19_AiBubbleSixPercent';
import { createS20AgentSwarmMountain } from './S20_AgentSwarmMountain';
import { createS21EnterpriseAiOsFourLayers } from './S21_EnterpriseAiOsFourLayers';
import { createS22OneDegreeDivergence } from './S22_OneDegreeDivergence';
import { createS23TrinityPrismAssembly } from './S23_TrinityPrismAssembly';
import { createS24DawnAndPaperOutro } from './S24_DawnAndPaperOutro';

const REGISTRY: Record<string, SceneFactory> = {
  S01: createS01SunlitDesk,
  S02: createS02ClearSkyDepth,
  S03: createS03AlumniStarSea,
  S04: createS04IndustryChain,
  S05: createS05HumanitiesAndAcademicians,
  S06: createS06ShanghaiZhangjiang,
  S07: createS07DigitalTransformation,
  S08: createS08AiMatchmakingBoard,
  S09: createS09TrafficShiftAndAeo,
  S10: createS10AeoInfrastructure,
  S11: createS11ShanghaiDataPolicy,
  S12: createS12DualCoreManifesto,
  S13: createS13SupplyExplosion,
  S14: createS14ScissorsGapAndSqueeze,
  S15: createS15SunsetToLighthouse,
  S16: createS16GlobalBdTsunami,
  S17: createS17ComplianceReefs,
  S18: createS18FourStepBreakthrough,
  S19: createS19AiBubbleSixPercent,
  S20: createS20AgentSwarmMountain,
  S21: createS21EnterpriseAiOsFourLayers,
  S22: createS22OneDegreeDivergence,
  S23: createS23TrinityPrismAssembly,
  S24: createS24DawnAndPaperOutro,
};

export function createSceneById(id: string, gfx: GfxKernel): CinemaScene {
  const factory = REGISTRY[id.toUpperCase()];
  if (!factory) {
    throw new Error(`Unknown CinemaScene ID: ${id}`);
  }
  return factory(gfx);
}
