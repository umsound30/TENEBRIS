/**
 * Typed rendering presets shared by the scene and environment systems.
 * Vite transpiles this TypeScript module for the browser build.
 */
export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';

export interface RenderQualityPreset {
  readonly ratio: number;
  readonly shadows: boolean;
  readonly mapSize: number;
  readonly rain: number;
  readonly grass: number;
  readonly grassDistance: number;
  readonly anisotropy: number;
}

export const QUALITY_PRESETS: Readonly<Record<QualityLevel, RenderQualityPreset>> = {
  low: {
    ratio: 0.7,
    shadows: false,
    mapSize: 512,
    rain: 450,
    grass: 4500,
    grassDistance: 17,
    anisotropy: 2,
  },
  medium: {
    ratio: 1,
    shadows: true,
    mapSize: 1536,
    rain: 1100,
    grass: 12500,
    grassDistance: 27,
    anisotropy: 4,
  },
  high: {
    ratio: 1.3,
    shadows: true,
    mapSize: 2048,
    rain: 2100,
    grass: 20500,
    grassDistance: 37,
    anisotropy: 8,
  },
  ultra: {
    ratio: 1.5,
    shadows: true,
    mapSize: 4096,
    rain: 3000,
    grass: 28000,
    grassDistance: 48,
    anisotropy: 16,
  },
} as const;

export function resolveQualityPreset(level: string): RenderQualityPreset {
  if (level === 'low' || level === 'medium' || level === 'high' || level === 'ultra') {
    return QUALITY_PRESETS[level];
  }
  return QUALITY_PRESETS.medium;
}
