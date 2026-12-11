import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import {
  BridgeStation,
  BuoyMark,
  CoastalLandmark,
  EnvironmentConfig,
  TelegraphOrder,
  TrafficVessel,
  VesselState,
  Waypoint,
} from '../types/maritime';
import { createOceanMaterial } from '../three/oceanShader';
import {
  BridgeInteractiveRefs,
  buildShipAndBridge,
  buildTrafficVesselMesh,
  buildWorldObjectsGroup,
} from '../three/bridgeBuilder';
import {
  drawConningCanvas,
  drawEcdisCanvas,
  drawRadarCanvas,
} from '../three/canvasInstruments';
import { TELEGRAPH_STEPS } from '../sim/vessels';

interface BridgeViewportProps {
  vesselStateRef: React.MutableRefObject<VesselState>;
  trafficRef: React.MutableRefObject<TrafficVessel[]>;
  envConfig: EnvironmentConfig;
  landmarks: CoastalLandmark[];
  buoys: BuoyMark[];
  waypoints: Waypoint[];
  activeWpIdx: number;
  activeStation: BridgeStation;
  vrComfortVignette: boolean;
  radarRangeNm: number;
  radarGain: number;
  radarSeaClutter: number;
  radarHeadUp: boolean;
  collisionAlarmSeverity?: 'warning' | 'imminent' | null;
  onWheelChange: (deltaDeg: number) => void;
  onCenterHelm?: () => void;
  onTelegraphStep: (order: TelegraphOrder) => void;
  onToggleAutopilot: () => void;
  onEmergencyStop: () => void;
  onOpenInstrument: (panel: 'radar' | 'ecdis') => void;
  onCycleRadarRange?: () => void;
  onToggleRadarMode?: () => void;
  onCycleStation?: () => void;
  onSelectStation?: (station: BridgeStation) => void;
  onSoundWhistle?: () => void;
}

const STATION_OFFSETS: Record<BridgeStation, { pos: THREE.Vector3; yaw: number; pitch: number }> = {
  helm: { pos: new THREE.Vector3(0, 17.65, -2.95), yaw: 0, pitch: -0.08 },
  ecdis: { pos: new THREE.Vector3(1.85, 17.65, -3.55), yaw: -0.1, pitch: -0.25 },
  radar: { pos: new THREE.Vector3(-1.68, 17.65, -3.55), yaw: 0.1, pitch: -0.25 },
  port_wing: { pos: new THREE.Vector3(-12.2, 17.65, -2.2), yaw: 0.35, pitch: -0.05 },
  starboard_wing: { pos: new THREE.Vector3(12.2, 17.65, -2.2), yaw: -0.35, pitch: -0.05 },
  captain_chair: { pos: new THREE.Vector3(2.2, 17.6, -2.1), yaw: 0.18, pitch: -0.04 },
  instructor: { pos: new THREE.Vector3(-3.4, 17.65, 0.35), yaw: -0.14, pitch: -0.06 },
  chase: { pos: new THREE.Vector3(0, 38, 115), yaw: 0, pitch: -0.2 },
};

