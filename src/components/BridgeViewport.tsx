import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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
  onWheelChange: (deltaDeg: number) => void;
  onTelegraphStep: (order: TelegraphOrder) => void;
  onToggleAutopilot: () => void;
  onEmergencyStop: () => void;
  onOpenInstrument: (panel: 'radar' | 'ecdis') => void;
}

const STATION_OFFSETS: Record<BridgeStation, { pos: THREE.Vector3; yaw: number; pitch: number }> = {
  helm: { pos: new THREE.Vector3(0, 17.65, -2.95), yaw: 0, pitch: -0.08 },
  ecdis: { pos: new THREE.Vector3(1.85, 17.65, -3.55), yaw: -0.1, pitch: -0.25 },
  radar: { pos: new THREE.Vector3(-1.68, 17.65, -3.55), yaw: 0.1, pitch: -0.25 },
  port_wing: { pos: new THREE.Vector3(-12.2, 17.65, -2.5), yaw: 0.35, pitch: -0.05 },
  starboard_wing: { pos: new THREE.Vector3(12.2, 17.65, -2.5), yaw: -0.35, pitch: -0.05 },
  captain_chair: { pos: new THREE.Vector3(2.2, 17.6, -2.4), yaw: 0.18, pitch: -0.04 },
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
  onWheelChange,
  onTelegraphStep,
  onToggleAutopilot,
  onEmergencyStop,
  onOpenInstrument,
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
    onWheelChange,
    onTelegraphStep,
    onToggleAutopilot,
    onEmergencyStop,
    onOpenInstrument,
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
    onWheelChange,
    onTelegraphStep,
    onToggleAutopilot,
    onEmergencyStop,
    onOpenInstrument,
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

    // 5. Dynamic Ocean Plane (moves horizontally with ship so horizon is always endless!)
    const oceanGeo = new THREE.PlaneGeometry(14000, 14000, 128, 128);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = createOceanMaterial();
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.frustumCulled = false;
    scene.add(oceanMesh);

    // 6. Own Ship & Bridge Interior
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const bridgeRefs: BridgeInteractiveRefs = buildShipAndBridge(maxAniso);
    bridgeRefs.shipRoot.add(xrRig);
    scene.add(bridgeRefs.shipRoot);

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

      // Keep ocean centered beneath ship
      oceanMesh.position.set(own.x, 0, own.z);
      oceanMat.uniforms.uTime.value = elapsed;
      oceanMat.uniforms.uWaveHeight.value = cfg.waveHeightM;
      oceanMat.uniforms.uShipPos.value.set(own.x, 0, own.z);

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

      // 6. Camera Station Damping + WASD Bridge Walking (skipped in XR mode so head tracking owns camera)
      if (!renderer.xr.isPresenting) {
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
        // Keep walking constrained inside bridge & wings
        lookOffsetRef.current.walkX = THREE.MathUtils.clamp(lookOffsetRef.current.walkX, -13, 13);
        lookOffsetRef.current.walkZ = THREE.MathUtils.clamp(lookOffsetRef.current.walkZ, -1.8, 2.5);

        const base = STATION_OFFSETS[station];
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

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      renderer.setAnimationLoop(null);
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
