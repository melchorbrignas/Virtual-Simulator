import * as THREE from 'three';
import { BridgeStation, BuoyMark, CoastalLandmark, TrafficVessel } from '../types/maritime';

export interface BridgeInteractiveRefs {
  shipRoot: THREE.Group;
  wheelAssembly: THREE.Group;
  telegraphLever: THREE.Group;
  bowThrusterLever: THREE.Group;
  autopilotBtn: THREE.Mesh;
  eStopBtn: THREE.Mesh;
  wheelHitMesh: THREE.Mesh;
  telegraphHitMesh: THREE.Mesh;
  radarHitMesh: THREE.Mesh;
  ecdisHitMesh: THREE.Mesh;
  radarScreenMesh: THREE.Mesh;
  ecdisScreenMesh: THREE.Mesh;
  conningScreenMesh: THREE.Mesh;
  instructorScreenMesh: THREE.Mesh;
  overheadLights: THREE.PointLight[];
  navLights: THREE.Mesh[];
  radarCanvas: HTMLCanvasElement;
  ecdisCanvas: HTMLCanvasElement;
  conningCanvas: HTMLCanvasElement;
  radarTexture: THREE.CanvasTexture;
  ecdisTexture: THREE.CanvasTexture;
  conningTexture: THREE.CanvasTexture;
  crewGroup: THREE.Group;
  crewMembers: CrewMemberAnimRef[];
  flagPivots: THREE.Group[];
  flagUniforms: { uTime: { value: number }; uWindStrength: { value: number } };
  clickables: THREE.Object3D[];
  teleportSurfaces: THREE.Object3D[];
  teleportPads: THREE.Object3D[];
}

export interface CrewMemberAnimRef {
  root: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  role: 'helmsman' | 'oow' | 'lookout' | 'mate';
  baseRotY: number;
  phase: number;
}

function createSteelPlateCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#9a9a9a';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle brushed metal striations
  for (let y = 0; y < 256; y += 2) {
    const shade = 142 + Math.floor(Math.sin(y * 0.73) * 14 + ((y * 19) % 13));
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, 256, 1);
  }

  // Welded hull plate seams (4x4 panel grid)
  ctx.strokeStyle = '#404040';
  ctx.lineWidth = 3;
  for (let g = 0; g <= 256; g += 64) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(256, g);
    ctx.stroke();
  }

  // Highlight weld bead edge & subtle rivet studs
  ctx.fillStyle = '#cfcfcf';
  for (let gx = 0; gx < 256; gx += 64) {
    for (let gy = 0; gy < 256; gy += 64) {
      for (let r = 8; r < 64; r += 16) {
        ctx.fillRect(gx + 5, gy + r, 2, 2);
        ctx.fillRect(gx + r, gy + 5, 2, 2);
      }
    }
  }
  return canvas;
}

function createDiamondPlateCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#686868';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#d8d8d8';

  for (let y = 8; y < 128; y += 16) {
    for (let x = 8; x < 128; x += 16) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(((x + y) / 16) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4);
      ctx.fillRect(-5, -1.6, 10, 3.2);
      ctx.restore();
    }
  }
  return canvas;
}