export function BridgeViewport({
  vesselStateRef,
  trafficRef,
  envConfig,
  landmarks,
  buoys,
  waypoints,
  activeWpIdx,
  activeStation,
  vrComfortVignette,
  radarRangeNm,
  radarGain,
  radarSeaClutter,
  radarHeadUp,
  collisionAlarmSeverity,
  onWheelChange,
  onCenterHelm,
  onTelegraphStep,
  onToggleAutopilot,
  onEmergencyStop,
  onOpenInstrument,
  onCycleRadarRange,
  onToggleRadarMode,
  onCycleStation,
  onSelectStation,
  onSoundWhistle,
}: BridgeViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [xrSupported, setXrSupported] = useState(false);
  const [xrActive, setXrActive] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const propsRef = useRef({
    envConfig,
    waypoints,
    activeWpIdx,
    activeStation,
    radarRangeNm,
    radarGain,
    radarSeaClutter,
    radarHeadUp,
    collisionAlarmSeverity,
    onWheelChange,
    onCenterHelm,
    onTelegraphStep,
    onToggleAutopilot,
    onEmergencyStop,
    onOpenInstrument,
    onCycleRadarRange,
    onToggleRadarMode,
    onCycleStation,
    onSelectStation,
    onSoundWhistle,
  });
  propsRef.current = {
    envConfig,
    waypoints,
    activeWpIdx,
    activeStation,
    radarRangeNm,
    radarGain,
    radarSeaClutter,
    radarHeadUp,
    collisionAlarmSeverity,
    onWheelChange,
    onCenterHelm,
    onTelegraphStep,
    onToggleAutopilot,
    onEmergencyStop,
    onOpenInstrument,
    onCycleRadarRange,
    onToggleRadarMode,
    onCycleStation,
    onSelectStation,
    onSoundWhistle,
  };

  const worldRefs = useRef<{
    scene: THREE.Scene;
    worldGroup: THREE.Group | null;
    trafficMeshes: Map<string, THREE.Group>;
    buoyMeshes: { mesh: THREE.Group; buoy: BuoyMark; lightMesh: THREE.Mesh }[];
    lighthouseBeams: THREE.Group[];
  }>({
    scene: new THREE.Scene(),
    worldGroup: null,
    trafficMeshes: new Map(),
    buoyMeshes: [],
    lighthouseBeams: [],
  });

  // Reset camera look offset when switching station
  const lookOffsetRef = useRef({ yaw: 0, pitch: 0, walkX: 0, walkZ: 0 });
  useEffect(() => {
    lookOffsetRef.current = { yaw: 0, pitch: 0, walkX: 0, walkZ: 0 };
  }, [activeStation]);

  // Check WebXR availability for Meta Quest 3 Browser
  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'xr' in navigator && navigator.xr) {
      navigator.xr
        .isSessionSupported('immersive-vr')
        .then((supported) => setXrSupported(supported))
        .catch(() => setXrSupported(false));
    }
  }, []);

  // Rebuild coastal landmarks & buoys whenever environment changes
  useEffect(() => {
    const { scene, worldGroup } = worldRefs.current;
    if (worldGroup) {
      scene.remove(worldGroup);
    }
    const built = buildWorldObjectsGroup(landmarks, buoys);
    worldRefs.current.worldGroup = built.worldGroup;
    worldRefs.current.buoyMeshes = built.buoyMeshes;
    worldRefs.current.lighthouseBeams = built.lighthouseBeams;
    scene.add(built.worldGroup);
  }, [landmarks, buoys]);

  // Rebuild AI traffic meshes when traffic vessel IDs change
  useEffect(() => {
    const { scene, trafficMeshes } = worldRefs.current;
    trafficMeshes.forEach((m) => scene.remove(m));
    trafficMeshes.clear();

    for (const tv of trafficRef.current) {
      const m = buildTrafficVesselMesh(tv);
      m.position.set(tv.x, 0, tv.z);
      m.rotation.y = -(tv.headingDeg * Math.PI) / 180;
      trafficMeshes.set(tv.id, m);
      scene.add(m);
    }
  }, [landmarks, buoys, trafficRef]);

  // Main Three.js Scene Initialization (runs once!)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Software WebGL Guard
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL2 context could not be initialized on this display.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.xr.enabled = true;
    rendererRef.current = renderer;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL graphics context lost. Attempting recovery...');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    container.appendChild(renderer.domElement);

    const scene = worldRefs.current.scene;
    const fog = new THREE.FogExp2(0x7aa4c4, 0.00022);
    scene.fog = fog;
    scene.background = new THREE.Color(0x7aa4c4);

    // 2. Mandatory RoomEnvironment reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    // 3. Camera + XR Rig parented inside Ship Bridge
    const camera = new THREE.PerspectiveCamera(
      62,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.15,
      14000
    );

    const xrRig = new THREE.Group();
    xrRig.position.copy(STATION_OFFSETS.helm.pos);
    xrRig.add(camera);

    // 4. Lighting Rig (Sun/Moon Key + Sky Hemisphere Fill)
    const hemiLight = new THREE.HemisphereLight(0x9ed2f6, 0x162b3d, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    sunLight.position.set(160, 220, -240);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = 1024;
      sunLight.shadow.mapSize.height = 1024;
      sunLight.shadow.camera.near = 20;
      sunLight.shadow.camera.far = 650;
      const d = 140;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.02;
    }
    scene.add(sunLight);

    // 5. Radially-Dense Dynamic Ocean Plane (fine near-ship waves, endless 14km horizon)
    const oceanGeo = new THREE.PlaneGeometry(2, 2, 160, 160);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanPosAttr = oceanGeo.attributes.position;
    for (let i = 0; i < oceanPosAttr.count; i++) {
      const u = oceanPosAttr.getX(i);
      const v = oceanPosAttr.getZ(i);
      const wx = Math.sign(u) * Math.pow(Math.abs(u), 2.35) * 7000;
      const wz = Math.sign(v) * Math.pow(Math.abs(v), 2.35) * 7000;
      oceanPosAttr.setXYZ(i, wx, 0, wz);
    }
    oceanPosAttr.needsUpdate = true;
    const oceanMat = createOceanMaterial();
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.frustumCulled = false;
    scene.add(oceanMesh);

    // 6. Own Ship & Bridge Interior
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const bridgeRefs: BridgeInteractiveRefs = buildShipAndBridge(maxAniso);
    bridgeRefs.shipRoot.add(xrRig);
    scene.add(bridgeRefs.shipRoot);

    // 6b. Meta Quest 3 Touch Plus Controllers + Optional Hand Tracking
    const controllerModelFactory = new XRControllerModelFactory();
    const handModelFactory = new XRHandModelFactory();

    interface XrCtrlEntry {
      controller: THREE.XRTargetRaySpace;
      grip: THREE.XRGripSpace;
      hand: THREE.XRHandSpace;
      handedness: 'left' | 'right' | 'none';
      laser: THREE.Line;
      laserMat: THREE.LineBasicMaterial;
      reticle: THREE.Mesh;
      grabbedControl: 'none' | 'wheel' | 'telegraph';
      prevPos: THREE.Vector3;
      telegraphAccum: number;
      hapticStepAccum: number;
      onConnected: (e: THREE.Event & { data?: XRInputSource }) => void;
      onDisconnected: () => void;
    }

    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -4.5),
    ]);
    const reticleGeo = new THREE.SphereGeometry(0.018, 10, 10);

    const xrControllers: XrCtrlEntry[] = [0, 1].map((idx) => {
      const controller = renderer.xr.getController(idx);
      const grip = renderer.xr.getControllerGrip(idx);
      const hand = renderer.xr.getHand(idx);

      grip.add(controllerModelFactory.createControllerModel(grip));
      hand.add(handModelFactory.createHandModel(hand, 'mesh'));

      const laserMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.78,
      });
      const laser = new THREE.Line(laserGeo, laserMat);
      laser.visible = false;
      controller.add(laser);

      const reticle = new THREE.Mesh(
        reticleGeo,
        new THREE.MeshBasicMaterial({ color: 0x34d399 })
      );
      reticle.visible = false;
      controller.add(reticle);

      xrRig.add(controller, grip, hand);

      const entry: XrCtrlEntry = {
        controller,
        grip,
        hand,
        handedness: idx === 0 ? 'left' : 'right',
        laser,
        laserMat,
        reticle,
        grabbedControl: 'none',
        prevPos: new THREE.Vector3(),
        telegraphAccum: 0,
        hapticStepAccum: 0,
        onConnected: (e: THREE.Event & { data?: XRInputSource }) => {
          const h = e.data?.handedness;
          entry.handedness = h === 'left' || h === 'right' ? h : 'none';
        },
        onDisconnected: () => {
          entry.handedness = 'none';
        },
      };
      controller.addEventListener('connected', entry.onConnected as never);
      controller.addEventListener('disconnected', entry.onDisconnected);
      return entry;
    });

    // 6c. Meta XR Parabolic Teleportation Arc Raycaster Visuals (Ship-local space)
    const ARC_POINTS = 28;
    const teleportArcPositions = new Float32Array(ARC_POINTS * 3);
    const teleportArcGeo = new THREE.BufferGeometry();
    teleportArcGeo.setAttribute('position', new THREE.BufferAttribute(teleportArcPositions, 3));
    const teleportArcMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
    });
    const teleportArcLine = new THREE.Line(teleportArcGeo, teleportArcMat);
    teleportArcLine.visible = false;
    teleportArcLine.frustumCulled = false;
    bridgeRefs.shipRoot.add(teleportArcLine);

    const teleportRingGeo = new THREE.RingGeometry(0.24, 0.34, 28);
    teleportRingGeo.rotateX(-Math.PI / 2);
    const teleportDotGeo = new THREE.CircleGeometry(0.11, 16);
    teleportDotGeo.rotateX(-Math.PI / 2);
    const teleportBeaconGeo = new THREE.TorusGeometry(0.27, 0.016, 8, 24);
    teleportBeaconGeo.rotateX(Math.PI / 2);

    const teleportRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const teleportDotMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    const teleportTargetGroup = new THREE.Group();
    teleportTargetGroup.add(
      new THREE.Mesh(teleportRingGeo, teleportRingMat),
      new THREE.Mesh(teleportDotGeo, teleportDotMat),
      (() => {
        const m = new THREE.Mesh(teleportBeaconGeo, teleportRingMat);
        m.position.y = 0.08;
        return m;
      })()
    );
    teleportTargetGroup.visible = false;
    bridgeRefs.shipRoot.add(teleportTargetGroup);

    // 7. Rain Particle System
    const rainCount = 900;
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 32;
      rainPos[i * 3 + 1] = Math.random() * 14 + 13;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 32 - 8;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.09,
      transparent: true,
      opacity: 0.55,
    });
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.visible = false;
    bridgeRefs.shipRoot.add(rainPoints);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 8. Input & Raycast Interaction (Look-around, Drag 3D Helm/Telegraph, WASD Walk)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let draggingMode: 'none' | 'look' | 'wheel' | 'telegraph' = 'none';
    let lastClientX = 0;
    let lastClientY = 0;
    let lastHoverTime = 0;
    const keysDown: Record<string, boolean> = {};

    const updateNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      updateNdc(e);
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(bridgeRefs.clickables, false);

      if (hits.length > 0) {
        const ctrl = hits[0].object.userData.controlType;
        if (ctrl === 'helm_wheel') {
          draggingMode = 'wheel';
          return;
        }
        if (ctrl === 'engine_telegraph') {
          draggingMode = 'telegraph';
          return;
        }
        if (ctrl === 'autopilot_btn') {
          propsRef.current.onToggleAutopilot();
          return;
        }
        if (ctrl === 'estop_btn') {
          propsRef.current.onEmergencyStop();
          return;
        }
        if (ctrl === 'open_radar') {
          propsRef.current.onOpenInstrument('radar');
          return;
        }
        if (ctrl === 'open_ecdis') {
          propsRef.current.onOpenInstrument('ecdis');
          return;
        }
        if (ctrl === 'teleport_pad') {
          const stId = hits[0].object.userData.stationId as BridgeStation;
          lookOffsetRef.current.walkX = 0;
          lookOffsetRef.current.walkZ = 0;
          propsRef.current.onSelectStation?.(stId);
          return;
        }
      }
      draggingMode = 'look';
    };

    const onPointerMove = (e: PointerEvent) => {
      const dx = e.clientX - lastClientX;
      const dy = e.clientY - lastClientY;
      lastClientX = e.clientX;
      lastClientY = e.clientY;

      if (draggingMode === 'look') {
        lookOffsetRef.current.yaw -= dx * 0.0042;
        lookOffsetRef.current.pitch = THREE.MathUtils.clamp(
          lookOffsetRef.current.pitch - dy * 0.0035,
          -0.85,
          0.7
        );
        return;
      }
      if (draggingMode === 'wheel') {
        propsRef.current.onWheelChange(dx * 1.4);
        return;
      }
      if (draggingMode === 'telegraph') {
        if (Math.abs(dy) > 12) {
          const curOrder = vesselStateRef.current.telegraphOrder;
          const nextIdx = THREE.MathUtils.clamp(
            TELEGRAPH_STEPS.findIndex((s) => s.order === curOrder) + (dy < 0 ? 1 : -1),
            0,
            TELEGRAPH_STEPS.length - 1
          );
          propsRef.current.onTelegraphStep(TELEGRAPH_STEPS[nextIdx].order);
        }
        return;
      }

      // Throttled hover label raycast
      const now = performance.now();
      if (now - lastHoverTime < 65) return;
      lastHoverTime = now;
      updateNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(bridgeRefs.clickables, false);
      if (hits.length > 0) {
        const lbl = hits[0].object.userData.label as string;
        setHoveredLabel(lbl);
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredLabel(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const onPointerUp = () => {
      draggingMode = 'none';
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keysDown[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDown[e.code] = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Pre-allocated math helpers outside render loop (zero GC)
    const _targetCamPos = new THREE.Vector3();
    const _skyCol = new THREE.Color();
    const _fogCol = new THREE.Color();
    const _sunCol = new THREE.Color();
    const _deepCol = new THREE.Color();
    const _shallowCol = new THREE.Color();
    const _xrRayMatrix = new THREE.Matrix4();
    const _xrRayOrigin = new THREE.Vector3();
    const _xrRayDir = new THREE.Vector3();
    const _xrCtrlPos = new THREE.Vector3();
    const _xrRaycaster = new THREE.Raycaster();
    _xrRaycaster.far = 18.0;

    // Pre-allocated Parabolic Teleportation helpers (zero GC)
    const _invShipMatrix = new THREE.Matrix4();
    const _arcOriginLocal = new THREE.Vector3();
    const _arcDirLocal = new THREE.Vector3();
    const _arcVelLocal = new THREE.Vector3();
    const _arcPPrevLocal = new THREE.Vector3();
    const _arcPNextLocal = new THREE.Vector3();
    const _arcPPrevWorld = new THREE.Vector3();
    const _arcPNextWorld = new THREE.Vector3();
    const _arcSegDirWorld = new THREE.Vector3();
    const _arcHitLocal = new THREE.Vector3();
    const _teleRaycaster = new THREE.Raycaster();

    const isWalkableDeck = (lx: number, lz: number): boolean => {
      const inWheelhouse = lx >= -5.75 && lx <= 5.75 && lz >= -3.85 && lz <= 0.92;
      const inPortWing = lx >= -14.25 && lx <= -5.75 && lz >= -3.7 && lz <= -1.3;
      const inStbdWing = lx >= 5.75 && lx <= 14.25 && lz >= -3.7 && lz <= -1.3;
      const blockedByDesk =
        (lx >= 2.25 && lx <= 4.55 && lz >= -0.85 && lz <= 0.45) ||
        (lx >= -4.35 && lx <= -2.45 && lz >= -0.9 && lz <= 0.0);
      return (inWheelhouse || inPortWing || inStbdWing) && !blockedByDesk;
    };

    const commitTeleport = (targetX: number, targetZ: number, stationId: BridgeStation | null) => {
      if (stationId) {
        lookOffsetRef.current.walkX = 0;
        lookOffsetRef.current.walkZ = 0;
        propsRef.current.onSelectStation?.(stationId);
      } else {
        const curSt = propsRef.current.activeStation === 'chase' ? 'helm' : propsRef.current.activeStation;
        const base = STATION_OFFSETS[curSt];
        lookOffsetRef.current.walkX = targetX - base.pos.x;
        lookOffsetRef.current.walkZ = targetZ - base.pos.z;
      }
      if (renderer.xr.isPresenting) {
        xrRig.position.x = targetX;
        xrRig.position.z = targetZ;
      }
    };

    const pulseControllerHaptic = (handednessOrIdx: number, strength = 0.4, durationMs = 24) => {
      const session = renderer.xr.getSession();
      if (!session) return;
      const src = session.inputSources[handednessOrIdx];
      const actuator = src?.gamepad?.hapticActuators?.[0];
      if (actuator && 'pulse' in actuator) {
        (actuator as { pulse: (val: number, dur: number) => Promise<boolean> })
          .pulse(strength, durationMs)
          .catch(() => {});
      }
    };

    const xrSelectStartHandlers = xrControllers.map((entry, idx) => () => {
      _xrRayMatrix.identity().extractRotation(entry.controller.matrixWorld);
      _xrRayOrigin.setFromMatrixPosition(entry.controller.matrixWorld);
      _xrRayDir.set(0, 0, -1).applyMatrix4(_xrRayMatrix).normalize();
      _xrRaycaster.set(_xrRayOrigin, _xrRayDir);

      const hits = _xrRaycaster.intersectObjects(bridgeRefs.clickables, false);
      if (hits.length === 0) return;

      const ctrl = hits[0].object.userData.controlType;
      entry.controller.getWorldPosition(entry.prevPos);
      entry.telegraphAccum = 0;
      entry.hapticStepAccum = 0;

      if (ctrl === 'helm_wheel') {
        entry.grabbedControl = 'wheel';
        pulseControllerHaptic(idx, 0.35, 22);
      } else if (ctrl === 'engine_telegraph') {
        entry.grabbedControl = 'telegraph';
        pulseControllerHaptic(idx, 0.45, 28);
      } else if (ctrl === 'autopilot_btn') {
        propsRef.current.onToggleAutopilot();
        pulseControllerHaptic(idx, 0.6, 35);
      } else if (ctrl === 'estop_btn') {
        propsRef.current.onEmergencyStop();
        pulseControllerHaptic(idx, 0.9, 80);
      } else if (ctrl === 'open_radar') {
        propsRef.current.onCycleRadarRange?.();
        pulseControllerHaptic(idx, 0.35, 20);
      } else if (ctrl === 'open_ecdis') {
        propsRef.current.onToggleRadarMode?.();
        pulseControllerHaptic(idx, 0.35, 20);
      } else if (ctrl === 'teleport_pad') {
        const stId = hits[0].object.userData.stationId as BridgeStation;
        const px = hits[0].object.userData.padX as number;
        const pz = hits[0].object.userData.padZ as number;
        commitTeleport(px, pz, stId);
        pulseControllerHaptic(idx, 0.55, 32);
      }
    });

    const xrSelectEndHandlers = xrControllers.map((entry) => () => {
      entry.grabbedControl = 'none';
    });

    xrControllers.forEach((entry, idx) => {
      entry.controller.addEventListener('selectstart', xrSelectStartHandlers[idx]);
      entry.controller.addEventListener('selectend', xrSelectEndHandlers[idx]);
    });

    const xrButtonEdge = {
      leftX: false,
      leftY: false,
      leftGrip: false,
      rightA: false,
      rightB: false,
      rightGrip: false,
      telegraphStepReady: true,
    };

    const teleportState = {
      valid: false,
      localX: 0,
      localZ: 0,
      snappedStation: null as BridgeStation | null,
    };

    const clock = new THREE.Clock();

    let radarSweepRad = 0;
    let instrumentRefreshAccum = 0;
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const renderStep = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const own = vesselStateRef.current;
      const { envConfig: cfg, waypoints: wps, activeWpIdx: wpIdx, activeStation: station } =
        propsRef.current;

      // 1. Update Own Ship Transform from authoritative VesselState
      bridgeRefs.shipRoot.position.set(own.x, own.heaveM, own.z);
      bridgeRefs.shipRoot.rotation.set(
        own.pitchRad,
        -(own.headingDeg * Math.PI) / 180,
        own.rollRad,
        'YXZ'
      );
      bridgeRefs.shipRoot.updateMatrixWorld(true);

      // Subtle 3D beacon modulation on Teleport Hotspot Pads
      const padGlow = 0.48 + 0.22 * Math.sin(elapsed * 2.4);
      for (let p = 0; p < bridgeRefs.teleportPads.length; p++) {
        const pad = bridgeRefs.teleportPads[p];
        const ringMat = pad.userData.ringMat as THREE.MeshBasicMaterial | undefined;
        const discMat = pad.userData.discMat as THREE.MeshBasicMaterial | undefined;
        const isCurrent = pad.userData.stationId === station;
        if (ringMat) {
          ringMat.opacity = isCurrent ? 0.95 : padGlow;
        }
        if (discMat) {
          discMat.opacity = isCurrent ? 0.28 : 0.12;
        }
      }

      // Keep ocean centered beneath ship and sync wind, wave & Kelvin wake uniforms
      const windRad = (cfg.windDirectionDeg * Math.PI) / 180;
      oceanMesh.position.set(own.x, 0, own.z);
      oceanMat.uniforms.uTime.value = elapsed;
      oceanMat.uniforms.uWaveHeight.value = cfg.waveHeightM;
      oceanMat.uniforms.uWindDir.value.set(Math.sin(windRad), Math.cos(windRad));
      oceanMat.uniforms.uShipPos.value.set(own.x, 0, own.z);
      oceanMat.uniforms.uShipHeadingRad.value = (own.headingDeg * Math.PI) / 180;
      oceanMat.uniforms.uShipSpeedKnots.value = own.stwKnots;

      // 2. Time-of-day & Weather Atmosphere
      if (cfg.timeOfDay === 'night') {
        _skyCol.setHex(0x060c18);
        _sunCol.setHex(0x8aa8d6);
        _deepCol.setHex(0x020810);
        _shallowCol.setHex(0x051828);
        sunLight.intensity = 0.45;
        sunLight.position.set(-140, 140, -180);
        hemiLight.intensity = 0.35;
        bridgeRefs.overheadLights[0].intensity = 0.8;
        bridgeRefs.overheadLights[1].intensity = 0.6;
      } else if (cfg.timeOfDay === 'sunset') {
        _skyCol.setHex(0xc96b4b);
        _sunCol.setHex(0xff9c5b);
        _deepCol.setHex(0x081d33);
        _shallowCol.setHex(0x164463);
        sunLight.intensity = 1.65;
        sunLight.position.set(-280, 38, -220);
        hemiLight.intensity = 0.65;
        bridgeRefs.overheadLights[0].intensity = 1.1;
        bridgeRefs.overheadLights[1].intensity = 0.5;
      } else if (cfg.timeOfDay === 'dawn') {
        _skyCol.setHex(0x6b84a6);
        _sunCol.setHex(0xffd7b0);
        _deepCol.setHex(0x071a2d);
        _shallowCol.setHex(0x113d59);
        sunLight.intensity = 1.2;
        sunLight.position.set(240, 52, -200);
        hemiLight.intensity = 0.65;
        bridgeRefs.overheadLights[0].intensity = 1.0;
        bridgeRefs.overheadLights[1].intensity = 0.4;
      } else {
        _skyCol.setHex(0x7fb0d4);
        _sunCol.setHex(0xfff4de);
        _deepCol.setHex(0x07243d);
        _shallowCol.setHex(0x0e4d70);
        sunLight.intensity = 2.15;
        sunLight.position.set(160, 230, -240);
        hemiLight.intensity = 0.9;
        bridgeRefs.overheadLights[0].intensity = 1.5;
        bridgeRefs.overheadLights[1].intensity = 0.3;
      }

      const visMeters = Math.max(280, cfg.visibilityNm * 1852);
      const baseFogDensity =
        cfg.weather === 'fog'
          ? 2.2 / visMeters
          : cfg.weather === 'storm'
            ? 0.0012
            : cfg.weather === 'rain'
              ? 0.00075
              : 0.0002;

      if (cfg.weather === 'fog') {
        _fogCol.copy(_skyCol).lerp(new THREE.Color(0xcbd5e1), 0.55);
      } else if (cfg.weather === 'storm' || cfg.weather === 'rain') {
        _fogCol.copy(_skyCol).multiplyScalar(0.68);
      } else {
        _fogCol.copy(_skyCol);
      }

      scene.background = _fogCol;
      fog.color.copy(_fogCol);
      fog.density = baseFogDensity;

      oceanMat.uniforms.uFogColor.value.copy(_fogCol);
      oceanMat.uniforms.uFogDensity.value = baseFogDensity;
      oceanMat.uniforms.uSkyColor.value.copy(_skyCol);
      oceanMat.uniforms.uSunColor.value.copy(_sunCol);
      oceanMat.uniforms.uDeepColor.value.copy(_deepCol);
      oceanMat.uniforms.uShallowColor.value.copy(_shallowCol);
      oceanMat.uniforms.uSunDir.value.copy(sunLight.position).normalize();

      // Rain particles
      rainPoints.visible = cfg.weather === 'rain' || cfg.weather === 'storm';
      if (rainPoints.visible) {
        const posArr = rainGeo.attributes.position.array as Float32Array;
        const speed = cfg.weather === 'storm' ? 24 : 16;
        for (let i = 0; i < rainCount; i++) {
          posArr[i * 3 + 1] -= speed * dt;
          if (posArr[i * 3 + 1] < 12) {
            posArr[i * 3 + 1] = 26;
          }
        }
        rainGeo.attributes.position.needsUpdate = true;
      }

      // 3. Animate Interactive 3D Bridge Controls
      // Steering wheel rotates opposite to screen X (+wheelAngleDeg = clockwise starboard)
      bridgeRefs.wheelAssembly.rotation.z = -(own.wheelAngleDeg * Math.PI) / 180;
      // Engine Telegraph lever pitches forward (+ahead) or backward (+astern)
      const targetLeverPitch = -(own.telegraphOrder / 4) * 0.62;
      bridgeRefs.telegraphLever.rotation.x = THREE.MathUtils.damp(
        bridgeRefs.telegraphLever.rotation.x,
        targetLeverPitch,
        10,
        dt
      );
      bridgeRefs.bowThrusterLever.rotation.z = -(own.bowThrusterPct / 100) * 0.45;

      (bridgeRefs.autopilotBtn.material as THREE.MeshStandardMaterial).emissiveIntensity =
        own.autopilotEnabled ? 1.4 : 0.25;
      bridgeRefs.navLights.forEach((nl) => {
        nl.visible = own.navLightsOn;
      });

      // Bridge Alarm Overhead Beacon Light
      const alarmSev = propsRef.current.collisionAlarmSeverity;
      if (alarmSev === 'imminent') {
        bridgeRefs.overheadLights[1].color.setHex(0xef4444);
        bridgeRefs.overheadLights[1].intensity = 1.1 + Math.sin(elapsed * 9.0) * 0.9;
      } else if (alarmSev === 'warning') {
        bridgeRefs.overheadLights[1].color.setHex(0xf59e0b);
        bridgeRefs.overheadLights[1].intensity = 0.9 + Math.sin(elapsed * 4.5) * 0.5;
      } else {
        bridgeRefs.overheadLights[1].color.setHex(0x60a5fa);
      }

      // 3b. Subtle Lifelike Breathing & Watchkeeping Motion for Bridge Crew
      for (let ci = 0; ci < bridgeRefs.crewMembers.length; ci++) {
        const cm = bridgeRefs.crewMembers[ci];
        const t = elapsed + cm.phase;
        cm.torsoPivot.position.y = 0.96 + Math.sin(t * 1.45) * 0.006;
        cm.torsoPivot.scale.y = 1.0 + Math.sin(t * 1.45) * 0.012;

        if (cm.role === 'lookout') {
          cm.torsoPivot.rotation.y = Math.sin(t * 0.42) * 0.14;
          cm.headPivot.rotation.y = Math.sin(t * 0.42) * 0.34;
          cm.headPivot.rotation.x = Math.sin(t * 0.85) * 0.04;
        } else if (cm.role === 'oow') {
          cm.headPivot.rotation.y = 0.1 + Math.sin(t * 0.48) * 0.18;
          cm.headPivot.rotation.x = -0.2 + Math.sin(t * 0.72) * 0.12;
          cm.rightArmPivot.rotation.x = 0.68 + Math.sin(t * 1.6) * 0.04;
        } else if (cm.role === 'helmsman') {
          cm.torsoPivot.rotation.z = Math.sin(t * 0.55) * 0.022;
          cm.headPivot.rotation.y = Math.sin(t * 0.52) * 0.14;
          cm.headPivot.rotation.x = -0.06 + Math.sin(t * 0.9) * 0.04;
        } else {
          cm.headPivot.rotation.y = Math.sin(t * 0.44) * 0.16;
          cm.headPivot.rotation.x = -0.26 + Math.sin(t * 0.64) * 0.08;
        }
      }

      // 3c. Animate University of Cebu Flags with Apparent Wind
      const apparentWindKn = cfg.windSpeedKnots + Math.abs(own.stwKnots) * 0.85;
      bridgeRefs.flagUniforms.uTime.value = elapsed;
      bridgeRefs.flagUniforms.uWindStrength.value = THREE.MathUtils.clamp(apparentWindKn / 16, 0.45, 1.85);
      for (let fi = 0; fi < bridgeRefs.flagPivots.length; fi++) {
        bridgeRefs.flagPivots[fi].rotation.y = 0.28 + Math.sin(elapsed * 1.45 + fi * 1.1) * 0.11;
      }

      // 4. Update AI Traffic Vessels, Buoys & Lighthouses
      for (const tv of trafficRef.current) {
        const m = worldRefs.current.trafficMeshes.get(tv.id);
        if (m) {
          m.position.set(tv.x, Math.sin(elapsed * 0.9 + tv.x * 0.01) * 0.1 * cfg.waveHeightM, tv.z);
          m.rotation.y = -(tv.headingDeg * Math.PI) / 180;
        }
      }
      for (const bItem of worldRefs.current.buoyMeshes) {
        const phase = bItem.buoy.x * 0.02 + bItem.buoy.z * 0.02;
        bItem.mesh.position.y = Math.sin(elapsed * 1.6 + phase) * 0.25 * cfg.waveHeightM;
        bItem.mesh.rotation.z = Math.sin(elapsed * 1.4 + phase) * 0.06 * cfg.waveHeightM;
        const flashOn = (elapsed % bItem.buoy.flashPeriodSec) < 0.7;
        bItem.lightMesh.visible = flashOn;
      }
      for (const beam of worldRefs.current.lighthouseBeams) {
        beam.rotation.y += dt * 0.75;
      }

      // 5. Update 3D Bridge Console Live Canvas Displays (~12 Hz for Quest 3 performance)
      radarSweepRad = (radarSweepRad + dt * 1.9) % (Math.PI * 2);
      instrumentRefreshAccum += dt;
      if (instrumentRefreshAccum >= 0.085) {
        instrumentRefreshAccum = 0;
        const rCtx = bridgeRefs.radarCanvas.getContext('2d');
        if (rCtx) {
          drawRadarCanvas(
            rCtx,
            512,
            384,
            own,
            trafficRef.current,
            landmarks,
            buoys,
            propsRef.current.radarRangeNm,
            propsRef.current.radarGain,
            propsRef.current.radarSeaClutter,
            propsRef.current.radarHeadUp,
            radarSweepRad,
            0,
            1.5
          );
          bridgeRefs.radarTexture.needsUpdate = true;
        }
        const eCtx = bridgeRefs.ecdisCanvas.getContext('2d');
        if (eCtx) {
          drawEcdisCanvas(
            eCtx,
            512,
            384,
            own,
            trafficRef.current,
            landmarks,
            buoys,
            wps,
            wpIdx,
            Math.max(1.5, propsRef.current.radarRangeNm)
          );
          bridgeRefs.ecdisTexture.needsUpdate = true;
        }
        const cCtx = bridgeRefs.conningCanvas.getContext('2d');
        if (cCtx) {
          drawConningCanvas(cCtx, 512, 280, own);
          bridgeRefs.conningTexture.needsUpdate = true;
        }
      }

      // 6. Camera Station Damping + WASD / WebXR Touch Plus Locomotion & Parabolic Teleportation
      if (!renderer.xr.isPresenting) {
        teleportArcLine.visible = false;
        teleportTargetGroup.visible = false;

        const walkSpeed = 2.8 * dt;
        const yaw = lookOffsetRef.current.yaw;
        if (keysDown['KeyW']) {
          lookOffsetRef.current.walkX -= Math.sin(yaw) * walkSpeed;
          lookOffsetRef.current.walkZ -= Math.cos(yaw) * walkSpeed;
        }
        if (keysDown['KeyS']) {
          lookOffsetRef.current.walkX += Math.sin(yaw) * walkSpeed;
          lookOffsetRef.current.walkZ += Math.cos(yaw) * walkSpeed;
        }
        if (keysDown['KeyA']) {
          lookOffsetRef.current.walkX -= Math.cos(yaw) * walkSpeed;
          lookOffsetRef.current.walkZ += Math.sin(yaw) * walkSpeed;
        }
        if (keysDown['KeyD']) {
          lookOffsetRef.current.walkX += Math.cos(yaw) * walkSpeed;
          lookOffsetRef.current.walkZ -= Math.sin(yaw) * walkSpeed;
        }

        const base = STATION_OFFSETS[station];
        if (station !== 'chase') {
          const clampedX = THREE.MathUtils.clamp(base.pos.x + lookOffsetRef.current.walkX, -14.2, 14.2);
          const clampedZ = THREE.MathUtils.clamp(base.pos.z + lookOffsetRef.current.walkZ, -3.85, 0.92);
          lookOffsetRef.current.walkX = clampedX - base.pos.x;
          lookOffsetRef.current.walkZ = clampedZ - base.pos.z;
        } else {
          lookOffsetRef.current.walkX = 0;
          lookOffsetRef.current.walkZ = 0;
        }

        _targetCamPos.set(
          base.pos.x + (station === 'chase' ? 0 : lookOffsetRef.current.walkX),
          base.pos.y,
          base.pos.z + (station === 'chase' ? 0 : lookOffsetRef.current.walkZ)
        );
        xrRig.position.x = THREE.MathUtils.damp(xrRig.position.x, _targetCamPos.x, 7, dt);
        xrRig.position.y = THREE.MathUtils.damp(xrRig.position.y, _targetCamPos.y, 7, dt);
        xrRig.position.z = THREE.MathUtils.damp(xrRig.position.z, _targetCamPos.z, 7, dt);

        camera.rotation.order = 'YXZ';
        camera.rotation.y = THREE.MathUtils.damp(
          camera.rotation.y,
          base.yaw + lookOffsetRef.current.yaw,
          10,
          dt
        );
        camera.rotation.x = THREE.MathUtils.damp(
          camera.rotation.x,
          base.pitch + lookOffsetRef.current.pitch,
          10,
          dt
        );
      } else {
        // Active Meta Quest 3 WebXR Session:
        // 1. Poll Touch Plus Thumbsticks, Face Buttons & Left-Grip Parabolic Teleporter
        let teleportGripActive = false;
        const vrStation = station === 'chase' ? 'helm' : station;
        const vrBase = STATION_OFFSETS[vrStation];
        const xrSession = renderer.xr.getSession();

        if (xrSession) {
          for (let sIdx = 0; sIdx < xrSession.inputSources.length; sIdx++) {
            const src = xrSession.inputSources[sIdx];
            const gp = src.gamepad;
            if (!gp) continue;

            const stickX = Math.abs(gp.axes[2] ?? 0) > 0.16 ? gp.axes[2] : 0;
            const stickY = Math.abs(gp.axes[3] ?? 0) > 0.16 ? gp.axes[3] : 0;

            if (src.handedness === 'left') {
              // Left Thumbstick: Smooth continuous locomotion across wheelhouse & bridge wings
              const nextTotalX = THREE.MathUtils.clamp(
                vrBase.pos.x + lookOffsetRef.current.walkX + stickX * 2.6 * dt,
                -14.2,
                14.2
              );
              const nextTotalZ = THREE.MathUtils.clamp(
                vrBase.pos.z + lookOffsetRef.current.walkZ + stickY * 2.6 * dt,
                -3.85,
                0.92
              );
              lookOffsetRef.current.walkX = nextTotalX - vrBase.pos.x;
              lookOffsetRef.current.walkZ = nextTotalZ - vrBase.pos.z;

              // X button: Toggle Autopilot
              const xPressed = Boolean(gp.buttons[4]?.pressed);
              if (xPressed && !xrButtonEdge.leftX) {
                propsRef.current.onToggleAutopilot();
                pulseControllerHaptic(sIdx, 0.5, 30);
              }
              xrButtonEdge.leftX = xPressed;

              // Y button: Sound Ship Foghorn / Whistle
              const yPressed = Boolean(gp.buttons[5]?.pressed);
              if (yPressed && !xrButtonEdge.leftY) {
                propsRef.current.onSoundWhistle?.();
                pulseControllerHaptic(sIdx, 0.65, 60);
              }
              xrButtonEdge.leftY = yPressed;

              // Left Grip: Hold to cast Meta XR Parabolic Teleportation Arc, release to teleport
              const leftGripPressed = Boolean(gp.buttons[1]?.pressed);
              if (leftGripPressed) {
                teleportGripActive = true;
                const leftCtrl =
                  xrControllers.find((c) => c.handedness === 'left') ?? xrControllers[sIdx] ?? xrControllers[0];

                leftCtrl.controller.updateMatrixWorld(true);
                _invShipMatrix.copy(bridgeRefs.shipRoot.matrixWorld).invert();

                _xrRayOrigin.setFromMatrixPosition(leftCtrl.controller.matrixWorld);
                _xrRayMatrix.identity().extractRotation(leftCtrl.controller.matrixWorld);
                _xrRayDir.set(0, 0, -1).applyMatrix4(_xrRayMatrix).normalize();

                // Transform ray origin & forward vector into Ship-local frame so waves/turns never jitter arc
                _arcOriginLocal.copy(_xrRayOrigin).applyMatrix4(_invShipMatrix);
                _arcPNextWorld.copy(_xrRayOrigin).add(_xrRayDir);
                _arcDirLocal.copy(_arcPNextWorld).applyMatrix4(_invShipMatrix).sub(_arcOriginLocal).normalize();
                _arcVelLocal.copy(_arcDirLocal).multiplyScalar(9.8);

                teleportState.valid = false;
                teleportState.snappedStation = null;

                let hitFound = false;
                let hitX = 0;
                let hitY = 16.02;
                let hitZ = 0;
                const gravityY = -9.81;
                const segDt = 0.055;

                _arcPPrevLocal.copy(_arcOriginLocal);
                teleportArcPositions[0] = _arcPPrevLocal.x;
                teleportArcPositions[1] = _arcPPrevLocal.y;
                teleportArcPositions[2] = _arcPPrevLocal.z;

                for (let step = 1; step < ARC_POINTS; step++) {
                  if (hitFound) {
                    teleportArcPositions[step * 3] = hitX;
                    teleportArcPositions[step * 3 + 1] = hitY;
                    teleportArcPositions[step * 3 + 2] = hitZ;
                    continue;
                  }

                  const t = step * segDt;
                  _arcPNextLocal.set(
                    _arcOriginLocal.x + _arcVelLocal.x * t,
                    _arcOriginLocal.y + _arcVelLocal.y * t + 0.5 * gravityY * t * t,
                    _arcOriginLocal.z + _arcVelLocal.z * t
                  );

                  // World-space segment raycast against Teleport Pads & Walkable Surfaces
                  _arcPPrevWorld.copy(_arcPPrevLocal).applyMatrix4(bridgeRefs.shipRoot.matrixWorld);
                  _arcPNextWorld.copy(_arcPNextLocal).applyMatrix4(bridgeRefs.shipRoot.matrixWorld);
                  _arcSegDirWorld.copy(_arcPNextWorld).sub(_arcPPrevWorld);
                  const segLen = _arcSegDirWorld.length();

                  if (segLen > 0.0001) {
                    _arcSegDirWorld.divideScalar(segLen);
                    _teleRaycaster.set(_arcPPrevWorld, _arcSegDirWorld);
                    _teleRaycaster.far = segLen;

                    const padHits = _teleRaycaster.intersectObjects(bridgeRefs.teleportPads, false);
                    if (padHits.length > 0) {
                      hitFound = true;
                      const padObj = padHits[0].object;
                      hitX = padObj.userData.padX as number;
                      hitY = 16.025;
                      hitZ = padObj.userData.padZ as number;
                      teleportState.valid = true;
                      teleportState.snappedStation = padObj.userData.stationId as BridgeStation;
                      teleportState.localX = hitX;
                      teleportState.localZ = hitZ;
                    } else {
                      const floorHits = _teleRaycaster.intersectObjects(bridgeRefs.teleportSurfaces, false);
                      if (floorHits.length > 0) {
                        hitFound = true;
                        _arcHitLocal.copy(floorHits[0].point).applyMatrix4(_invShipMatrix);
                        hitX = _arcHitLocal.x;
                        hitY = _arcHitLocal.y + 0.025;
                        hitZ = _arcHitLocal.z;
                        const walkable = isWalkableDeck(hitX, hitZ);
                        teleportState.valid = walkable;
                        teleportState.snappedStation = null;
                        teleportState.localX = hitX;
                        teleportState.localZ = hitZ;
                      }
                    }
                  }

                  if (hitFound) {
                    teleportArcPositions[step * 3] = hitX;
                    teleportArcPositions[step * 3 + 1] = hitY;
                    teleportArcPositions[step * 3 + 2] = hitZ;
                  } else {
                    teleportArcPositions[step * 3] = _arcPNextLocal.x;
                    teleportArcPositions[step * 3 + 1] = _arcPNextLocal.y;
                    teleportArcPositions[step * 3 + 2] = _arcPNextLocal.z;
                    _arcPPrevLocal.copy(_arcPNextLocal);
                  }
                }

                teleportArcGeo.attributes.position.needsUpdate = true;
                teleportArcLine.visible = true;

                const arcColor = !hitFound
                  ? 0x64748b
                  : teleportState.snappedStation
                    ? 0x34d399
                    : teleportState.valid
                      ? 0x38bdf8
                      : 0xf87171;
                teleportArcMat.color.setHex(arcColor);
                teleportRingMat.color.setHex(arcColor);
                teleportDotMat.color.setHex(arcColor);

                if (hitFound) {
                  teleportTargetGroup.visible = true;
                  teleportTargetGroup.position.set(hitX, hitY, hitZ);
                  const pulseScale = teleportState.snappedStation ? 1.18 : 1.0;
                  teleportTargetGroup.scale.setScalar(pulseScale);
                } else {
                  teleportTargetGroup.visible = false;
                }
              } else if (xrButtonEdge.leftGrip) {
                // Left Grip released -> execute teleport if target valid
                if (teleportState.valid) {
                  commitTeleport(teleportState.localX, teleportState.localZ, teleportState.snappedStation);
                  pulseControllerHaptic(sIdx, 0.55, 36);
                }
                teleportState.valid = false;
                teleportState.snappedStation = null;
                teleportArcLine.visible = false;
                teleportTargetGroup.visible = false;
              }
              xrButtonEdge.leftGrip = leftGripPressed;
            } else if (src.handedness === 'right') {
              // Right Thumbstick X: Proportional Helm Steering Wheel
              if (stickX !== 0) {
                propsRef.current.onWheelChange(stickX * 230 * dt);
              }

              // Right Thumbstick Y: Stepped Engine Telegraph Ahead / Astern
              if (Math.abs(stickY) > 0.65) {
                if (xrButtonEdge.telegraphStepReady) {
                  xrButtonEdge.telegraphStepReady = false;
                  const curOrder = vesselStateRef.current.telegraphOrder;
                  const curIdx = TELEGRAPH_STEPS.findIndex((s) => s.order === curOrder);
                  const nextIdx = THREE.MathUtils.clamp(
                    curIdx + (stickY < 0 ? 1 : -1),
                    0,
                    TELEGRAPH_STEPS.length - 1
                  );
                  if (nextIdx !== curIdx) {
                    propsRef.current.onTelegraphStep(TELEGRAPH_STEPS[nextIdx].order);
                    pulseControllerHaptic(sIdx, 0.55, 32);
                  }
                }
              } else {
                xrButtonEdge.telegraphStepReady = true;
              }

              // A button: Center Helm (Midships 0°)
              const aPressed = Boolean(gp.buttons[4]?.pressed);
              if (aPressed && !xrButtonEdge.rightA) {
                propsRef.current.onCenterHelm?.();
                pulseControllerHaptic(sIdx, 0.45, 25);
              }
              xrButtonEdge.rightA = aPressed;

              // B button: Emergency Stop Engine
              const bPressed = Boolean(gp.buttons[5]?.pressed);
              if (bPressed && !xrButtonEdge.rightB) {
                propsRef.current.onEmergencyStop();
                pulseControllerHaptic(sIdx, 0.85, 70);
              }
              xrButtonEdge.rightB = bPressed;

              // Right Grip: Cycle Bridge Stations (Helm -> Port Wing -> Starboard Wing -> ECDIS -> Radar -> Instructor)
              const gripPressed = Boolean(gp.buttons[1]?.pressed);
              if (gripPressed && !xrButtonEdge.rightGrip) {
                propsRef.current.onCycleStation?.();
                pulseControllerHaptic(sIdx, 0.35, 20);
              }
              xrButtonEdge.rightGrip = gripPressed;
            }
          }
        }

        if (!teleportGripActive) {
          teleportArcLine.visible = false;
          teleportTargetGroup.visible = false;
        }

        // 2. Position XR Rig on Bridge Deck Floor (y = 16.0m because local-floor adds user standing eye height)
        xrRig.position.x = THREE.MathUtils.damp(
          xrRig.position.x,
          vrBase.pos.x + lookOffsetRef.current.walkX,
          9,
          dt
        );
        xrRig.position.y = 16.0;
        xrRig.position.z = THREE.MathUtils.damp(
          xrRig.position.z,
          vrBase.pos.z + lookOffsetRef.current.walkZ,
          9,
          dt
        );

        // 3. Per-Controller Laser Raycasting & Physical Grab Dragging
        xrControllers.forEach((entry, idx) => {
          entry.controller.getWorldPosition(_xrCtrlPos);

          if (entry.grabbedControl === 'wheel') {
            const dx = _xrCtrlPos.x - entry.prevPos.x;
            entry.prevPos.copy(_xrCtrlPos);
            const deltaDeg = dx * 560;
            if (Math.abs(deltaDeg) > 0.25) {
              propsRef.current.onWheelChange(deltaDeg);
              entry.hapticStepAccum += Math.abs(deltaDeg);
              if (entry.hapticStepAccum >= 18) {
                entry.hapticStepAccum = 0;
                pulseControllerHaptic(idx, 0.28, 16);
              }
            }
          } else if (entry.grabbedControl === 'telegraph') {
            const dz = _xrCtrlPos.z - entry.prevPos.z;
            entry.prevPos.copy(_xrCtrlPos);
            entry.telegraphAccum += dz;
            if (Math.abs(entry.telegraphAccum) > 0.055) {
              const dir = entry.telegraphAccum < 0 ? 1 : -1;
              entry.telegraphAccum = 0;
              const curOrder = vesselStateRef.current.telegraphOrder;
              const curIdx = TELEGRAPH_STEPS.findIndex((s) => s.order === curOrder);
              const nextIdx = THREE.MathUtils.clamp(curIdx + dir, 0, TELEGRAPH_STEPS.length - 1);
              if (nextIdx !== curIdx) {
                propsRef.current.onTelegraphStep(TELEGRAPH_STEPS[nextIdx].order);
                pulseControllerHaptic(idx, 0.5, 28);
              }
            }
          }

          // Hide straight pointer laser on left hand while parabolic teleport arc is active
          if (teleportGripActive && entry.handedness === 'left') {
            entry.laser.visible = false;
            entry.reticle.visible = false;
            return;
          }

          entry.laser.visible = true;

          // Laser pointer hover raycast
          _xrRayMatrix.identity().extractRotation(entry.controller.matrixWorld);
          _xrRayOrigin.copy(_xrCtrlPos);
          _xrRayDir.set(0, 0, -1).applyMatrix4(_xrRayMatrix).normalize();
          _xrRaycaster.set(_xrRayOrigin, _xrRayDir);
          const hits = _xrRaycaster.intersectObjects(bridgeRefs.clickables, false);

          if (hits.length > 0) {
            entry.laserMat.color.setHex(0x34d399);
            entry.reticle.visible = true;
            entry.reticle.position.set(0, 0, -hits[0].distance);
          } else {
            entry.laserMat.color.setHex(0x38bdf8);
            entry.reticle.visible = false;
          }
        });
      }

      renderer.render(scene, camera);
    };

    const tick = () => {
      if (disposed || renderer.xr.isPresenting) return;
      renderStep();
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const onXrSessionStart = () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      lookOffsetRef.current = { yaw: 0, pitch: 0, walkX: 0, walkZ: 0 };
      const st = propsRef.current.activeStation === 'chase' ? 'helm' : propsRef.current.activeStation;
      const base = STATION_OFFSETS[st];
      xrRig.position.set(base.pos.x, 16.0, base.pos.z);
      xrControllers.forEach((c) => {
        c.laser.visible = true;
      });
      clock.getDelta();
      renderer.setAnimationLoop(renderStep);
    };

    const onXrSessionEnd = () => {
      renderer.setAnimationLoop(null);
      teleportArcLine.visible = false;
      teleportTargetGroup.visible = false;
      xrButtonEdge.leftGrip = false;
      xrControllers.forEach((c) => {
        c.laser.visible = false;
        c.reticle.visible = false;
        c.grabbedControl = 'none';
      });
      const base = STATION_OFFSETS[propsRef.current.activeStation];
      xrRig.position.copy(base.pos);
      camera.position.set(0, 0, 0);
      clock.getDelta();
      tick();
    };

    renderer.xr.addEventListener('sessionstart', onXrSessionStart);
    renderer.xr.addEventListener('sessionend', onXrSessionEnd);

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      renderer.setAnimationLoop(null);
      renderer.xr.removeEventListener('sessionstart', onXrSessionStart);
      renderer.xr.removeEventListener('sessionend', onXrSessionEnd);
      xrControllers.forEach((entry, idx) => {
        entry.controller.removeEventListener('selectstart', xrSelectStartHandlers[idx]);
        entry.controller.removeEventListener('selectend', xrSelectEndHandlers[idx]);
        entry.controller.removeEventListener('connected', entry.onConnected as never);
        entry.controller.removeEventListener('disconnected', entry.onDisconnected);
      });
      laserGeo.dispose();
      reticleGeo.dispose();
      teleportArcGeo.dispose();
      teleportArcMat.dispose();
      teleportRingGeo.dispose();
      teleportDotGeo.dispose();
      teleportBeaconGeo.dispose();
      teleportRingMat.dispose();
      teleportDotMat.dispose();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      envRT.dispose();
      oceanGeo.dispose();
      oceanMat.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [landmarks, buoys, trafficRef, vesselStateRef]);

  const handleEnterVR = async () => {
    const renderer = rendererRef.current;
    if (!renderer || !navigator.xr) return;
    try {
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });
      await renderer.xr.setSession(session);
      setXrActive(true);
      session.addEventListener('end', () => {
        setXrActive(false);
      });
    } catch {
      // Headless or unsupported VR runtime
    }
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#070d16]">
      <div ref={mountRef} className="w-full h-full" />

      {/* Optional VR Comfort Vignette during turns when enabled */}
      {vrComfortVignette && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at center, transparent 58%, rgba(5, 10, 18, 0.72) 100%)',
          }}
        />
      )}

      {/* Subtle 3D Hover Tooltip */}
      {hoveredLabel && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-md bg-[#0b1320]/95 border border-sky-500/40 text-xs font-medium text-sky-200 shadow-lg">
          {hoveredLabel}
        </div>
      )}

      {/* Meta Quest 3 WebXR Launch Button (when Quest Browser / WebXR runtime detected) */}
      {xrSupported && !xrActive && (
        <button
          onClick={handleEnterVR}
          className="absolute top-16 right-4 z-20 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shadow-lg transition-colors whitespace-nowrap"
        >
          Enter Meta Quest 3 VR
        </button>
      )}

      {/* Graceful WebGL fallback */}
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#070d16] p-8 text-center">
          <div className="max-w-md rounded-xl border border-slate-800 bg-[#0d1624] p-6">
            <h3 className="text-lg font-semibold text-white">3D Viewport Unavailable</h3>
            <p className="mt-2 text-sm text-slate-400">{webglError}</p>
          </div>
        </div>
      )}
    </div>
  );
}
