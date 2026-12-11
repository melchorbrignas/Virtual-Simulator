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
  clickables: THREE.Object3D[];
  teleportSurfaces: THREE.Object3D[];
  teleportPads: THREE.Object3D[];
}

export function buildShipAndBridge(maxAnisotropy: number): BridgeInteractiveRefs {
  const shipRoot = new THREE.Group();
  shipRoot.name = 'OwnShipRoot';

  const clickables: THREE.Object3D[] = [];
  const teleportSurfaces: THREE.Object3D[] = [];
  const teleportPads: THREE.Object3D[] = [];

  // Shared PBR Materials
  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1d2733,
    roughness: 0.55,
    metalness: 0.65,
  });
  const bulkheadMat = new THREE.MeshStandardMaterial({
    color: 0x313d4d,
    roughness: 0.72,
    metalness: 0.25,
  });
  const consoleMat = new THREE.MeshStandardMaterial({
    color: 0x151d28,
    roughness: 0.42,
    metalness: 0.45,
  });
  const deckRubberMat = new THREE.MeshStandardMaterial({
    color: 0x1a222b,
    roughness: 0.88,
    metalness: 0.08,
  });
  const teakMat = new THREE.MeshStandardMaterial({
    color: 0x6b3e22,
    roughness: 0.48,
    metalness: 0.05,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a44a,
    roughness: 0.24,
    metalness: 0.92,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd9e1ea,
    roughness: 0.18,
    metalness: 0.95,
  });
  const hullRedMat = new THREE.MeshStandardMaterial({
    color: 0x7c2020,
    roughness: 0.68,
    metalness: 0.2,
  });
  const hullBlackMat = new THREE.MeshStandardMaterial({
    color: 0x18202c,
    roughness: 0.62,
    metalness: 0.35,
  });
  const hatchCoverMat = new THREE.MeshStandardMaterial({
    color: 0x5c2b29,
    roughness: 0.74,
    metalness: 0.28,
  });
  const craneYellowMat = new THREE.MeshStandardMaterial({
    color: 0xd49622,
    roughness: 0.46,
    metalness: 0.35,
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

  // 4 Cargo Hatch Covers & 3 Deck Cranes
  for (let i = 0; i < 4; i++) {
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(15.5, 1.8, 18), hatchCoverMat);
    hatch.position.set(0, 4.8, -32 - i * 24);
    hatch.castShadow = true;
    hatch.receiveShadow = true;
    hullGroup.add(hatch);

    if (i < 3) {
      const craneGroup = new THREE.Group();
      craneGroup.position.set(0, 4.0, -44 - i * 24);
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 6.5, 12), craneYellowMat);
      pedestal.position.y = 3.2;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 3.2), craneYellowMat);
      cab.position.set(0, 7.2, 0);
      const jib = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 17), craneYellowMat);
      jib.position.set(0, 10.6, -7.2);
      jib.rotation.x = 0.34;
      craneGroup.add(pedestal, cab, jib);
      hullGroup.add(craneGroup);
    }
  }

  // Foremast & Anchor Windlass at Bow
  const foremast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 12, 10), chromeMat);
  foremast.position.set(0, 10.0, -152);
  const yardarm = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.18, 0.18), chromeMat);
  yardarm.position.set(0, 14.2, -152);
  const mastLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  mastLight.position.set(0, 16.1, -152);
  hullGroup.add(foremast, yardarm, mastLight);

  shipRoot.add(hullGroup);

  // =========================================================================
  // 2. BRIDGE HOUSE & INTERIOR (Floor at y = 16.0, Eye level at y = 17.65)
  // =========================================================================
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'BridgeHouse';
  const FLOOR_Y = 16.0;

  // Bridge deck floor (center wheelhouse + port & starboard bridge wings)
  const wheelhouseFloor = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.3, 6.8), deckRubberMat);
  wheelhouseFloor.position.set(0, FLOOR_Y - 0.15, -2.2);
  wheelhouseFloor.receiveShadow = true;
  bridgeGroup.add(wheelhouseFloor);
  teleportSurfaces.push(wheelhouseFloor);

  // Port & Starboard outdoor bridge wings (extending to ±14m!)
  const portWingFloor = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.3, 3.2), steelDarkMat);
  portWingFloor.position.set(-10.45, FLOOR_Y - 0.15, -2.5);
  const stbdWingFloor = portWingFloor.clone();
  stbdWingFloor.position.x = 10.45;
  bridgeGroup.add(portWingFloor, stbdWingFloor);
  teleportSurfaces.push(portWingFloor, stbdWingFloor);

  // Wing safety railings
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
    return g;
  };
  bridgeGroup.add(makeWingRail(-10.45), makeWingRail(10.45));

  // Bridge ceiling & overhead instrument soffit
  const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.35, 7.2), bulkheadMat);
  bridgeRoof.position.set(0, FLOOR_Y + 2.85, -2.2);
  bridgeGroup.add(bridgeRoof);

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

  // Panoramic Window Mullions + Anti-glare angled glass panes
  const mullionPositions = [-6.0, -3.6, -1.2, 1.2, 3.6, 6.0];
  for (const mx of mullionPositions) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.95, 0.18), steelDarkMat);
    mullion.position.set(mx, FLOOR_Y + 1.95, -5.55);
    mullion.rotation.x = 0.14;
    bridgeGroup.add(mullion);
  }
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
  // 5. VIRTUAL BRIDGE CREW (Helmsman, OOW, Lookout)
  // =========================================================================
  const crewGroup = new THREE.Group();
  const makeCrewMember = (x: number, z: number, rotY: number, vestColor: number) => {
    const c = new THREE.Group();
    c.position.set(x, FLOOR_Y, z);
    c.rotation.y = rotY;
    const trouserMat = new THREE.MeshStandardMaterial({ color: 0x17202e, roughness: 0.85 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: vestColor, roughness: 0.72 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd1a384, roughness: 0.65 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });

    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.88, 10), trouserMat);
    legs.position.y = 0.44;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), shirtMat);
    torso.position.y = 1.16;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), skinMat);
    head.position.y = 1.58;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), capMat);
    cap.position.y = 1.67;
    c.add(legs, torso, head, cap);
    return c;
  };
  // Helmsman standing slightly right/behind wheel, OOW at ECDIS, Lookout near port forward window
  crewGroup.add(
    makeCrewMember(-0.75, -2.95, 0.15, 0xe2e8f0),
    makeCrewMember(2.45, -3.55, -0.35, 0xf8fafc),
    makeCrewMember(-4.6, -4.45, 0.1, 0xeab308)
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
      ? 0x6b1d1d
      : v.vesselType === 'pilot'
        ? 0xd97706
        : v.vesselType === 'ferry'
          ? 0xf8fafc
          : 0x1e293b;

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(scaleB, scaleB * 0.42, scaleL * 0.85),
    new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.6, metalness: 0.3 })
  );
  hull.position.y = scaleB * 0.16;
  g.add(hull);

  // Pointed bow (-Z is forward in local ship coordinates!)
  const bow = new THREE.Mesh(
    new THREE.ConeGeometry(scaleB * 0.5, scaleL * 0.2, 4),
    new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.6, metalness: 0.3 })
  );
  bow.rotation.x = -Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.position.set(0, scaleB * 0.16, -scaleL * 0.52);
  g.add(bow);

  // Bridge Superstructure aft
  const house = new THREE.Mesh(
    new THREE.BoxGeometry(scaleB * 0.78, scaleB * 0.65, scaleL * 0.16),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 })
  );
  house.position.set(0, scaleB * 0.65, scaleL * 0.28);
  g.add(house);

  // Cargo blocks for container ships
  if (v.vesselType === 'container') {
    const stackColors = [0x0284c7, 0xd97706, 0x059669, 0xb91c1c];
    for (let i = 0; i < 4; i++) {
      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(scaleB * 0.76, scaleB * 0.32, scaleL * 0.12),
        new THREE.MeshStandardMaterial({ color: stackColors[i % stackColors.length], roughness: 0.65 })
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
