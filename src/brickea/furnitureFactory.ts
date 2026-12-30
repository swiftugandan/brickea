import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CATALOG, FINISHES } from './catalog';
import { ProceduralMaterialLibrary } from './materials';
import { CatalogItemId, FinishId } from './types';

// Shared geometry cache so every placed furniture copy, ghost preview, and blueprint
// reuses identical GPU vertex buffers with zero per-spawn allocations or memory leaks.
const sharedGeoCache = new Map<string, THREE.BufferGeometry>();

export function disposeSharedGeometryCache(): void {
  sharedGeoCache.forEach((geo) => geo.dispose());
  sharedGeoCache.clear();
}

function cachedGeo(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let geo = sharedGeoCache.get(key);
  if (!geo) {
    geo = build();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    sharedGeoCache.set(key, geo);
  }
  return geo;
}

function normalizeAndMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geos.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
        g.deleteAttribute(attr);
      }
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    raw.dispose();
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) {
    throw new Error('Failed to merge furniture sub-part geometries');
  }
  return merged;
}

function bakedBox(
  w: number,
  h: number,
  d: number,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  if (x !== 0 || y !== 0 || z !== 0) g.translate(x, y, z);
  return g;
}

function bakedCylinder(
  rt: number,
  rb: number,
  h: number,
  segs: number,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  if (x !== 0 || y !== 0 || z !== 0) g.translate(x, y, z);
  return g;
}

function makePartGroup(partId: string): THREE.Group {
  const g = new THREE.Group();
  g.name = partId;
  g.userData.partId = partId;
  return g;
}

function makeMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material | THREE.Material[],
  opts?: { castShadow?: boolean; receiveShadow?: boolean; isAccent?: boolean }
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = opts?.castShadow ?? true;
  mesh.receiveShadow = opts?.receiveShadow ?? true;
  if (opts?.isAccent) {
    mesh.userData.isAccent = true;
  }
  return mesh;
}

/**
 * Builds a realistic multi-part PBR composite THREE.Group for any of the 12 iconic BRICKEA items.
 * Sub-meshes with matching materials inside each assembly step are merged and cached so draw calls
 * stay ultra-low while preserving exact silhouettes, materials, exploded views, and flat-pack steps.
 */