export function buildShipAndBridge(maxAnisotropy: number): BridgeInteractiveRefs {
  const shipRoot = new THREE.Group();
  shipRoot.name = 'OwnShipRoot';

  const clickables: THREE.Object3D[] = [];
  const teleportSurfaces: THREE.Object3D[] = [];
  const teleportPads: THREE.Object3D[] = [];

  // Procedural Marine Metal Data Maps
  const steelCanvas = createSteelPlateCanvas();
  const hullPlateTex = new THREE.CanvasTexture(steelCanvas);
  hullPlateTex.wrapS = THREE.RepeatWrapping;
  hullPlateTex.wrapT = THREE.RepeatWrapping;
  hullPlateTex.repeat.set(4, 14);
  hullPlateTex.anisotropy = maxAnisotropy;

  const bulkheadPlateTex = new THREE.CanvasTexture(steelCanvas);
  bulkheadPlateTex.wrapS = THREE.RepeatWrapping;
  bulkheadPlateTex.wrapT = THREE.RepeatWrapping;
  bulkheadPlateTex.repeat.set(5, 2);
  bulkheadPlateTex.anisotropy = maxAnisotropy;

  const diamondTex = new THREE.CanvasTexture(createDiamondPlateCanvas());
  diamondTex.wrapS = THREE.RepeatWrapping;
  diamondTex.wrapT = THREE.RepeatWrapping;
  diamondTex.repeat.set(14, 6);
  diamondTex.anisotropy = maxAnisotropy;

  // Shared Physical Marine Metal Materials
  const steelDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x263342,
    roughness: 0.28,
    metalness: 0.86,
    clearcoat: 0.25,
    clearcoatRoughness: 0.3,
    bumpMap: bulkheadPlateTex,
    bumpScale: 0.025,
    roughnessMap: bulkheadPlateTex,
    envMapIntensity: 1.45,
  });
  const brushedSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0xbcc8d6,
    roughness: 0.22,
    metalness: 0.94,
    anisotropy: 0.78,
    clearcoat: 0.32,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.55,
  });
  const wingSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0x2c3948,
    roughness: 0.34,
    metalness: 0.84,
    bumpMap: diamondTex,
    bumpScale: 0.045,
    roughnessMap: diamondTex,
    envMapIntensity: 1.4,
  });
  const bulkheadMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b495c,
    roughness: 0.34,
    metalness: 0.68,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
    bumpMap: bulkheadPlateTex,
    bumpScale: 0.02,
    envMapIntensity: 1.35,
  });
  const consoleMat = new THREE.MeshPhysicalMaterial({
    color: 0x18212e,
    roughness: 0.26,
    metalness: 0.78,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.45,
  });
  const deckRubberMat = new THREE.MeshStandardMaterial({
    color: 0x1a222b,
    roughness: 0.85,
    metalness: 0.14,
  });
  const teakMat = new THREE.MeshStandardMaterial({
    color: 0x6b3e22,
    roughness: 0.46,
    metalness: 0.05,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0b252,
    roughness: 0.18,
    metalness: 0.96,
    clearcoat: 0.35,
    envMapIntensity: 1.6,
  });
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe4ebf2,
    roughness: 0.14,
    metalness: 0.98,
    anisotropy: 0.65,
    envMapIntensity: 1.65,
  });
  const hullRedMat = new THREE.MeshPhysicalMaterial({
    color: 0x8f2222,
    roughness: 0.30,
    metalness: 0.62,
    clearcoat: 0.55,
    clearcoatRoughness: 0.24,
    bumpMap: hullPlateTex,
    bumpScale: 0.02,
    envMapIntensity: 1.3,
  });
  const hullBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x1f2b38,
    roughness: 0.32,
    metalness: 0.76,
    clearcoat: 0.38,
    clearcoatRoughness: 0.26,
    bumpMap: hullPlateTex,
    bumpScale: 0.032,
    roughnessMap: hullPlateTex,
    envMapIntensity: 1.42,
  });
  const hatchCoverMat = new THREE.MeshPhysicalMaterial({
    color: 0x6b322c,
    roughness: 0.34,
    metalness: 0.74,
    clearcoat: 0.32,
    clearcoatRoughness: 0.28,
    bumpMap: hullPlateTex,
    bumpScale: 0.028,
    envMapIntensity: 1.35,
  });
  const craneYellowMat = new THREE.MeshPhysicalMaterial({
    color: 0xe3a224,
    roughness: 0.26,
    metalness: 0.68,
    clearcoat: 0.58,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.42,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbfe3f7,
    transparent: true,
    opacity: 0.16,
    roughness: 0.08,
    metalness: 0.1,
    depthWrite: false,
  });

  // =========================================================================
  // 1. FORWARD SHIP HULL & FOREDECK (Visible through panoramic bridge windows)
  // =========================================================================
  const hullGroup = new THREE.Group();
  hullGroup.name = 'ForwardHull';

  // Main deck extending forward (-Z is forward!)
  // Bridge eye height is ~18m above waterline; bridge deck is at y = 16.4
  const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(26, 1.5, 130), hullBlackMat);
  mainDeck.position.set(0, 3.2, -72);
  mainDeck.receiveShadow = true;
  hullGroup.add(mainDeck);

  // Tapered bow section
  const bowShape = new THREE.Shape();
  bowShape.moveTo(-13, 0);
  bowShape.lineTo(13, 0);
  bowShape.lineTo(10.5, 18);
  bowShape.lineTo(0, 34);
  bowShape.lineTo(-10.5, 18);
  bowShape.closePath();

  const bowGeo = new THREE.ExtrudeGeometry(bowShape, {
    depth: 7.5,
    bevelEnabled: true,
    bevelThickness: 0.4,
    bevelSize: 0.4,
    bevelSegments: 2,
  });
  bowGeo.rotateX(-Math.PI / 2);
  const bowMesh = new THREE.Mesh(bowGeo, hullBlackMat);
  bowMesh.position.set(0, -3.5, -136);
  bowMesh.castShadow = true;
  bowMesh.receiveShadow = true;
  hullGroup.add(bowMesh);

  // Boot-topping waterline stripe
  const bootStripe = new THREE.Mesh(new THREE.BoxGeometry(26.3, 2.2, 134), hullRedMat);
  bootStripe.position.set(0, 0.2, -73);
  hullGroup.add(bootStripe);

  // Bulwark railings along bow
  const portBulwark = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.1, 128), steelDarkMat);
  portBulwark.position.set(-12.8, 4.5, -72);
  const stbdBulwark = portBulwark.clone();
  stbdBulwark.position.x = 12.8;
  hullGroup.add(portBulwark, stbdBulwark);

  // 4 Cargo Hatch Covers (with corrugated steel ribs) & 3 Hydraulic Metallic Deck Cranes
  for (let i = 0; i < 4; i++) {
    const hatchZ = -32 - i * 24;
    const coaming = new THREE.Mesh(new THREE.BoxGeometry(16.1, 0.75, 18.6), steelDarkMat);
    coaming.position.set(0, 4.15, hatchZ);
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(15.5, 1.5, 18), hatchCoverMat);
    hatch.position.set(0, 4.95, hatchZ);
    hatch.castShadow = true;
    hatch.receiveShadow = true;
    hullGroup.add(coaming, hatch);

    for (let r = -2; r <= 2; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(15.7, 0.16, 0.45), brushedSteelMat);
      rib.position.set(0, 5.75, hatchZ + r * 3.5);
      hullGroup.add(rib);
    }

    if (i < 3) {
      const craneGroup = new THREE.Group();
      craneGroup.position.set(0, 4.0, -44 - i * 24);
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 6.5, 16), craneYellowMat);
      pedestal.position.y = 3.2;
      const slewRing = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 0.35, 16), brushedSteelMat);
      slewRing.position.y = 5.7;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 3.2), craneYellowMat);
      cab.position.set(0, 7.2, 0);
      const jib = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 17), craneYellowMat);
      jib.position.set(0, 10.6, -7.2);
      jib.rotation.x = 0.34;
      const ramBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 4.2, 10), steelDarkMat);
      ramBarrel.position.set(0, 8.2, -1.8);
      ramBarrel.rotation.x = -0.58;
      const ramPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.4, 10), chromeMat);
      ramPiston.position.set(0, 9.6, -3.5);
      ramPiston.rotation.x = -0.58;
      const boomSheave = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 14), brushedSteelMat);
      boomSheave.rotation.z = Math.PI / 2;
      boomSheave.position.set(0, 13.5, -15.0);
      const wireCable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.5, 6), chromeMat);
      wireCable.position.set(0, 11.2, -15.0);
      const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.45), steelDarkMat);
      hookBlock.position.set(0, 8.8, -15.0);
      craneGroup.add(pedestal, slewRing, cab, jib, ramBarrel, ramPiston, boomSheave, wireCable, hookBlock);
      hullGroup.add(craneGroup);
    }
  }

  // Forecastle Steel Anchor Windlass, Chain Bed & Twin Bow Bollards
  const windlassBed = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.65, 2.2), steelDarkMat);
  windlassBed.position.set(0, 4.15, -145);
  const windlassDrumL = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.3, 14), brushedSteelMat);
  windlassDrumL.rotation.z = Math.PI / 2;
  windlassDrumL.position.set(-1.1, 4.75, -145);
  const windlassDrumR = windlassDrumL.clone();
  windlassDrumR.position.x = 1.1;
  hullGroup.add(windlassBed, windlassDrumL, windlassDrumR);

  for (const bx of [-10.2, 10.2]) {
    for (const bz of [-138, -124]) {
      const bollardPlate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 1.5), steelDarkMat);
      bollardPlate.position.set(bx, 4.02, bz);
      const bitt1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.75, 10), brushedSteelMat);
      bitt1.position.set(bx, 4.42, bz - 0.35);
      const bitt2 = bitt1.clone();
      bitt2.position.z = bz + 0.35;
      hullGroup.add(bollardPlate, bitt1, bitt2);
    }
  }

  // Foremast, Bow Jackstaff & University of Cebu Waving Flags
  const flagUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 1.0 },
  };
  const flagPivots: THREE.Group[] = [];

  const flagTex = new THREE.TextureLoader().load('/assets/aistudio/UC_LOGO__1__c23bcfcc.png');
  flagTex.colorSpace = THREE.SRGBColorSpace;
  flagTex.anisotropy = maxAnisotropy;

  const flagMat = new THREE.MeshStandardMaterial({
    map: flagTex,
    roughness: 0.68,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  flagMat.customProgramCacheKey = () => 'uc-waving-flag-v1';
  flagMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = flagUniforms.uTime;
    shader.uniforms.uWindStrength = flagUniforms.uWindStrength;
    shader.vertexShader =
      `uniform float uTime;\nuniform float uWindStrength;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float hoistDist = clamp(uv.x, 0.0, 1.0);
        float w1 = sin(uv.x * 7.5 - uTime * (4.2 + uWindStrength * 2.8)) * 0.28;
        float w2 = cos(uv.x * 13.5 + uv.y * 4.2 - uTime * (6.0 + uWindStrength * 3.4)) * 0.10;
        transformed.z += (w1 + w2) * pow(hoistDist, 1.2) * clamp(uWindStrength, 0.35, 1.85);
        transformed.y -= hoistDist * hoistDist * 0.22 / max(0.55, uWindStrength);`
      );
  };

  const addShipFlag = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    initialYaw: number
  ) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.rotation.y = initialYaw;

    const geo = new THREE.PlaneGeometry(width, height, 24, 14);
    geo.translate(width / 2, 0, 0);
    const mesh = new THREE.Mesh(geo, flagMat);
    mesh.castShadow = true;
    pivot.add(mesh);

    parent.add(pivot);
    flagPivots.push(pivot);
  };

  // 1) Foremast with UC House Flag in direct bridge horizon sightline
  const foremast = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 14.5, 12), chromeMat);
  foremast.position.set(0, 11.2, -152);
  const yardarm = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.20, 0.20), brushedSteelMat);
  yardarm.position.set(0, 14.4, -152);
  const mastFinial = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), brassMat);
  mastFinial.position.set(0, 18.5, -152);
  const mastLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  mastLight.position.set(0, 18.9, -152);
  hullGroup.add(foremast, yardarm, mastFinial, mastLight);
  addShipFlag(hullGroup, 0.12, 16.6, -152, 4.8, 3.2, 0.28);

  // 2) Bow Jackstaff Flagpole right at the vessel stem
  const jackstaff = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 7.2, 10), chromeMat);
  jackstaff.position.set(0, 7.4, -166.8);
  const jackFinial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), brassMat);
  jackFinial.position.set(0, 11.05, -166.8);
  hullGroup.add(jackstaff, jackFinial);
  addShipFlag(hullGroup, 0.08, 9.45, -166.8, 4.2, 2.8, 0.34);

  shipRoot.add(hullGroup);

  // =========================================================================
  // 2. BRIDGE HOUSE & INTERIOR (Floor at y = 16.0, Eye level at y = 17.65)
  // =========================================================================
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'BridgeHouse';
  const FLOOR_Y = 16.0;

  // Bridge deck floor (center wheelhouse + diamond-plate steel port & starboard wings)
  const wheelhouseFloor = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.3, 6.8), deckRubberMat);
  wheelhouseFloor.position.set(0, FLOOR_Y - 0.15, -2.2);
  wheelhouseFloor.receiveShadow = true;
  bridgeGroup.add(wheelhouseFloor);
  teleportSurfaces.push(wheelhouseFloor);

  // Port & Starboard outdoor bridge wings (galvanized diamond-plate steel)
  const portWingFloor = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.3, 3.2), wingSteelMat);
  portWingFloor.position.set(-10.45, FLOOR_Y - 0.15, -2.5);
  const stbdWingFloor = portWingFloor.clone();
  stbdWingFloor.position.x = 10.45;
  bridgeGroup.add(portWingFloor, stbdWingFloor);
  teleportSurfaces.push(portWingFloor, stbdWingFloor);

  // Wing safety railings with brushed stainless stanchions
  const makeWingRail = (xCenter: number) => {
    const g = new THREE.Group();
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.08, 0.08), chromeMat);
    frontRail.position.set(xCenter, FLOOR_Y + 1.05, -4.0);
    const backRail = frontRail.clone();
    backRail.position.z = -1.0;
    const endRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 3.1), chromeMat);
    endRail.position.set(xCenter + (xCenter < 0 ? -4.15 : 4.15), FLOOR_Y + 1.05, -2.5);
    const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.0, 0.14), bulkheadMat);
    frontPanel.position.set(xCenter, FLOOR_Y + 0.5, -4.0);
    g.add(frontRail, backRail, endRail, frontPanel);

    for (let sx = -3.8; sx <= 3.8; sx += 1.9) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.05, 8), brushedSteelMat);
      post.position.set(xCenter + sx, FLOOR_Y + 0.52, -1.0);
      g.add(post);
    }
    return g;
  };
  bridgeGroup.add(makeWingRail(-10.45), makeWingRail(10.45));

  // Bridge ceiling, overhead instrument soffit & Upper Signal Mast with UC Ensign Flag
  const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.35, 7.2), bulkheadMat);
  bridgeRoof.position.set(0, FLOOR_Y + 2.85, -2.2);
  bridgeGroup.add(bridgeRoof);

  const roofMast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 4.6, 10), chromeMat);
  roofMast.position.set(0, FLOOR_Y + 5.3, -2.6);
  const roofMastFinial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), brassMat);
  roofMastFinial.position.set(0, FLOOR_Y + 7.65, -2.6);
  bridgeGroup.add(roofMast, roofMastFinial);
  addShipFlag(bridgeGroup, 0.06, FLOOR_Y + 6.3, -2.6, 3.6, 2.4, 0.25);

  // Aft bulkhead & Chart Table area
  const aftWall = new THREE.Mesh(new THREE.BoxGeometry(12.4, 2.9, 0.25), bulkheadMat);
  aftWall.position.set(0, FLOOR_Y + 1.4, 1.2);
  bridgeGroup.add(aftWall);

  // Side bulkheads with bridge wing doors
  const portSideWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.9, 4.0), bulkheadMat);
  portSideWall.position.set(-6.1, FLOOR_Y + 1.4, -0.8);
  const stbdSideWall = portSideWall.clone();
  stbdSideWall.position.x = 6.1;
  bridgeGroup.add(portSideWall, stbdSideWall);

  // Lower sloped forward bulkhead below panoramic windows
  const lowerFwdWall = new THREE.Mesh(new THREE.BoxGeometry(12.4, 1.05, 0.32), bulkheadMat);
  lowerFwdWall.position.set(0, FLOOR_Y + 0.52, -5.45);
  bridgeGroup.add(lowerFwdWall);

  // Panoramic Window Mullions + Brushed Stainless Storm Grab Rail + Anti-glare angled glass panes
  const mullionPositions = [-6.0, -3.6, -1.2, 1.2, 3.6, 6.0];
  for (const mx of mullionPositions) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.95, 0.18), brushedSteelMat);
    mullion.position.set(mx, FLOOR_Y + 1.95, -5.55);
    mullion.rotation.x = 0.14;
    bridgeGroup.add(mullion);
  }
  const stormGrabRail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 11.4, 10), chromeMat);
  stormGrabRail.rotation.z = Math.PI / 2;
  stormGrabRail.position.set(0, FLOOR_Y + 1.08, -5.22);
  bridgeGroup.add(stormGrabRail);

  const fwdGlass = new THREE.Mesh(new THREE.PlaneGeometry(12.0, 1.85), glassMat);
  fwdGlass.position.set(0, FLOOR_Y + 1.95, -5.54);
  fwdGlass.rotation.x = 0.14;
  bridgeGroup.add(fwdGlass);

  // Overhead Console Strip (Rudder/RPM/Heading repeaters & overhead lights)
  const overheadSoffit = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.38, 0.55), consoleMat);
  overheadSoffit.position.set(0, FLOOR_Y + 2.58, -4.95);
  overheadSoffit.rotation.x = 0.25;
  bridgeGroup.add(overheadSoffit);

  // Port & Starboard Navigation Light Housings + Bridge Wing Lights
  const portNavBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff2222 })
  );
  portNavBulb.position.set(-14.5, FLOOR_Y + 1.35, -3.9);
  const stbdNavBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x22ff55 })
  );
  stbdNavBulb.position.set(14.5, FLOOR_Y + 1.35, -3.9);
  bridgeGroup.add(portNavBulb, stbdNavBulb);
  const navLights = [portNavBulb, stbdNavBulb, mastLight];

  // Subtle red night-vision / warm work overhead bridge lights
  const overheadLight1 = new THREE.PointLight(0xffeedd, 1.8, 9, 1.5);
  overheadLight1.position.set(0, FLOOR_Y + 2.55, -2.5);
  const overheadLight2 = new THREE.PointLight(0x60a5fa, 0.65, 7, 1.5);
  overheadLight2.position.set(0, FLOOR_Y + 2.4, -4.4);
  bridgeGroup.add(overheadLight1, overheadLight2);

  // =========================================================================
  // 3. MAIN BRIDGE CONTROL CONSOLE & INTERACTIVE 3D INSTRUMENTS
  // =========================================================================
  const mainConsole = new THREE.Group();
  mainConsole.position.set(0, FLOOR_Y, -4.55);

  // Center + Left + Right Console Desks
  const centerDesk = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.92, 1.15), consoleMat);
  centerDesk.position.set(0, 0.46, 0);
  centerDesk.castShadow = true;
  centerDesk.receiveShadow = true;
  mainConsole.add(centerDesk);

  // Sloped instrument panel top
  const slopedTop = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.14, 0.95), steelDarkMat);
  slopedTop.position.set(0, 0.96, 0.04);
  slopedTop.rotation.x = 0.24;
  mainConsole.add(slopedTop);

  // --- A. INTERACTIVE 3D STEERING WHEEL (HELM) ---
  const helmStand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.95, 16), steelDarkMat);
  helmStand.position.set(0, 0.48, 0.85);
  mainConsole.add(helmStand);

  const helmColumn = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.34), consoleMat);
  helmColumn.position.set(0, 0.98, 0.85);
  helmColumn.rotation.x = -0.35;
  mainConsole.add(helmColumn);

  const wheelAssembly = new THREE.Group();
  wheelAssembly.position.set(0, 1.06, 1.04);
  wheelAssembly.rotation.x = -0.35;

  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 12, 32), teakMat);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 16), brassMat);
  wheelHub.rotation.x = Math.PI / 2;
  wheelAssembly.add(wheelRim, wheelHub);

  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.48, 8), chromeMat);
    spoke.rotation.z = (i * Math.PI) / 3;
    wheelAssembly.add(spoke);
  }
  // Top brass king-spoke marker so rotation is super clear!
  const kingMarker = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), brassMat);
  kingMarker.position.set(0, 0.24, 0);
  wheelAssembly.add(kingMarker);

  // Invisible simplified raycast hit collider for smooth VR/Mouse wheel grab
  const wheelHitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.29, 0.29, 0.14, 16),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  wheelHitMesh.rotation.x = Math.PI / 2;
  wheelHitMesh.userData = { controlType: 'helm_wheel', label: 'Steering Wheel (Drag Left/Right)' };
  wheelAssembly.add(wheelHitMesh);
  clickables.push(wheelHitMesh);
  mainConsole.add(wheelAssembly);

  // --- B. INTERACTIVE 3D ENGINE TELEGRAPH ---
  const telegraphBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.44), steelDarkMat);
  telegraphBase.position.set(0.72, 1.02, 0.18);
  mainConsole.add(telegraphBase);

  const telegraphSlot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.34), brassMat);
  telegraphSlot.position.set(0.72, 1.13, 0.18);
  mainConsole.add(telegraphSlot);

  const telegraphLever = new THREE.Group();
  telegraphLever.position.set(0.72, 1.12, 0.18);
  const leverArm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 10), chromeMat);
  leverArm.position.y = 0.12;
  const leverHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.13, 12), brassMat);
  leverHandle.rotation.z = Math.PI / 2;
  leverHandle.position.y = 0.24;
  const telegraphHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.34, 0.38),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  telegraphHitMesh.position.y = 0.14;
  telegraphHitMesh.userData = { controlType: 'engine_telegraph', label: 'Engine Telegraph (Click/Drag Ahead-Astern)' };
  telegraphLever.add(leverArm, leverHandle, telegraphHitMesh);
  clickables.push(telegraphHitMesh);
  mainConsole.add(telegraphLever);

  // --- C. BOW THRUSTER LEVER + AUTOPILOT & EMERGENCY STOP BUTTONS ---
  const bowThrusterLever = new THREE.Group();
  bowThrusterLever.position.set(-0.68, 1.1, 0.22);
  const btShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), chromeMat);
  btShaft.position.y = 0.08;
  const btKnob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 12), steelDarkMat);
  btKnob.position.y = 0.16;
  bowThrusterLever.add(btShaft, btKnob);
  mainConsole.add(bowThrusterLever);

  const autopilotBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.4, roughness: 0.3 })
  );
  autopilotBtn.position.set(-0.35, 1.05, 0.32);
  autopilotBtn.userData = { controlType: 'autopilot_btn', label: 'Toggle Autopilot' };
  clickables.push(autopilotBtn);
  mainConsole.add(autopilotBtn);

  const eStopBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.035, 16),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.45, roughness: 0.3 })
  );
  eStopBtn.position.set(1.08, 1.05, 0.32);
  eStopBtn.userData = { controlType: 'estop_btn', label: 'Emergency Stop Engine' };
  clickables.push(eStopBtn);
  mainConsole.add(eStopBtn);

  // --- D. LIVE CANVAS-TEXTURE SCREENS MOUNTED ON BRIDGE CONSOLE ---
  const makeScreen = (w: number, h: number, canvasW: number, canvasH: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    return { canvas, tex, mesh };
  };

  // Radar Screen (Port-center console)
  const radarObj = makeScreen(0.86, 0.62, 512, 384);
  radarObj.mesh.position.set(-1.68, 1.18, -0.08);
  radarObj.mesh.rotation.x = -0.58;
  radarObj.mesh.userData = { controlType: 'open_radar', label: 'Open X-Band ARPA Radar' };
  const radarFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.08), steelDarkMat);
  radarFrame.position.set(-1.68, 1.15, -0.11);
  radarFrame.rotation.x = -0.58;
  clickables.push(radarObj.mesh);
  mainConsole.add(radarFrame, radarObj.mesh);

  // ECDIS Screen (Starboard-center console)
  const ecdisObj = makeScreen(0.92, 0.62, 512, 384);
  ecdisObj.mesh.position.set(1.88, 1.18, -0.08);
  ecdisObj.mesh.rotation.x = -0.58;
  ecdisObj.mesh.userData = { controlType: 'open_ecdis', label: 'Open ECDIS Chart Display' };
  const ecdisFrame = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.68, 0.08), steelDarkMat);
  ecdisFrame.position.set(1.88, 1.15, -0.11);
  ecdisFrame.rotation.x = -0.58;
  clickables.push(ecdisObj.mesh);
  mainConsole.add(ecdisFrame, ecdisObj.mesh);

  // Center Conning Display (Compass, Rudder, RPM, SOG/STW)
  const conningObj = makeScreen(0.82, 0.44, 512, 280);
  conningObj.mesh.position.set(0, 1.15, -0.1);
  conningObj.mesh.rotation.x = -0.64;
  const conningFrame = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.5, 0.07), steelDarkMat);
  conningFrame.position.set(0, 1.12, -0.13);
  conningFrame.rotation.x = -0.64;
  mainConsole.add(conningFrame, conningObj.mesh);

  bridgeGroup.add(mainConsole);

  // =========================================================================
  // 4. CAPTAIN'S CHAIR, CHART TABLE & PELORUS WING REPEATERS
  // =========================================================================
  const makeChair = (x: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, FLOOR_Y, z);
    const leather = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.6, metalness: 0.1 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.45, 14), steelDarkMat);
    base.position.y = 0.22;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.1, 0.52), leather);
    seat.position.y = 0.5;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.68, 0.1), leather);
    back.position.set(0, 0.86, 0.22);
    back.rotation.x = -0.12;
    g.add(base, seat, back);
    return g;
  };
  bridgeGroup.add(makeChair(-2.2, -2.6), makeChair(2.2, -2.6));

  // Chart table aft-starboard
  const chartTable = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.95, 1.1), teakMat);
  chartTable.position.set(3.4, FLOOR_Y + 0.48, -0.2);
  const paperChart = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.85),
    new THREE.MeshStandardMaterial({ color: 0xe6dec8, roughness: 0.9 })
  );
  paperChart.rotation.x = -Math.PI / 2;
  paperChart.position.set(3.4, FLOOR_Y + 0.96, -0.2);
  bridgeGroup.add(chartTable, paperChart);

  // Instructor Monitoring Station aft-port
  const instructorDesk = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.92, 0.72), consoleMat);
  instructorDesk.position.set(-3.4, FLOOR_Y + 0.46, -0.45);
  instructorDesk.castShadow = true;
  instructorDesk.receiveShadow = true;

  const instructorObj = makeScreen(0.9, 0.54, 512, 320);
  instructorObj.mesh.position.set(-3.4, FLOOR_Y + 1.18, -0.42);
  instructorObj.mesh.rotation.x = -0.58;
  const instCtx = instructorObj.canvas.getContext('2d');
  if (instCtx) {
    instCtx.fillStyle = '#07101c';
    instCtx.fillRect(0, 0, 512, 320);
    instCtx.strokeStyle = '#0ea5e9';
    instCtx.lineWidth = 3;
    instCtx.strokeRect(10, 10, 492, 300);
    instCtx.fillStyle = '#38bdf8';
    instCtx.font = 'bold 20px monospace';
    instCtx.fillText('INSTRUCTOR STATION // OOW MONITOR', 28, 46);
    instCtx.fillStyle = '#94a3b8';
    instCtx.font = '15px monospace';
    instCtx.fillText('TRAINING TELEMETRY & FAULT INJECTION', 28, 76);
    instCtx.strokeStyle = '#1e293b';
    instCtx.lineWidth = 2;
    instCtx.strokeRect(26, 98, 220, 184);
    instCtx.strokeRect(266, 98, 220, 184);
    instCtx.fillStyle = '#34d399';
    instCtx.font = 'bold 16px monospace';
    instCtx.fillText('XR TELEPORT NETWORK', 40, 128);
    instCtx.fillStyle = '#e2e8f0';
    instCtx.font = '14px monospace';
    instCtx.fillText('• HELM / ECDIS / RADAR', 40, 160);
    instCtx.fillText('• PORT & STBD WINGS', 40, 188);
    instCtx.fillText('• CAPTAIN CHAIR', 40, 216);
    instCtx.fillText('• INSTRUCTOR CONSOLE', 40, 244);
    instCtx.fillStyle = '#f59e0b';
    instCtx.font = 'bold 16px monospace';
    instCtx.fillText('ASSESSMENT STATUS', 280, 128);
    instCtx.fillStyle = '#e2e8f0';
    instCtx.font = '14px monospace';
    instCtx.fillText('CPA / TCPA WATCH: LIVE', 280, 160);
    instCtx.fillText('TRACK ERROR LOG: ARMED', 280, 188);
    instCtx.fillText('SOUND & VHF LOG: ARMED', 280, 216);
    instCtx.fillText('VR LOCOMOTION: READY', 280, 244);
    instructorObj.tex.needsUpdate = true;
  }
  const instructorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.6, 0.08), steelDarkMat);
  instructorFrame.position.set(-3.4, FLOOR_Y + 1.15, -0.45);
  instructorFrame.rotation.x = -0.58;
  bridgeGroup.add(instructorDesk, instructorFrame, instructorObj.mesh);

  // Bridge Wing Pelorus Compass Repeaters
  for (const wx of [-12.2, 12.2]) {
    const pelorusStand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.15, 14), steelDarkMat);
    pelorusStand.position.set(wx, FLOOR_Y + 0.57, -2.8);
    const pelorusBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.14, 16), brassMat);
    pelorusBowl.position.set(wx, FLOOR_Y + 1.18, -2.8);
    bridgeGroup.add(pelorusStand, pelorusBowl);
  }

  // =========================================================================
  // 4b. META XR TELEPORTATION HOTSPOT PADS (Deck, Wings & Instructor)
  // =========================================================================
  const padSpecs: { stationId: BridgeStation; x: number; z: number; label: string; color: number }[] = [
    { stationId: 'helm', x: 0, z: -2.95, label: 'Teleport: Helm Station', color: 0x38bdf8 },
    { stationId: 'ecdis', x: 1.85, z: -3.55, label: 'Teleport: ECDIS Desk', color: 0x38bdf8 },
    { stationId: 'radar', x: -1.68, z: -3.55, label: 'Teleport: Radar Console', color: 0x38bdf8 },
    { stationId: 'port_wing', x: -12.2, z: -2.2, label: 'Teleport: Port Bridge Wing', color: 0x34d399 },
    { stationId: 'starboard_wing', x: 12.2, z: -2.2, label: 'Teleport: Starboard Bridge Wing', color: 0x34d399 },
    { stationId: 'captain_chair', x: 2.2, z: -2.1, label: "Teleport: Captain's Chair", color: 0x38bdf8 },
    { stationId: 'instructor', x: -3.4, z: 0.35, label: 'Teleport: Instructor Station', color: 0xf59e0b },
  ];

  const padRingGeo = new THREE.RingGeometry(0.28, 0.36, 28);
  padRingGeo.rotateX(-Math.PI / 2);
  const padDiscGeo = new THREE.CircleGeometry(0.26, 24);
  padDiscGeo.rotateX(-Math.PI / 2);
  const padHitGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.06, 16);

  for (const spec of padSpecs) {
    const padGroup = new THREE.Group();
    padGroup.position.set(spec.x, FLOOR_Y + 0.014, spec.z);

    const ringMat = new THREE.MeshBasicMaterial({
      color: spec.color,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const ringMesh = new THREE.Mesh(padRingGeo, ringMat);

    const discMat = new THREE.MeshBasicMaterial({
      color: spec.color,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const discMesh = new THREE.Mesh(padDiscGeo, discMat);

    const hitMesh = new THREE.Mesh(
      padHitGeo,
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.y = 0.02;
    hitMesh.userData = {
      controlType: 'teleport_pad',
      stationId: spec.stationId,
      label: spec.label,
      padX: spec.x,
      padZ: spec.z,
      baseColor: spec.color,
      ringMat,
      discMat,
    };

    padGroup.add(ringMesh, discMesh, hitMesh);
    bridgeGroup.add(padGroup);
    teleportPads.push(hitMesh);
    clickables.push(hitMesh);
  }

  // =========================================================================
  // 5. REALISTIC ARTICULATED BRIDGE CREW (Helmsman, OOW, Lookout, Chief Mate)
  // =========================================================================
  const crewGroup = new THREE.Group();
  const crewMembers: CrewMemberAnimRef[] = [];

  interface CrewSpec {
    role: CrewMemberAnimRef['role'];
    x: number;
    z: number;
    rotY: number;
    shirtHex: number;
    trouserHex: number;
    skinHex: number;
    hairHex: number;
    highVisVest?: boolean;
    officerStripes?: number;
    peakedCap?: boolean;
    heightScale?: number;
    phase: number;
  }

  const makeRealisticCrewMember = (spec: CrewSpec): CrewMemberAnimRef => {
    const root = new THREE.Group();
    root.position.set(spec.x, FLOOR_Y, spec.z);
    root.rotation.y = spec.rotY;
    const hScale = spec.heightScale ?? 1.0;
    root.scale.setScalar(hScale);

    const trouserMat = new THREE.MeshStandardMaterial({ color: spec.trouserHex, roughness: 0.84, metalness: 0.04 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: spec.shirtHex, roughness: 0.72, metalness: 0.03 });
    const skinMat = new THREE.MeshStandardMaterial({ color: spec.skinHex, roughness: 0.58, metalness: 0.02 });
    const hairMat = new THREE.MeshStandardMaterial({ color: spec.hairHex, roughness: 0.78, metalness: 0.05 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f141c, roughness: 0.34, metalness: 0.12 });
    const navyTrimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.12 });
    const goldBraidMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.25, metalness: 0.88 });
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const irisMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });

    // 1. Grounded Shoes & Articulated Left/Right Legs
    for (const side of [-1, 1]) {
      const hipX = side * 0.105;
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.065, 0.24), shoeMat);
      shoe.position.set(hipX, 0.032, -0.04);
      shoe.castShadow = true;

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.44, 12), trouserMat);
      shin.position.set(hipX, 0.26, 0.01);
      shin.castShadow = true;

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.065, 0.44, 12), trouserMat);
      thigh.position.set(hipX, 0.68, 0);
      thigh.castShadow = true;

      root.add(shoe, shin, thigh);
    }

    // Pelvis, Belt & Brass Buckle + VHF Belt Radio
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.155, 0.16, 14), trouserMat);
    pelvis.scale.set(1.16, 1.0, 0.72);
    pelvis.position.y = 0.89;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.169, 0.169, 0.042, 14), shoeMat);
    belt.scale.set(1.16, 1.0, 0.73);
    belt.position.y = 0.945;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.044, 0.025), goldBraidMat);
    buckle.position.set(0, 0.945, -0.125);
    const radioBody = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.10, 0.035), navyTrimMat);
    radioBody.position.set(0.195, 0.94, -0.02);
    const radioAntenna = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.12, 6), shoeMat);
    radioAntenna.position.set(0.205, 1.04, -0.02);
    root.add(pelvis, belt, buckle, radioBody, radioAntenna);

    // 2. Sculpted Torso Pivot (Chest, Collar, Tie / High-Vis Vest, Epaulettes)
    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 0.96, 0);

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.188, 0.148, 0.46, 16), shirtMat);
    chest.scale.set(1.15, 1.0, 0.68);
    chest.position.y = 0.24;
    chest.castShadow = true;
    torsoPivot.add(chest);

    const shoulderYoke = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.30, 8, 12), shirtMat);
    shoulderYoke.rotation.z = Math.PI / 2;
    shoulderYoke.scale.set(0.9, 1.0, 0.92);
    shoulderYoke.position.set(0, 0.43, 0);
    shoulderYoke.castShadow = true;
    torsoPivot.add(shoulderYoke);

    // Shirt collar & necktie
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.086, 0.055, 14), shirtMat);
    collar.position.set(0, 0.48, -0.005);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.28, 0.016), navyTrimMat);
    tie.position.set(0, 0.32, -0.128);
    tie.rotation.x = -0.05;
    torsoPivot.add(collar, tie);

    if (spec.highVisVest) {
      const vestMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.62, metalness: 0.04 });
      const reflectorMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.45 });
      const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.158, 0.41, 16), vestMat);
      vest.scale.set(1.16, 1.0, 0.72);
      vest.position.y = 0.225;
      torsoPivot.add(vest);

      for (const stripeY of [0.13, 0.25]) {
        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.197, 0.182, 0.036, 16), reflectorMat);
        stripe.scale.set(1.17, 1.0, 0.73);
        stripe.position.y = stripeY;
        torsoPivot.add(stripe);
      }
    } else if (spec.officerStripes && spec.officerStripes > 0) {
      for (const side of [-1, 1]) {
        const ep = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.016, 0.052), navyTrimMat);
        ep.position.set(side * 0.165, 0.495, 0);
        ep.rotation.z = -side * 0.14;
        torsoPivot.add(ep);
        for (let st = 0; st < spec.officerStripes; st++) {
          const braid = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.019, 0.054), goldBraidMat);
          braid.position.set(side * (0.145 + st * 0.018), 0.497, 0);
          braid.rotation.z = -side * 0.14;
          torsoPivot.add(braid);
        }
      }
      // Officer chest name badge
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.024, 0.01), navyTrimMat);
      badge.position.set(0.095, 0.34, -0.125);
      torsoPivot.add(badge);
    }

    // 3. Articulated Arms & Hands
    const buildArm = (side: -1 | 1): THREE.Group => {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.235, 0.43, 0);

      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.24, 10), shirtMat);
      sleeve.position.y = -0.11;
      sleeve.castShadow = true;

      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), skinMat);
      elbow.position.y = -0.23;

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.22, 10), skinMat);
      forearm.position.set(0, -0.33, -0.05);
      forearm.rotation.x = 0.45;
      forearm.castShadow = true;

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), skinMat);
      hand.scale.set(0.85, 1.15, 0.65);
      hand.position.set(0, -0.43, -0.11);

      armPivot.add(sleeve, elbow, forearm, hand);
      torsoPivot.add(armPivot);
      return armPivot;
    };

    const leftArmPivot = buildArm(-1);
    const rightArmPivot = buildArm(1);

    // Role-specific hand poses & marine props
    if (spec.role === 'lookout') {
      leftArmPivot.rotation.set(1.05, 0.12, -0.22);
      rightArmPivot.rotation.set(1.05, -0.12, 0.22);
      // 7x50 Marine Binoculars held at eye/upper-chest level
      const binoGroup = new THREE.Group();
      binoGroup.position.set(0, 0.55, -0.24);
      const binoMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.48, metalness: 0.35 });
      const lensMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.12, metalness: 0.85 });
      for (const bx of [-0.036, 0.036]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.13, 12), binoMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.x = bx;
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 12), lensMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(bx, 0, -0.066);
        binoGroup.add(barrel, lens);
      }
      const bridgeBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.04), binoMat);
      binoGroup.add(bridgeBar);
      torsoPivot.add(binoGroup);
    } else if (spec.role === 'oow') {
      // Right hand operating ECDIS trackball, left hand holding clipboard
      rightArmPivot.rotation.set(0.68, -0.18, 0.05);
      leftArmPivot.rotation.set(0.45, 0.2, -0.1);
      const clipboard = new THREE.Mesh(
        new THREE.BoxGeometry(0.20, 0.015, 0.27),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 })
      );
      clipboard.position.set(-0.02, -0.44, -0.17);
      clipboard.rotation.x = 0.35;
      const chartSheet = new THREE.Mesh(
        new THREE.PlaneGeometry(0.17, 0.23),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 })
      );
      chartSheet.rotation.x = -Math.PI / 2;
      chartSheet.position.y = 0.009;
      clipboard.add(chartSheet);
      leftArmPivot.add(clipboard);
    } else if (spec.role === 'helmsman') {
      leftArmPivot.rotation.set(0.55, 0.08, -0.08);
      rightArmPivot.rotation.set(0.55, -0.08, 0.08);
    } else {
      // Chief Mate examining paper nautical chart
      leftArmPivot.rotation.set(0.58, 0.15, -0.08);
      rightArmPivot.rotation.set(0.64, -0.15, 0.08);
    }

    // 4. Neck, Sculpted Head, Facial Features & Officer Peaked Cap
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.49, 0);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.062, 0.10, 12), skinMat);
    neck.position.y = 0.04;
    headPivot.add(neck);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.108, 16, 14), skinMat);
    cranium.scale.set(0.88, 1.08, 0.96);
    cranium.position.y = 0.165;
    cranium.castShadow = true;
    headPivot.add(cranium);

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.086, 12, 10), skinMat);
    jaw.scale.set(0.86, 0.85, 0.92);
    jaw.position.set(0, 0.125, -0.018);
    headPivot.add(jaw);

    const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.028, 4, 8), skinMat);
    nose.position.set(0, 0.165, -0.102);
    nose.rotation.x = -0.22;
    headPivot.add(nose);

    for (const ex of [-0.036, 0.036]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), eyeWhiteMat);
      eye.scale.set(1.1, 0.75, 0.7);
      eye.position.set(ex, 0.184, -0.09);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), irisMat);
      pupil.position.set(ex, 0.184, -0.098);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), skinMat);
      ear.scale.set(0.45, 1.15, 0.75);
      ear.position.set(ex > 0 ? 0.095 : -0.095, 0.165, 0.005);
      headPivot.add(eye, pupil, ear);
    }

    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.111, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairCap.scale.set(0.9, 1.05, 0.98);
    hairCap.position.set(0, 0.178, 0.012);
    hairCap.rotation.x = 0.25;
    headPivot.add(hairCap);

    if (spec.peakedCap) {
      const capCrown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.125, 0.104, 0.055, 16),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.48 })
      );
      capCrown.position.set(0, 0.275, -0.006);
      const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.036, 16), navyTrimMat);
      capBand.position.set(0, 0.24, -0.004);
      const capVisor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.105, 0.112, 0.012, 14, 1, false, -Math.PI * 0.35, Math.PI * 0.7),
        shoeMat
      );
      capVisor.position.set(0, 0.224, -0.055);
      capVisor.rotation.y = Math.PI;
      capVisor.rotation.x = 0.22;
      const capBadge = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), goldBraidMat);
      capBadge.scale.set(1.0, 1.2, 0.5);
      capBadge.position.set(0, 0.258, -0.108);
      headPivot.add(capCrown, capBand, capVisor, capBadge);
    } else {
      // Navy watch / utility cap
      const watchCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.114, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        navyTrimMat
      );
      watchCap.position.set(0, 0.20, 0.0);
      const watchVisor = new THREE.Mesh(
        new THREE.BoxGeometry(0.13, 0.012, 0.065),
        navyTrimMat
      );
      watchVisor.position.set(0, 0.215, -0.11);
      watchVisor.rotation.x = 0.16;
      headPivot.add(watchCap, watchVisor);
    }

    torsoPivot.add(headPivot);
    root.add(torsoPivot);
    crewGroup.add(root);

    return {
      root,
      torsoPivot,
      headPivot,
      leftArmPivot,
      rightArmPivot,
      role: spec.role,
      baseRotY: spec.rotY,
      phase: spec.phase,
    };
  };

  crewMembers.push(
    makeRealisticCrewMember({
      role: 'helmsman',
      x: -0.72,
      z: -3.02,
      rotY: -0.18,
      shirtHex: 0xf1f5f9,
      trouserHex: 0x162030,
      skinHex: 0xd4a17e,
      hairHex: 0x1f1916,
      officerStripes: 1,
      peakedCap: true,
      heightScale: 1.0,
      phase: 0.4,
    }),
    makeRealisticCrewMember({
      role: 'oow',
      x: 2.48,
      z: -3.52,
      rotY: 0.46,
      shirtHex: 0xf8fafc,
      trouserHex: 0x131c2b,
      skinHex: 0xe3b899,
      hairHex: 0x3b2a1e,
      officerStripes: 3,
      peakedCap: true,
      heightScale: 1.03,
      phase: 1.9,
    }),
    makeRealisticCrewMember({
      role: 'lookout',
      x: -4.6,
      z: -4.45,
      rotY: 0.08,
      shirtHex: 0x1e293b,
      trouserHex: 0x17202e,
      skinHex: 0xb9825c,
      hairHex: 0x171412,
      highVisVest: true,
      peakedCap: false,
      heightScale: 0.98,
      phase: 3.1,
    }),
    makeRealisticCrewMember({
      role: 'mate',
      x: 3.02,
      z: -1.05,
      rotY: -2.75,
      shirtHex: 0xe2e8f0,
      trouserHex: 0x162030,
      skinHex: 0xc99672,
      hairHex: 0x475569,
      officerStripes: 4,
      peakedCap: true,
      heightScale: 1.02,
      phase: 4.5,
    })
  );

  bridgeGroup.add(crewGroup);

  shipRoot.add(bridgeGroup);

  return {
    shipRoot,
    wheelAssembly,
    telegraphLever,
    bowThrusterLever,
    autopilotBtn,
    eStopBtn,
    wheelHitMesh,
    telegraphHitMesh,
    radarHitMesh: radarObj.mesh,
    ecdisHitMesh: ecdisObj.mesh,
    radarScreenMesh: radarObj.mesh,
    ecdisScreenMesh: ecdisObj.mesh,
    conningScreenMesh: conningObj.mesh,
    instructorScreenMesh: instructorObj.mesh,
    overheadLights: [overheadLight1, overheadLight2],
    navLights,
    radarCanvas: radarObj.canvas,
    ecdisCanvas: ecdisObj.canvas,
    conningCanvas: conningObj.canvas,
    radarTexture: radarObj.tex,
    ecdisTexture: ecdisObj.tex,
    conningTexture: conningObj.tex,
    crewGroup,
    crewMembers,
    flagPivots,
    flagUniforms,
    clickables,
    teleportSurfaces,
    teleportPads,
  };
}

