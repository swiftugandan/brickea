import * as THREE from 'three';
import { FINISHES } from './catalog';
import { FinishId, FloorFinishId, WallColorId } from './types';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class ProceduralMaterialLibrary {
  private maxAnisotropy: number;
  private isSoftwareGl: boolean;
  private textures: THREE.Texture[] = [];
  private finishMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private floorMaterials = new Map<FloorFinishId, THREE.MeshStandardMaterial>();
  private wallMaterials = new Map<WallColorId, THREE.MeshStandardMaterial>();
  private rugMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private lampGlobeMaterials = new Map<string, THREE.MeshPhysicalMaterial>();

  public contactShadowTex: THREE.CanvasTexture;
  public cardboardMat: THREE.MeshStandardMaterial;
  public cardboardStenciledMat: THREE.MeshStandardMaterial;
  public brassMat: THREE.MeshStandardMaterial;
  public chromeMat: THREE.MeshStandardMaterial;
  public darkSteelMat: THREE.MeshStandardMaterial;
  public rubberMat: THREE.MeshStandardMaterial;
  public birchFrameMat: THREE.MeshStandardMaterial;
  public soilMat: THREE.MeshStandardMaterial;
  public leafMat: THREE.MeshStandardMaterial;
  public lampBulbMat: THREE.MeshStandardMaterial;
  public crateMat: THREE.MeshStandardMaterial;
  public ghostValidMat: THREE.MeshStandardMaterial;
  public ghostInvalidMat: THREE.MeshStandardMaterial;
  public blueprintPartMat: THREE.MeshStandardMaterial;
  public allenKeyMat: THREE.MeshStandardMaterial;

  constructor(maxAnisotropy: number, isSoftwareGl: boolean) {
    this.maxAnisotropy = Math.min(maxAnisotropy, 8);
    this.isSoftwareGl = isSoftwareGl;

    this.contactShadowTex = this.createContactShadowTexture();
    this.cardboardMat = this.createCardboardMaterial(false);
    this.cardboardStenciledMat = this.createCardboardMaterial(true);

    this.brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a442,
      roughness: 0.24,
      metalness: 0.88,
    });

    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd8dde2,
      roughness: 0.18,
      metalness: 0.92,
    });

    this.darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x2a2d32,
      roughness: 0.34,
      metalness: 0.78,
    });

    this.rubberMat = new THREE.MeshStandardMaterial({
      color: 0x232528,
      roughness: 0.88,
      metalness: 0.04,
    });

    this.birchFrameMat = this.getFinishMaterial('birch');

    this.soilMat = new THREE.MeshStandardMaterial({
      color: 0x3b2f26,
      roughness: 0.95,
      metalness: 0.0,
    });

    this.leafMat = new THREE.MeshStandardMaterial({
      color: 0x36643f,
      roughness: 0.42,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffc66d,
      emissiveIntensity: 1.4,
    });

    this.crateMat = this.createWeightCrateMaterial();

    this.ghostValidMat = new THREE.MeshStandardMaterial({
      color: 0x0058a3,
      emissive: 0x00437d,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.32,
      roughness: 0.4,
      depthWrite: false,
    });

    this.ghostInvalidMat = new THREE.MeshStandardMaterial({
      color: 0xc93b2b,
      emissive: 0x992418,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.36,
      roughness: 0.4,
      depthWrite: false,
    });

    this.blueprintPartMat = new THREE.MeshStandardMaterial({
      color: 0x1a75c4,
      emissive: 0x0058a3,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.24,
      roughness: 0.3,
      depthWrite: false,
    });

    this.allenKeyMat = new THREE.MeshStandardMaterial({
      color: 0xcfd6de,
      roughness: 0.22,
      metalness: 0.92,
    });
  }

  private registerTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, isColor = true): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.maxAnisotropy;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    this.textures.push(tex);
    return tex;
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(18, 20, 24, 0.58)');
    grad.addColorStop(0.55, 'rgba(18, 20, 24, 0.24)');
    grad.addColorStop(1, 'rgba(18, 20, 24, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(tex);
    return tex;
  }

  private createWoodTexture(baseHex: string, seed: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = 256;
    bumpCanvas.height = 256;
    const bCtx = bumpCanvas.getContext('2d')!;

    const base = new THREE.Color(baseHex);
    const r = Math.round(base.r * 255);
    const g = Math.round(base.g * 255);
    const b = Math.round(base.b * 255);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, 0, 256, 256);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 256);

    const rand = seededRandom(seed);
    for (let i = 0; i < 110; i++) {
      const y = rand() * 256;
      const h = 1 + rand() * 3.5;
      const delta = (rand() - 0.5) * 28;
      ctx.fillStyle = `rgba(${Math.max(0, Math.min(255, r + delta))}, ${Math.max(0, Math.min(255, g + delta))}, ${Math.max(0, Math.min(255, b + delta))}, 0.24)`;
      ctx.fillRect(0, y, 256, h);

      const bv = Math.round(128 + delta * 1.4);
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.3)`;
      bCtx.fillRect(0, y, 256, h);
    }

    // Subtle sinusoidal grain lines
    ctx.strokeStyle = `rgba(${Math.max(0, r - 35)}, ${Math.max(0, g - 35)}, ${Math.max(0, b - 35)}, 0.14)`;
    ctx.lineWidth = 1.2;
    for (let j = 0; j < 26; j++) {
      const baseY = (j / 26) * 256;
      ctx.beginPath();
      for (let x = 0; x <= 256; x += 16) {
        const yy = baseY + Math.sin(x * 0.03 + j) * 2.5;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }

    return {
      map: this.registerTexture(canvas, 1, 1, true),
      bump: this.registerTexture(bumpCanvas, 1, 1, false),
    };
  }

  private createFabricTexture(baseHex: string, seed: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = 128;
    bumpCanvas.height = 128;
    const bCtx = bumpCanvas.getContext('2d')!;

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 128, 128);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 128, 128);

    const rand = seededRandom(seed);
    for (let y = 0; y < 128; y += 4) {
      for (let x = 0; x < 128; x += 4) {
        const light = (x + y) % 8 === 0 ? 14 : -12;
        const jitter = (rand() - 0.5) * 10;
        const v = light + jitter;
        ctx.fillStyle = v > 0 ? `rgba(255,255,255,${v / 220})` : `rgba(0,0,0,${-v / 220})`;
        ctx.fillRect(x, y, 3, 3);
        const bv = Math.round(128 + v * 2.2);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.fillRect(x, y, 3, 3);
      }
    }

    return {
      map: this.registerTexture(canvas, 3, 3, true),
      bump: this.registerTexture(bumpCanvas, 3, 3, false),
    };
  }

  public createRugTexture(accentHex: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 384;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#EAE6DC';
    ctx.fillRect(0, 0, 512, 384);

    // Classic Scandinavian geometric diamond & stripe weave
    ctx.fillStyle = accentHex;
    const stripeH = 42;
    for (let y = 24; y < 360; y += stripeH * 2) {
      ctx.fillRect(28, y, 456, 22);
    }

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 10;
    for (let x = 64; x < 460; x += 72) {
      for (let y = 66; y < 340; y += 84) {
        ctx.beginPath();
        ctx.moveTo(x, y - 20);
        ctx.lineTo(x + 24, y);
        ctx.lineTo(x, y + 20);
        ctx.lineTo(x - 24, y);
        ctx.closePath();
        ctx.stroke();
      }
    }

    // Subtle wool weave overlay
    for (let y = 0; y < 384; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(0, y, 512, 2);
    }

    return this.registerTexture(canvas, 1, 1, true);
  }

  public getRugMaterial(accentHex: string): THREE.MeshStandardMaterial {
    const cached = this.rugMaterials.get(accentHex);
    if (cached) return cached;
    const rugTex = this.createRugTexture(accentHex);
    const mat = new THREE.MeshStandardMaterial({
      map: rugTex,
      roughness: 0.94,
      metalness: 0.0,
    });
    this.rugMaterials.set(accentHex, mat);
    return mat;
  }

  private createCardboardMaterial(stenciled: boolean): THREE.MeshStandardMaterial {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#C8A57B';
    ctx.fillRect(0, 0, 512, 512);

    const rand = seededRandom(stenciled ? 99 : 41);
    for (let i = 0; i < 420; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const w = 10 + rand() * 45;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,244,225,0.09)' : 'rgba(95,66,35,0.09)';
      ctx.fillRect(x, y, w, 2);
    }

    // Packing tape seam
    ctx.fillStyle = 'rgba(168, 132, 92, 0.45)';
    ctx.fillRect(0, 240, 512, 32);

    if (stenciled) {
      // Crisp BRICKEA box graphics
      ctx.strokeStyle = '#2B241E';
      ctx.lineWidth = 5;
      ctx.strokeRect(28, 28, 456, 456);

      ctx.fillStyle = '#0058A3';
      ctx.fillRect(48, 52, 210, 62);
      ctx.fillStyle = '#F2C12E';
      ctx.font = '800 36px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('BRICKEA', 64, 96);

      ctx.fillStyle = '#2B241E';
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.fillText('FLAT-PACK KIT · 041.882', 48, 152);
      ctx.font = '500 18px "DM Sans", sans-serif';
      ctx.fillText('DESIGNED IN SWEDEN · CLICK TO UNBOX', 48, 186);

      // Allen key + furniture icon stencil
      ctx.strokeStyle = '#2B241E';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(350, 390);
      ctx.lineTo(350, 315);
      ctx.lineTo(425, 315);
      ctx.stroke();

      // Barcode lines
      for (let bx = 52; bx < 230; bx += 7) {
        const bw = (bx * 13) % 5 === 0 ? 4 : 2;
        ctx.fillRect(bx, 385, bw, 56);
      }
    }

    const map = this.registerTexture(canvas, 1, 1, true);
    return new THREE.MeshStandardMaterial({
      map,
      roughness: 0.88,
      metalness: 0.0,
    });
  }

  private createWeightCrateMaterial(): THREE.MeshStandardMaterial {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#333840';
    ctx.fillRect(0, 0, 256, 256);

    // Hazard birch-amber stripe border
    ctx.strokeStyle = '#E5A00D';
    ctx.lineWidth = 14;
    ctx.strokeRect(14, 14, 228, 228);

    ctx.fillStyle = '#F7F6F2';
    ctx.font = '700 44px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('15 KG', 128, 128);
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#E5A00D';
    ctx.fillText('LOAD TEST', 128, 168);

    const map = this.registerTexture(canvas, 1, 1, true);
    return new THREE.MeshStandardMaterial({
      map,
      roughness: 0.45,
      metalness: 0.45,
    });
  }

  public getFinishMaterial(finishId: FinishId, surfaceOverride?: 'wood' | 'matte' | 'fabric' | 'metal'): THREE.MeshStandardMaterial {
    const def = FINISHES[finishId];
    const kind = surfaceOverride ?? def.grain;
    const key = `${finishId}:${kind}`;
    const existing = this.finishMaterials.get(key);
    if (existing) return existing;

    let mat: THREE.MeshStandardMaterial;
    if (kind === 'wood') {
      const { map, bump } = this.createWoodTexture(def.hex, finishId.length * 37 + 11);
      mat = new THREE.MeshStandardMaterial({
        map,
        bumpMap: bump,
        bumpScale: 0.004,
        roughness: def.roughness,
        metalness: def.metalness,
      });
    } else if (kind === 'fabric') {
      const { map, bump } = this.createFabricTexture(def.hex, finishId.length * 53 + 7);
      mat = new THREE.MeshStandardMaterial({
        map,
        bumpMap: bump,
        bumpScale: 0.008,
        roughness: 0.9,
        metalness: 0.0,
      });
    } else if (kind === 'metal') {
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.hex),
        roughness: 0.34,
        metalness: 0.62,
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.hex),
        roughness: def.roughness,
        metalness: def.metalness,
      });
    }

    this.finishMaterials.set(key, mat);
    return mat;
  }

  public getLampGlobeMaterial(finishId: FinishId, lit: boolean): THREE.MeshPhysicalMaterial {
    const key = finishId;
    const cached = this.lampGlobeMaterials.get(key);
    if (cached) {
      cached.emissive.set(lit ? '#FFB552' : '#3A3228');
      cached.emissiveIntensity = lit ? 1.35 : 0.14;
      return cached;
    }
    const tintHex = finishId === 'matte_white' ? '#FFFBF0' : FINISHES[finishId].hex;
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(tintHex),
      emissive: new THREE.Color(lit ? '#FFB552' : '#3A3228'),
      emissiveIntensity: lit ? 1.35 : 0.14,
      roughness: 0.28,
      metalness: 0.0,
      clearcoat: this.isSoftwareGl ? 0.2 : 0.7,
      clearcoatRoughness: 0.25,
    });
    this.lampGlobeMaterials.set(key, mat);
    return mat;
  }

  public setLampGlobesLit(lit: boolean): void {
    this.lampGlobeMaterials.forEach((mat) => {
      mat.emissive.set(lit ? '#FFB552' : '#3A3228');
      mat.emissiveIntensity = lit ? 1.35 : 0.14;
    });
  }

  public getFloorMaterial(floorId: FloorFinishId): THREE.MeshStandardMaterial {
    const cached = this.floorMaterials.get(floorId);
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = 512;
    bumpCanvas.height = 512;
    const bCtx = bumpCanvas.getContext('2d')!;
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 512, 512);

    const rand = seededRandom(floorId.length * 101 + 3);
    let roughness = 0.68;

    if (floorId === 'nordic_oak') {
      ctx.fillStyle = '#D9C6A8';
      ctx.fillRect(0, 0, 512, 512);
      const plankH = 64;
      for (let row = 0; row < 8; row++) {
        const y = row * plankH;
        const offset = (row % 2) * 180;
        for (let col = -1; col < 3; col++) {
          const x = col * 256 + offset;
          const tone = (rand() - 0.5) * 16;
          ctx.fillStyle = `rgb(${217 + tone}, ${198 + tone * 0.9}, ${168 + tone * 0.8})`;
          ctx.fillRect(x, y, 254, plankH - 2);
          // Fine grain
          for (let g = 0; g < 16; g++) {
            ctx.fillStyle = `rgba(120, 92, 58, ${0.04 + rand() * 0.05})`;
            ctx.fillRect(x, y + rand() * (plankH - 3), 254, 1.5);
          }
          // Plank seams
          bCtx.fillStyle = '#383838';
          bCtx.fillRect(x, y + plankH - 2, 256, 2);
          bCtx.fillRect(x + 254, y, 2, plankH);
        }
      }
      roughness = 0.62;
    } else if (floorId === 'herringbone') {
      ctx.fillStyle = '#D5BA90';
      ctx.fillRect(0, 0, 512, 512);
      const step = 64;
      for (let y = 0; y < 512; y += step) {
        for (let x = 0; x < 512; x += step) {
          const tone = (rand() - 0.5) * 20;
          ctx.fillStyle = `rgb(${212 + tone}, ${184 + tone * 0.85}, ${142 + tone * 0.7})`;
          ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
          ctx.strokeStyle = 'rgba(110, 82, 48, 0.22)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          if (((x + y) / step) % 2 === 0) {
            ctx.moveTo(x, y);
            ctx.lineTo(x + step, y + step);
          } else {
            ctx.moveTo(x + step, y);
            ctx.lineTo(x, y + step);
          }
          ctx.stroke();
        }
      }
      roughness = 0.58;
    } else if (floorId === 'concrete') {
      ctx.fillStyle = '#C9C9C4';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 600; i++) {
        const x = rand() * 512;
        const y = rand() * 512;
        const rad = 6 + rand() * 28;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(60,62,65,0.04)';
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(90, 92, 95, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 510, 510);
      roughness = 0.44;
    } else {
      // Checkered Terrazzo
      ctx.fillStyle = '#E5E1D8';
      ctx.fillRect(0, 0, 512, 512);
      const chipColors = ['#9A9488', '#C4684B', '#2A5B8C', '#3B3E42', '#D9C6A8', '#7A9480'];
      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = chipColors[Math.floor(rand() * chipColors.length)];
        const x = rand() * 512;
        const y = rand() * 512;
        const s = 3 + rand() * 8;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rand() * Math.PI);
        ctx.fillRect(-s / 2, -s / 3, s, s * 0.65);
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(130, 125, 118, 0.24)';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, 256, 256);
      ctx.strokeRect(256, 0, 256, 256);
      ctx.strokeRect(0, 256, 256, 256);
      ctx.strokeRect(256, 256, 256, 256);
      roughness = 0.36;
    }

    const map = this.registerTexture(canvas, 5, 5, true);
    const bump = this.registerTexture(bumpCanvas, 5, 5, false);
    const mat = new THREE.MeshStandardMaterial({
      map,
      bumpMap: bump,
      bumpScale: 0.005,
      roughness,
      metalness: 0.03,
    });
    this.floorMaterials.set(floorId, mat);
    return mat;
  }

  public getWallMaterial(wallColor: WallColorId): THREE.MeshStandardMaterial {
    const cached = this.wallMaterials.get(wallColor);
    if (cached) return cached;

    const palette: Record<WallColorId, string> = {
      gallery_white: '#F2F0EA',
      warm_greige: '#DFD9CE',
      mist_blue: '#CFDCE5',
      sage_plaster: '#D1DCCF',
    };
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette[wallColor]),
      roughness: 0.88,
      metalness: 0.0,
    });
    this.wallMaterials.set(wallColor, mat);
    return mat;
  }

  public dispose(): void {
    this.textures.forEach((t) => t.dispose());
    this.finishMaterials.forEach((m) => m.dispose());
    this.floorMaterials.forEach((m) => m.dispose());
    this.wallMaterials.forEach((m) => m.dispose());
    this.rugMaterials.forEach((m) => m.dispose());
    this.lampGlobeMaterials.forEach((m) => m.dispose());
    this.cardboardMat.dispose();
    this.cardboardStenciledMat.dispose();
    this.brassMat.dispose();
    this.chromeMat.dispose();
    this.darkSteelMat.dispose();
    this.rubberMat.dispose();
    this.soilMat.dispose();
    this.leafMat.dispose();
    this.lampBulbMat.dispose();
    this.crateMat.dispose();
    this.ghostValidMat.dispose();
    this.ghostInvalidMat.dispose();
    this.blueprintPartMat.dispose();
    this.allenKeyMat.dispose();
  }
}