export function buildFurnitureModel(
  catalogId: CatalogItemId,
  finishId: FinishId,
  mats: ProceduralMaterialLibrary,
  isEveningLit = false
): THREE.Group {
  const root = new THREE.Group();
  root.userData.catalogId = catalogId;
  root.userData.finishId = finishId;

  const primaryMat = mats.getFinishMaterial(finishId);
  const darkTrim = mats.darkSteelMat;
  const brass = mats.brassMat;
  const chrome = mats.chromeMat;
  const rubber = mats.rubberMat;

  switch (catalogId) {
    case 'kallax': {
      const W = 0.77, H = 0.77, D = 0.39, T = 0.042, IT = 0.018;

      const base = makePartGroup('base_panel');
      base.add(
        makeMesh(
          cachedGeo('kallax:base_slab', () => bakedBox(W, T, D, 0, T / 2, 0)),
          primaryMat
        ),
        makeMesh(
          cachedGeo('kallax:base_pads', () => {
            const pads: THREE.BufferGeometry[] = [];
            for (const sx of [-0.32, 0.32]) {
              for (const sz of [-0.14, 0.14]) {
                pads.push(bakedCylinder(0.018, 0.018, 0.004, 10, sx, 0.002, sz));
              }
            }
            return normalizeAndMerge(pads);
          }),
          rubber,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(base);

      const cross = makePartGroup('inner_cross');
      cross.add(
        makeMesh(
          cachedGeo('kallax:cross_dividers', () =>
            normalizeAndMerge([
              bakedBox(W - 2 * T, IT, D - 0.008, 0, H / 2, 0),
              bakedBox(IT, H - 2 * T, D - 0.008, 0, H / 2, 0),
            ])
          ),
          primaryMat
        ),
        makeMesh(
          cachedGeo('kallax:cross_pins', () =>
            normalizeAndMerge([
              bakedCylinder(0.006, 0.006, 0.012, 8, -0.33, H / 2, 0, 0, 0, Math.PI / 2),
              bakedCylinder(0.006, 0.006, 0.012, 8, 0.33, H / 2, 0, 0, 0, Math.PI / 2),
            ])
          ),
          brass,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(cross);

      const sides = makePartGroup('side_panels');
      sides.add(
        makeMesh(
          cachedGeo('kallax:sides', () =>
            normalizeAndMerge([
              bakedBox(T, H - 2 * T, D, -W / 2 + T / 2, H / 2, 0),
              bakedBox(T, H - 2 * T, D, W / 2 - T / 2, H / 2, 0),
            ])
          ),
          primaryMat
        )
      );
      root.add(sides);

      const top = makePartGroup('top_panel');
      top.add(
        makeMesh(
          cachedGeo('kallax:top_slab', () => bakedBox(W, T, D, 0, H - T / 2, 0)),
          primaryMat
        ),
        makeMesh(
          cachedGeo('kallax:top_bolts', () => {
            const bolts: THREE.BufferGeometry[] = [];
            for (const bx of [-W / 2 + T / 2, W / 2 - T / 2]) {
              for (const bz of [-0.12, 0.12]) {
                bolts.push(bakedCylinder(0.007, 0.007, 0.004, 6, bx, H + 0.001, bz));
              }
            }
            return normalizeAndMerge(bolts);
          }),
          chrome,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(top);
      break;
    }

    case 'drona': {
      const fabricMat = mats.getFinishMaterial(finishId, 'fabric');
      const W = 0.326, H = 0.326, D = 0.372, wall = 0.012;

      const shell = makePartGroup('shell');
      shell.add(
        makeMesh(
          cachedGeo('drona:shell', () =>
            normalizeAndMerge([
              bakedBox(W, H, wall, 0, H / 2, D / 2 - wall / 2),
              bakedBox(W, H, wall, 0, H / 2, -D / 2 + wall / 2),
              bakedBox(wall, H, D - wall * 2, -W / 2 + wall / 2, H / 2, 0),
              bakedBox(wall, H, D - wall * 2, W / 2 - wall / 2, H / 2, 0),
            ])
          ),
          fabricMat
        )
      );
      root.add(shell);

      const baseInsert = makePartGroup('base_insert');
      baseInsert.add(
        makeMesh(
          cachedGeo('drona:base', () => bakedBox(W - wall * 2, 0.014, D - wall * 2, 0, 0.009, 0)),
          mats.getFinishMaterial('black_brown', 'fabric'),
          { castShadow: false }
        )
      );
      root.add(baseInsert);

      const handle = makePartGroup('handle_trim');
      handle.add(
        makeMesh(
          cachedGeo('drona:loop', () => {
            const loopCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(-0.048, 0.16, D / 2),
              new THREE.Vector3(-0.04, 0.16, D / 2 + 0.022),
              new THREE.Vector3(0.04, 0.16, D / 2 + 0.022),
              new THREE.Vector3(0.048, 0.16, D / 2),
            ]);
            return new THREE.TubeGeometry(loopCurve, 12, 0.007, 6, false);
          }),
          mats.getFinishMaterial('birch', 'fabric'),
          { castShadow: false, isAccent: true }
        ),
        makeMesh(
          cachedGeo('drona:rivets', () =>
            normalizeAndMerge([
              bakedCylinder(0.006, 0.006, 0.006, 8, -0.048, 0.16, D / 2 + 0.003, Math.PI / 2),
              bakedCylinder(0.006, 0.006, 0.006, 8, 0.048, 0.16, D / 2 + 0.003, Math.PI / 2),
            ])
          ),
          brass,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(handle);
      break;
    }

    case 'billy': {
      const W = 0.80, H = 1.82, D = 0.30, T = 0.022;

      const plinth = makePartGroup('plinth_base');
      plinth.add(
        makeMesh(
          cachedGeo('billy:plinth', () =>
            normalizeAndMerge([
              bakedBox(W - T * 2, 0.085, 0.018, 0, 0.0425, D / 2 - 0.025),
              bakedBox(W - T * 2, T, D - 0.01, 0, 0.085 + T / 2, 0),
            ])
          ),
          primaryMat
        )
      );
      root.add(plinth);

      const sides = makePartGroup('side_uprights');
      sides.add(
        makeMesh(
          cachedGeo('billy:sides', () =>
            normalizeAndMerge([
              bakedBox(T, H, D, -W / 2 + T / 2, H / 2, 0),
              bakedBox(T, H, D, W / 2 - T / 2, H / 2, 0),
            ])
          ),
          primaryMat
        )
      );
      root.add(sides);

      const back = makePartGroup('back_board');
      back.add(
        makeMesh(
          cachedGeo('billy:back', () => bakedBox(W - T * 1.4, H - 0.04, 0.008, 0, H / 2 + 0.01, -D / 2 + 0.006)),
          primaryMat
        )
      );
      root.add(back);

      const shelves = makePartGroup('shelves');
      const shelfYs = [0.43, 0.78, 1.13, 1.48];
      shelves.add(
        makeMesh(
          cachedGeo('billy:shelves_wood', () =>
            normalizeAndMerge(shelfYs.map((sy) => bakedBox(W - T * 2, 0.02, D - 0.024, 0, sy, 0.004)))
          ),
          primaryMat
        ),
        makeMesh(
          cachedGeo('billy:shelves_pins', () => {
            const pins: THREE.BufferGeometry[] = [];
            for (const sy of shelfYs) {
              for (const sx of [-W / 2 + T + 0.006, W / 2 - T - 0.006]) {
                pins.push(bakedCylinder(0.004, 0.004, 0.016, 6, sx, sy - 0.012, 0.06, 0, 0, Math.PI / 2));
              }
            }
            return normalizeAndMerge(pins);
          }),
          brass,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(shelves);

      const topCap = makePartGroup('top_cap');
      topCap.add(
        makeMesh(
          cachedGeo('billy:top', () => bakedBox(W - T * 2, T, D, 0, H - T / 2, 0)),
          primaryMat
        )
      );
      root.add(topCap);
      break;
    }

    case 'lack_coffee': {
      const W = 1.18, H = 0.45, D = 0.62, topT = 0.052, legW = 0.052, legH = H - topT;

      const top = makePartGroup('tabletop');
      top.add(
        makeMesh(
          cachedGeo('lack_coffee:slab', () => bakedBox(W, topT, D, 0, H - topT / 2, 0)),
          primaryMat
        ),
        makeMesh(
          cachedGeo('lack_coffee:lip', () => bakedBox(W - 0.02, 0.008, D - 0.02, 0, H - topT - 0.004, 0)),
          darkTrim,
          { castShadow: false, isAccent: true }
        )
      );
      root.add(top);

      const lx = -W / 2 + 0.048;
      const rx = W / 2 - 0.048;
      const z1 = -D / 2 + 0.048;
      const z2 = D / 2 - 0.048;

      const legsLeft = makePartGroup('legs_left');
      legsLeft.add(
        makeMesh(
          cachedGeo('lack_coffee:legs_l', () =>
            normalizeAndMerge([
              bakedBox(legW, legH - 0.008, legW, lx, legH / 2 + 0.004, z1),
              bakedBox(legW, legH - 0.008, legW, lx, legH / 2 + 0.004, z2),
            ])
          ),
          primaryMat
        ),
        makeMesh(
          cachedGeo('lack_coffee:feet_l', () =>
            normalizeAndMerge([
              bakedBox(legW * 0.88, 0.008, legW * 0.88, lx, 0.004, z1),
              bakedBox(legW * 0.88, 0.008, legW * 0.88, lx, 0.004, z2),
            ])
          ),
          rubber,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(legsLeft);

      const legsRight = makePartGroup('legs_right');
      legsRight.add(
        makeMesh(
          cachedGeo('lack_coffee:legs_r', () =>
            normalizeAndMerge([
              bakedBox(legW, legH - 0.008, legW, rx, legH / 2 + 0.004, z1),
              bakedBox(legW, legH - 0.008, legW, rx, legH / 2 + 0.004, z2),
            ])
          ),
          primaryMat
        ),
        makeMesh(
          cachedGeo('lack_coffee:feet_r', () =>
            normalizeAndMerge([
              bakedBox(legW * 0.88, 0.008, legW * 0.88, rx, 0.004, z1),
              bakedBox(legW * 0.88, 0.008, legW * 0.88, rx, 0.004, z2),
            ])
          ),
          rubber,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(legsRight);

      const lowerShelf = makePartGroup('lower_shelf');
      lowerShelf.add(
        makeMesh(
          cachedGeo('lack_coffee:shelf', () => bakedBox(W - 0.14, 0.024, D - 0.14, 0, 0.145, 0)),
          primaryMat
        )
      );
      root.add(lowerShelf);
      break;
    }

    case 'lack_side': {
      const W = 0.55, H = 0.45, D = 0.55, topT = 0.052, legW = 0.052, legH = H - topT;

      const top = makePartGroup('tabletop');
      top.add(
        makeMesh(
          cachedGeo('lack_side:slab', () => bakedBox(W, topT, D, 0, H - topT / 2, 0)),
          primaryMat
        )
      );
      root.add(top);

      const frontLegs = makePartGroup('front_legs');
      frontLegs.add(
        makeMesh(
          cachedGeo('lack_side:legs_f', () =>
            normalizeAndMerge([
              bakedBox(legW, legH - 0.008, legW, -0.23, legH / 2 + 0.004, 0.23),
              bakedBox(legW, legH - 0.008, legW, 0.23, legH / 2 + 0.004, 0.23),
            ])
          ),
          primaryMat
        ),
        makeMesh(
          cachedGeo('lack_side:feet_f', () =>
            normalizeAndMerge([
              bakedBox(legW * 0.88, 0.008, legW * 0.88, -0.23, 0.004, 0.23),
              bakedBox(legW * 0.88, 0.008, legW * 0.88, 0.23, 0.004, 0.23),
            ])
          ),
          rubber,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(frontLegs);

      const rearLegs = makePartGroup('rear_legs');
      rearLegs.add(
        makeMesh(
          cachedGeo('lack_side:legs_r', () =>
            normalizeAndMerge([
              bakedBox(legW, legH - 0.008, legW, -0.23, legH / 2 + 0.004, -0.23),
              bakedBox(legW, legH - 0.008, legW, 0.23, legH / 2 + 0.004, -0.23),
            ])
          ),
          primaryMat
        ),
        makeMesh(
          cachedGeo('lack_side:feet_r', () =>
            normalizeAndMerge([
              bakedBox(legW * 0.88, 0.008, legW * 0.88, -0.23, 0.004, -0.23),
              bakedBox(legW * 0.88, 0.008, legW * 0.88, 0.23, 0.004, -0.23),
            ])
          ),
          rubber,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(rearLegs);
      break;
    }

    case 'poang': {
      const birchMat = mats.birchFrameMat;
      const cushionMat = mats.getFinishMaterial(finishId, 'fabric');

      const buildCantileverGeo = (xPos: number) => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.025, -0.34),
          new THREE.Vector3(0, 0.025, 0.30),
          new THREE.Vector3(0, 0.14, 0.35),
          new THREE.Vector3(0, 0.56, 0.33),
          new THREE.Vector3(0, 0.59, 0.05),
          new THREE.Vector3(0, 0.54, -0.24),
          new THREE.Vector3(0, 0.30, -0.28),
        ]);
        const g = new THREE.TubeGeometry(curve, 26, 0.024, 8, false);
        g.scale(0.75, 1, 1);
        g.translate(xPos * 0.75, 0, 0);
        return g;
      };

      const fLeft = makePartGroup('frame_left');
      fLeft.add(makeMesh(cachedGeo('poang:rail_l', () => buildCantileverGeo(-0.30)), birchMat));
      root.add(fLeft);

      const fRight = makePartGroup('frame_right');
      fRight.add(
        makeMesh(cachedGeo('poang:rail_r', () => buildCantileverGeo(0.30)), birchMat),
        makeMesh(
          cachedGeo('poang:crossbars', () =>
            normalizeAndMerge([
              bakedCylinder(0.014, 0.014, 0.60, 10, 0, 0.04, -0.26, 0, 0, Math.PI / 2),
              bakedCylinder(0.014, 0.014, 0.60, 10, 0, 0.04, 0.24, 0, 0, Math.PI / 2),
              bakedCylinder(0.014, 0.014, 0.60, 10, 0, 0.36, -0.24, 0, 0, Math.PI / 2),
            ])
          ),
          darkTrim,
          { castShadow: false }
        )
      );
      root.add(fRight);

      const seatShell = makePartGroup('seat_shell');
      seatShell.add(
        makeMesh(
          cachedGeo('poang:seat_shell', () =>
            normalizeAndMerge([
              bakedBox(0.54, 0.026, 0.50, 0, 0.34, 0.05, -0.14),
              bakedBox(0.54, 0.62, 0.024, 0, 0.64, -0.23, -0.26),
            ])
          ),
          birchMat
        )
      );
      root.add(seatShell);

      const cushion = makePartGroup('cushion');
      cushion.add(
        makeMesh(
          cachedGeo('poang:cushion', () =>
            normalizeAndMerge([
              bakedBox(0.55, 0.085, 0.50, 0, 0.39, 0.06, -0.14),
              bakedBox(0.55, 0.58, 0.075, 0, 0.66, -0.185, -0.26),
              bakedCylinder(0.055, 0.055, 0.53, 12, 0, 0.90, -0.22, 0, 0, Math.PI / 2),
            ])
          ),
          cushionMat
        )
      );
      root.add(cushion);
      break;
    }

    case 'alex': {
      const W = 0.36, H = 0.70, D = 0.58, T = 0.018;

      const carcass = makePartGroup('carcass');
      carcass.add(
        makeMesh(
          cachedGeo('alex:carcass', () =>
            normalizeAndMerge([
              bakedBox(T, H - 0.02, D, -W / 2 + T / 2, H / 2 + 0.005, 0),
              bakedBox(T, H - 0.02, D, W / 2 - T / 2, H / 2 + 0.005, 0),
              bakedBox(W - T * 2, H - 0.02, T, 0, H / 2 + 0.005, -D / 2 + T / 2),
              bakedBox(W - T * 2, T, D, 0, 0.022, 0),
            ])
          ),
          primaryMat
        ),
        makeMesh(
          cachedGeo('alex:feet', () => {
            const feet: THREE.BufferGeometry[] = [];
            for (const fx of [-0.13, 0.13]) {
              for (const fz of [-0.22, 0.22]) {
                feet.push(bakedCylinder(0.016, 0.016, 0.014, 8, fx, 0.007, fz));
              }
            }
            return normalizeAndMerge(feet);
          }),
          rubber,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(carcass);

      const lowerDrawers = makePartGroup('lower_drawers');
      const lowSpecs: [number, number][] = [
        [0.11, 0.145],
        [0.26, 0.145],
        [0.41, 0.145],
      ];
      lowerDrawers.add(
        makeMesh(
          cachedGeo('alex:low_faces', () =>
            normalizeAndMerge(
              lowSpecs.map(([yc, hh]) => bakedBox(W - T * 2 - 0.006, hh - 0.006, 0.02, 0, yc, D / 2 - 0.012))
            )
          ),
          primaryMat
        ),
        makeMesh(
          cachedGeo('alex:low_pulls', () =>
            normalizeAndMerge(
              lowSpecs.map(([yc, hh]) => bakedBox(0.11, 0.018, 0.008, 0, yc + hh / 2 - 0.016, D / 2 - 0.003))
            )
          ),
          darkTrim,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(lowerDrawers);

      const upperDrawers = makePartGroup('upper_drawers');
      const upSpecs: [number, number][] = [
        [0.535, 0.098],
        [0.635, 0.098],
      ];
      upperDrawers.add(
        makeMesh(
          cachedGeo('alex:up_faces', () =>
            normalizeAndMerge([
              ...upSpecs.map(([yc, hh]) =>
                bakedBox(W - T * 2 - 0.006, hh - 0.006, 0.02, 0, yc, D / 2 - 0.012)
              ),
              bakedBox(W, T, D, 0, H - T / 2, 0),
            ])
          ),
          primaryMat
        ),
        makeMesh(
          cachedGeo('alex:up_pulls', () =>
            normalizeAndMerge(
              upSpecs.map(([yc, hh]) => bakedBox(0.11, 0.018, 0.008, 0, yc + hh / 2 - 0.016, D / 2 - 0.003))
            )
          ),
          darkTrim,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(upperDrawers);
      break;
    }

    case 'linnmon': {
      const W = 1.50, H = 0.042, D = 0.65;

      const core = makePartGroup('core_slab');
      core.add(
        makeMesh(
          cachedGeo('linnmon:slab', () => bakedBox(W, H, D, 0, H / 2, 0)),
          primaryMat
        )
      );
      root.add(core);

      const mounts = makePartGroup('under_mounts');
      mounts.add(
        makeMesh(
          cachedGeo('linnmon:mounts', () => {
            const parts: THREE.BufferGeometry[] = [];
            for (const px of [-0.62, 0.62]) {
              for (const pz of [-0.21, 0.21]) {
                parts.push(bakedBox(0.12, 0.005, 0.12, px, 0.0025, pz));
              }
            }
            parts.push(bakedCylinder(0.032, 0.032, 0.006, 14, 0.45, H + 0.002, -0.22));
            return normalizeAndMerge(parts);
          }),
          darkTrim,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(mounts);
      break;
    }

    case 'raskog': {
      const metalMat = mats.getFinishMaterial(finishId, 'metal');

      const casters = makePartGroup('casters');
      casters.add(
        makeMesh(
          cachedGeo('raskog:wheels', () => {
            const wheels: THREE.BufferGeometry[] = [];
            for (const cx of [-0.14, 0.14]) {
              for (const cz of [-0.18, 0.18]) {
                wheels.push(bakedCylinder(0.022, 0.022, 0.016, 12, cx, 0.022, cz, 0, 0, Math.PI / 2));
              }
            }
            return normalizeAndMerge(wheels);
          }),
          rubber,
          { castShadow: false }
        ),
        makeMesh(
          cachedGeo('raskog:stems', () => {
            const stems: THREE.BufferGeometry[] = [];
            for (const cx of [-0.14, 0.14]) {
              for (const cz of [-0.18, 0.18]) {
                stems.push(bakedCylinder(0.008, 0.008, 0.035, 6, cx, 0.048, cz));
              }
            }
            return normalizeAndMerge(stems);
          }),
          chrome,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(casters);

      const frame = makePartGroup('steel_frame');
      frame.add(
        makeMesh(
          cachedGeo('raskog:frame', () => {
            const tubes: THREE.BufferGeometry[] = [];
            for (const sx of [-0.155, 0.155]) {
              const uCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(sx, 0.06, -0.18),
                new THREE.Vector3(sx, 0.74, -0.18),
                new THREE.Vector3(sx, 0.78, 0),
                new THREE.Vector3(sx, 0.74, 0.18),
                new THREE.Vector3(sx, 0.06, 0.18),
              ]);
              tubes.push(new THREE.TubeGeometry(uCurve, 20, 0.011, 7, false));
            }
            return normalizeAndMerge(tubes);
          }),
          metalMat
        )
      );
      root.add(frame);

      const baskets = makePartGroup('baskets');
      baskets.add(
        makeMesh(
          cachedGeo('raskog:baskets', () => {
            const panels: THREE.BufferGeometry[] = [];
            for (const ty of [0.14, 0.41, 0.67]) {
              panels.push(
                bakedBox(0.30, 0.01, 0.40, 0, ty, 0),
                bakedBox(0.30, 0.072, 0.012, 0, ty + 0.036, 0.194),
                bakedBox(0.30, 0.072, 0.012, 0, ty + 0.036, -0.194),
                bakedBox(0.012, 0.072, 0.40, -0.144, ty + 0.036, 0),
                bakedBox(0.012, 0.072, 0.40, 0.144, ty + 0.036, 0)
              );
            }
            return normalizeAndMerge(panels);
          }),
          metalMat
        )
      );
      root.add(baskets);
      break;
    }

    case 'fado': {
      const collar = makePartGroup('base_collar');
      collar.add(
        makeMesh(
          cachedGeo('fado:base', () => bakedCylinder(0.072, 0.082, 0.038, 18, 0, 0.019, 0)),
          chrome,
          { castShadow: false }
        ),
        makeMesh(
          cachedGeo('fado:bulb', () => {
            const g = new THREE.SphereGeometry(0.028, 10, 8);
            g.translate(0, 0.075, 0);
            return g;
          }),
          mats.lampBulbMat,
          { castShadow: false, receiveShadow: false, isAccent: true }
        )
      );
      root.add(collar);

      const globe = makePartGroup('opal_globe');
      const globeMat = mats.getLampGlobeMaterial(finishId, isEveningLit);
      const sphere = makeMesh(
        cachedGeo('fado:globe', () => {
          const g = new THREE.SphereGeometry(0.128, 22, 16);
          g.translate(0, 0.152, 0);
          return g;
        }),
        globeMat
      );
      sphere.userData.isLampGlobe = true;
      globe.add(sphere);
      root.add(globe);
      break;
    }

    case 'fejka': {
      const potMat = mats.getFinishMaterial(finishId, 'matte');

      const potGroup = makePartGroup('stoneware_pot');
      potGroup.add(
        makeMesh(
          cachedGeo('fejka:pot', () => {
            const pts = [
              new THREE.Vector2(0.0, 0.0),
              new THREE.Vector2(0.092, 0.0),
              new THREE.Vector2(0.118, 0.09),
              new THREE.Vector2(0.126, 0.21),
              new THREE.Vector2(0.122, 0.24),
              new THREE.Vector2(0.108, 0.24),
              new THREE.Vector2(0.104, 0.20),
            ];
            return new THREE.LatheGeometry(pts, 20);
          }),
          potMat
        ),
        makeMesh(
          cachedGeo('fejka:soil', () => bakedCylinder(0.106, 0.098, 0.03, 14, 0, 0.205, 0)),
          mats.soilMat,
          { castShadow: false, isAccent: true }
        )
      );
      root.add(potGroup);

      const foliage = makePartGroup('foliage');
      foliage.add(
        makeMesh(
          cachedGeo('fejka:foliage_merged', () => {
            const leafShape = new THREE.Shape();
            leafShape.moveTo(0, 0);
            leafShape.bezierCurveTo(0.08, 0.04, 0.09, 0.15, 0, 0.21);
            leafShape.bezierCurveTo(-0.09, 0.15, -0.08, 0.04, 0, 0);
            const baseLeaf = new THREE.ShapeGeometry(leafShape, 8);
            const parts: THREE.BufferGeometry[] = [];
            const mat4 = new THREE.Matrix4();
            const quat = new THREE.Quaternion();
            const pos = new THREE.Vector3();
            const scl = new THREE.Vector3();
            const euler = new THREE.Euler();

            for (let i = 0; i < 9; i++) {
              const angle = (i / 9) * Math.PI * 2 + (i % 2) * 0.2;
              const height = 0.24 + (i % 3) * 0.095;
              const spread = 0.09 + (i % 3) * 0.048;
              const stemCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(0, 0.20, 0),
                new THREE.Vector3(
                  Math.cos(angle) * spread * 0.5,
                  0.20 + height * 0.55,
                  Math.sin(angle) * spread * 0.5
                ),
                new THREE.Vector3(Math.cos(angle) * spread, 0.20 + height, Math.sin(angle) * spread),
              ]);
              parts.push(new THREE.TubeGeometry(stemCurve, 7, 0.0055, 5, false));

              const leaf = baseLeaf.clone();
              pos.set(Math.cos(angle) * spread, 0.20 + height, Math.sin(angle) * spread);
              euler.set(0.75 + (i % 3) * 0.18, -angle + Math.PI / 2, 0);
              quat.setFromEuler(euler);
              scl.setScalar(0.8 + (i % 3) * 0.18);
              mat4.compose(pos, quat, scl);
              leaf.applyMatrix4(mat4);
              parts.push(leaf);
            }
            baseLeaf.dispose();
            return normalizeAndMerge(parts);
          }),
          mats.leafMat
        )
      );
      root.add(foliage);
      break;
    }

    case 'stockholm': {
      const accentHex = finishId === 'matte_white' ? '#2A5B8C' : FINISHES[finishId].hex;
      const rugMat = mats.getRugMaterial(accentHex);

      const body = makePartGroup('woven_body');
      body.add(
        makeMesh(
          cachedGeo('stockholm:body', () => bakedBox(2.14, 0.016, 1.50, 0, 0.008, 0)),
          rugMat,
          { castShadow: false, receiveShadow: true }
        )
      );
      root.add(body);

      const fringes = makePartGroup('fringe_ends');
      fringes.add(
        makeMesh(
          cachedGeo('stockholm:fringes_merged', () => {
            const tassels: THREE.BufferGeometry[] = [];
            for (const sx of [-1.095, 1.095]) {
              for (let z = -0.70; z <= 0.70; z += 0.07) {
                tassels.push(bakedBox(0.055, 0.006, 0.014, sx, 0.004, z));
              }
            }
            return normalizeAndMerge(tassels);
          }),
          mats.getFinishMaterial('matte_white', 'fabric'),
          { castShadow: false, receiveShadow: true, isAccent: true }
        )
      );
      root.add(fringes);
      break;
    }
  }

  // Record original assembled local transforms on each sub-part group
  const def = CATALOG[catalogId];
  root.children.forEach((child) => {
    const step = def.assemblySteps.find((s) => s.partId === child.userData.partId);
    child.userData.assembledPos = child.position.clone();
    child.userData.assembledRot = child.rotation.clone();
    if (step) {
      child.userData.explodedOffset = new THREE.Vector3(...step.explodedOffset);
      child.userData.flatPackOffset = new THREE.Vector3(...step.flatPackOffset);
      child.userData.flatPackRot = step.flatPackRot
        ? new THREE.Euler(...step.flatPackRot)
        : new THREE.Euler(0, 0, 0);
    }
  });

  return root;
}

/**
 * Builds a realistic stenciled kraft cardboard BRICKEA flat-pack box
 * reusing cached box & merged strap geometries.
 */
export function buildFlatPackBox(catalogId: CatalogItemId, mats: ProceduralMaterialLibrary): THREE.Group {
  const def = CATALOG[catalogId];
  const [w, h, d] = def.size;
  const boxW = Math.max(0.56, Math.min(1.38, Math.max(w, d) * 0.92));
  const boxD = Math.max(0.42, Math.min(0.84, Math.min(w, d) * 0.95 + 0.14));
  const boxH = Math.max(0.11, Math.min(0.20, h * 0.22));

  const group = new THREE.Group();
  group.name = 'flatpack_box';

  const body = makeMesh(
    cachedGeo(`flatpack:${catalogId}:body`, () => bakedBox(boxW, boxH, boxD, 0, boxH / 2, 0)),
    [
      mats.cardboardMat,
      mats.cardboardMat,
      mats.cardboardStenciledMat,
      mats.cardboardMat,
      mats.cardboardMat,
      mats.cardboardMat,
    ]
  );
  group.add(body);

  const straps = makeMesh(
    cachedGeo(`flatpack:${catalogId}:straps`, () =>
      normalizeAndMerge([
        bakedBox(0.022, boxH + 0.006, boxD + 0.006, -boxW * 0.28, boxH / 2, 0),
        bakedBox(0.022, boxH + 0.006, boxD + 0.006, boxW * 0.28, boxH / 2, 0),
      ])
    ),
    mats.getFinishMaterial('nordic_blue', 'matte'),
    { castShadow: false, isAccent: true }
  );
  group.add(straps);

  return group;
}

/**
 * Builds an animated L-shaped chrome Allen key tool used during flat-pack step assembly.
 */
export function buildAllenKey(mats: ProceduralMaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  const mesh = makeMesh(
    cachedGeo('tool:allen_key', () => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.14, 0),
        new THREE.Vector3(0.015, 0.16, 0),
        new THREE.Vector3(0.095, 0.16, 0),
      ]);
      return new THREE.TubeGeometry(curve, 14, 0.008, 6, false);
    }),
    mats.allenKeyMat,
    { castShadow: false }
  );
  group.add(mesh);
  return group;
}

/**
 * Builds a visible brass cam-lock bracket connecting two fastened furniture pieces.
 */
export function buildCamLockBracket(mats: ProceduralMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.add(
    makeMesh(
      cachedGeo('joint:cam_brass', () => {
        const ring = new THREE.TorusGeometry(0.042, 0.006, 6, 16);
        ring.rotateX(Math.PI / 2);
        return normalizeAndMerge([bakedCylinder(0.036, 0.036, 0.014, 14), ring]);
      }),
      mats.brassMat,
      { castShadow: false, receiveShadow: false }
    ),
    makeMesh(
      cachedGeo('joint:cam_slot', () => bakedBox(0.044, 0.018, 0.009)),
      mats.darkSteelMat,
      { castShadow: false, receiveShadow: false }
    )
  );
  return g;
}

/**
 * Builds a radial soft contact shadow plane sized to an item's footprint using a single shared PlaneGeometry.
 */
export function buildContactShadow(catalogId: CatalogItemId, mats: ProceduralMaterialLibrary): THREE.Mesh {
  const [w, , d] = CATALOG[catalogId].size;
  const plane = new THREE.Mesh(
    cachedGeo('shared:contact_shadow_plane', () => {
      const g = new THREE.PlaneGeometry(1, 1);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    new THREE.MeshBasicMaterial({
      map: mats.contactShadowTex,
      transparent: true,
      opacity: catalogId === 'stockholm' ? 0.18 : 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  plane.scale.set(w * 1.28, 1, d * 1.28);
  plane.position.y = 0.004;
  plane.userData.isAccent = true;
  return plane;
}