export function buildWorldObjectsGroup(
  landmarks: CoastalLandmark[],
  buoys: BuoyMark[]
): {
  worldGroup: THREE.Group;
  buoyMeshes: { mesh: THREE.Group; buoy: BuoyMark; lightMesh: THREE.Mesh }[];
  lighthouseBeams: THREE.Group[];
} {
  const worldGroup = new THREE.Group();
  const buoyMeshes: { mesh: THREE.Group; buoy: BuoyMark; lightMesh: THREE.Mesh }[] = [];
  const lighthouseBeams: THREE.Group[] = [];

  const rockMat = new THREE.MeshStandardMaterial({ color: 0x3b483b, roughness: 0.92, metalness: 0.04 });
  const sandMat = new THREE.MeshStandardMaterial({ color: 0x7a7056, roughness: 0.88, metalness: 0.02 });
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x525a63, roughness: 0.85, metalness: 0.12 });
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
  const towerRedMat = new THREE.MeshStandardMaterial({ color: 0xc82828, roughness: 0.55 });

  for (const lm of landmarks) {
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);

    if (lm.type === 'island' || lm.type === 'headland') {
      const base = new THREE.Mesh(
        new THREE.ConeGeometry(lm.radiusM, lm.heightM, 11),
        rockMat
      );
      base.position.y = lm.heightM * 0.42;
      const shore = new THREE.Mesh(
        new THREE.CylinderGeometry(lm.radiusM * 1.02, lm.radiusM * 1.08, 4.5, 12),
        sandMat
      );
      shore.position.y = 1.5;
      g.add(base, shore);
    } else if (lm.type === 'port_pier') {
      const mole = new THREE.Mesh(
        new THREE.BoxGeometry(lm.radiusM * 1.6, lm.heightM, lm.radiusM * 0.55),
        pierMat
      );
      mole.position.y = lm.heightM * 0.45;
      const gantry = new THREE.Mesh(
        new THREE.BoxGeometry(lm.radiusM * 0.18, 22, 14),
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 })
      );
      gantry.position.set(0, lm.heightM + 10, 0);
      g.add(mole, gantry);
    } else if (lm.type === 'lighthouse') {
      const rock = new THREE.Mesh(new THREE.CylinderGeometry(lm.radiusM, lm.radiusM * 1.2, 6, 10), rockMat);
      rock.position.y = 2;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.2, lm.heightM, 12), towerMat);
      shaft.position.y = lm.heightM * 0.5 + 4;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 4.3, lm.heightM * 0.28, 12), towerRedMat);
      band.position.y = lm.heightM * 0.6 + 4;
      const lantern = new THREE.Mesh(
        new THREE.SphereGeometry(2.4, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      lantern.position.y = lm.heightM + 5;

      const beamPivot = new THREE.Group();
      beamPivot.position.y = lm.heightM + 5;
      const beamCone = new THREE.Mesh(
        new THREE.ConeGeometry(28, 260, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beamCone.rotation.z = Math.PI / 2;
      beamCone.position.x = 130;
      beamPivot.add(beamCone);
      lighthouseBeams.push(beamPivot);

      g.add(rock, shaft, band, lantern, beamPivot);
    }

    worldGroup.add(g);
  }

  for (const buoy of buoys) {
    const g = new THREE.Group();
    g.position.set(buoy.x, 0, buoy.z);
    const bodyColor =
      buoy.type === 'port_lateral'
        ? 0xdc2626
        : buoy.type === 'starboard_lateral'
          ? 0x16a34a
          : buoy.type === 'cardinal_north'
            ? 0xfacc15
            : 0xe2e8f0;

    const floatBase = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.8, 2.2, 12),
      new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45, metalness: 0.2 })
    );
    floatBase.position.y = 0.6;
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.9, 4.2, 10),
      new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45 })
    );
    mast.position.y = 3.2;
    const lightMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 8, 8),
      new THREE.MeshBasicMaterial({ color: buoy.lightColor })
    );
    lightMesh.position.y = 5.6;
    g.add(floatBase, mast, lightMesh);
    worldGroup.add(g);
    buoyMeshes.push({ mesh: g, buoy, lightMesh });
  }

  return { worldGroup, buoyMeshes, lighthouseBeams };
}

