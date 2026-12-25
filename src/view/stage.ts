import * as THREE from 'three';

import { Assets } from './assets';
import { G } from './globals';
import { Post } from './post';
import { NO_MIRROR } from './scatter';
import { NIGHT_SKY, Sky } from './sky';
import { Lamps, MoonShadow } from './surface';

/** The renderer and everything that outlives a single scene. */

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';

export interface Quality {
  /** Largest device pixel ratio, and samples per pixel. */
  ratio: number;
  samples: number;
  shells: number;
  /** Width of the mirror image; 0 = off. */
  mirror: number;
  density: number;
  shadows: boolean;
  shadowSize: number;
  motes: number;
}

export const QUALITY: Record<QualityLevel, Quality> = {
  low: { ratio: 0.75, samples: 0, shells: 10, mirror: 0, density: 0.35, shadows: false, shadowSize: 1024, motes: 120 },
  medium: { ratio: 1, samples: 2, shells: 18, mirror: 512, density: 0.65, shadows: true, shadowSize: 1024, motes: 240 },
  high: { ratio: 1.5, samples: 4, shells: 30, mirror: 1024, density: 1, shadows: true, shadowSize: 2048, motes: 420 },
  ultra: { ratio: 2, samples: 4, shells: 40, mirror: 1536, density: 1.25, shadows: true, shadowSize: 4096, motes: 600 },
};

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.1, 2600);
  readonly assets = new Assets();
  readonly sky = new Sky();
  readonly lamps = new Lamps();
  readonly post: Post;
  shadow: MoonShadow;
  quality: Quality;
  level: QualityLevel;
  /** Extra factor from the automatic adjustment. */
  scale = 1;
  private width = 1;
  private height = 1;

  constructor(canvas: HTMLCanvasElement, level: QualityLevel = 'high', keep = false) {
    this.level = level;
    this.quality = QUALITY[level];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: keep });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.info.autoReset = false;
    this.camera.layers.enable(NO_MIRROR);
    this.post = new Post(this.renderer, this.quality.samples);
    this.shadow = new MoonShadow(this.quality.shadowSize);
    this.sky.look(NIGHT_SKY);
  }

  async loadCore(): Promise<void> {
    await this.assets.loadCore();
    const { textures } = await import('./surface');
    this.sky.setMoonMap(textures().moon);
  }

  setQuality(level: QualityLevel): void {
    if (level === this.level) return;
    this.level = level;
    this.quality = QUALITY[level];
    this.scale = 1;
    this.shadow.dispose();
    this.shadow = new MoonShadow(this.quality.shadowSize);
    this.resize(this.width, this.height);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
    const ratio = Math.min(this.quality.ratio, Math.max(dpr, this.quality.ratio >= 1.5 ? 1 : this.quality.ratio)) * this.scale;
    this.renderer.setSize(Math.round(this.width * ratio), Math.round(this.height * ratio), false);
    this.post.resize(Math.round(this.width * ratio), Math.round(this.height * ratio), this.quality.samples);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  tick(dt: number): void {
    G.uTime.value += dt;
    this.renderer.info.reset();
  }
}