export function buildTrafficVesselMesh(v: TrafficVessel): THREE.Group {
  const g = new THREE.Group();
  const scaleL = v.lengthM;
  const scaleB = v.beamM;

  const hullColor =
    v.vesselType === 'tanker'
      ? 0x732020
      : v.vesselType === 'pilot'
        ? 0xe07b08
        : v.vesselType === 'ferry'
          ? 0xf8fafc
          : 0x223042;

  const trafficHullMat = new THREE.MeshPhysicalMaterial({
    color: hullColor,
    roughness: 0.32,
    metalness: 0.72,
    clearcoat: 0.42,
    clearcoatRoughness: 0.25,
  });

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(scaleB, scaleB * 0.42, scaleL * 0.85),
    trafficHullMat
  );
  hull.position.y = scaleB * 0.16;
  g.add(hull);

  // Pointed bow (-Z is forward in local ship coordinates!)
  const bow = new THREE.Mesh(
    new THREE.ConeGeometry(scaleB * 0.5, scaleL * 0.2, 4),
    trafficHullMat
  );
  bow.rotation.x = -Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.position.set(0, scaleB * 0.16, -scaleL * 0.52);
  g.add(bow);

  // Bridge Superstructure aft
  const house = new THREE.Mesh(
    new THREE.BoxGeometry(scaleB * 0.78, scaleB * 0.65, scaleL * 0.16),
    new THREE.MeshPhysicalMaterial({
      color: 0xeaf0f6,
      roughness: 0.3,
      metalness: 0.55,
      clearcoat: 0.45,
    })
  );
  house.position.set(0, scaleB * 0.65, scaleL * 0.28);
  g.add(house);

  // Cargo blocks for container ships
  if (v.vesselType === 'container') {
    const stackColors = [0x0284c7, 0xd97706, 0x059669, 0xb91c1c];
    for (let i = 0; i < 4; i++) {
      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(scaleB * 0.76, scaleB * 0.32, scaleL * 0.12),
        new THREE.MeshPhysicalMaterial({
          color: stackColors[i % stackColors.length],
          roughness: 0.36,
          metalness: 0.64,
          clearcoat: 0.25,
        })
      );
      stack.position.set(0, scaleB * 0.48, -scaleL * 0.26 + i * (scaleL * 0.14));
      g.add(stack);
    }
  }

  // COLREG Navigation Lights (Port Red, Starboard Green, Masthead White)
  const portLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff2222 })
  );
  portLight.position.set(-scaleB * 0.44, scaleB * 0.85, scaleL * 0.22);
  const stbdLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x22ff55 })
  );
  stbdLight.position.set(scaleB * 0.44, scaleB * 0.85, scaleL * 0.22);
  const mastLight = new THREE.Mesh(
    new THREE.SphereGeometry(1.0, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  mastLight.position.set(0, scaleB * 1.15, -scaleL * 0.15);
  g.add(portLight, stbdLight, mastLight);

  return g;
}
