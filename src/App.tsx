import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Navigation,
  Radar as RadarIcon,
  Radio,
  RotateCcw,
  Save,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AppScreen,
  BridgeStation,
  CollisionAlarmState,
  CrewMessage,
  EnvironmentConfig,
  EvaluationMetrics,
  FailureState,
  StudentRecord,
  TelegraphOrder,
  TrafficVessel,
  TrainingModule,
  TrainingObjective,
  VesselProfile,
  VesselState,
} from './types/maritime';
import { TELEGRAPH_STEPS, VESSEL_PROFILES, getTelegraphStep } from './sim/vessels';
import { getEnvironmentWorld, TRAINING_MODULES } from './sim/scenarios';
import {
  detectCollisionHazard,
  formatLatLon,
  normalizeDeg,
  stepShipPhysics,
  stepTrafficVessels,
  worldToLatLon,
} from './sim/shipPhysics';
import { maritimeAudio } from './sim/commsAudio';
import { evaluateObjectiveProgress } from './sim/evaluation';
import { BridgeViewport } from './components/BridgeViewport';
import {
  InstrumentTab,
  NavigationInstrumentsModal,
} from './components/NavigationInstrumentsModal';
import { InstructorPanel } from './components/InstructorPanel';
import { RecordsModal } from './components/RecordsModal';
import { MainMenu } from './components/MainMenu';
import { UnityBlueprintModal } from './components/UnityBlueprintModal';

const STORAGE_KEY = 'meridian_bridge_vr_records_v1';

function createInitialVesselState(module: TrainingModule, profile: VesselProfile): VesselState {
  const step = getTelegraphStep(module.startSpeedOrder);
  const rpm = step.targetRpmRatio * profile.maxRpm;
  const stw = step.targetRpmRatio * profile.maxSpeedKnots;
  const ll = worldToLatLon(module.startPosition.x, module.startPosition.z);

  return {
    x: module.startPosition.x,
    z: module.startPosition.z,
    headingDeg: module.startHeadingDeg,
    cogDeg: module.startHeadingDeg,
    stwKnots: stw,
    sogKnots: stw,
    swayMps: 0,
    rotDegPerMin: 0,
    wheelAngleDeg: 0,
    commandedRudderDeg: 0,
    rudderAngleDeg: 0,
    telegraphOrder: module.startSpeedOrder,
    engineRpm: rpm,
    targetRpm: rpm,
    bowThrusterPct: 0,
    autopilotEnabled: false,
    autopilotHeadingDeg: module.startHeadingDeg,
    navLightsOn: module.defaultTimeOfDay === 'night' || module.defaultWeather === 'fog',
    depthUnderKeelM: 32,
    waterDepthM: 42,
    latitude: ll.lat,
    longitude: ll.lon,
    rollRad: 0,
    pitchRad: 0,
    heaveM: 0,
    simTimeSec: 0,
    distanceToDestNm: 1.5,
    crossTrackErrorM: 0,
  };
}

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('menu');
  const [studentName, setStudentName] = useState('Cadet M. Brignas');
  const [studentId, setStudentId] = useState('MAR-2026-041');
  const [selectedVessel, setSelectedVessel] = useState<VesselProfile>(VESSEL_PROFILES[0]);
  const [activeModule, setActiveModule] = useState<TrainingModule>(TRAINING_MODULES[0]);

  const [envConfig, setEnvConfig] = useState<EnvironmentConfig>({
    environmentId: TRAINING_MODULES[0].environmentId,
    timeOfDay: TRAINING_MODULES[0].defaultTimeOfDay,
    weather: TRAINING_MODULES[0].defaultWeather,
    windSpeedKnots: TRAINING_MODULES[0].windSpeedKnots,
    windDirectionDeg: 40,
    currentSpeedKnots: TRAINING_MODULES[0].currentSpeedKnots,
    currentDirectionDeg: 115,
    waveHeightM: TRAINING_MODULES[0].waveHeightM,
    visibilityNm: TRAINING_MODULES[0].visibilityNm,
  });

  const [failures, setFailures] = useState<FailureState>({
    engineFailure: false,
    steeringFailure: false,
    jammedRudderDeg: 0,
    gpsLoss: false,
    manOverboard: false,
    mobPosition: null,
  });

  const [paused, setPaused] = useState(false);
  const [activeStation, setActiveStation] = useState<BridgeStation>('helm');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [dockTab, setDockTab] = useState<'controls' | 'stations' | 'objectives'>('controls');
  const [instrumentModal, setInstrumentModal] = useState<InstrumentTab | null>(null);
  const [showUnityModal, setShowUnityModal] = useState(false);
  const [vrComfortVignette, setVrComfortVignette] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);

  // Radar Settings
  const [radarRangeNm, setRadarRangeNm] = useState(3);
  const [radarGain, setRadarGain] = useState(0.65);
  const [radarSeaClutter, setRadarSeaClutter] = useState(0.25);
  const [radarHeadUp, setRadarHeadUp] = useState(true);

  const [activeWpIdx, setActiveWpIdx] = useState(0);

  // Authoritative high-frequency simulation refs + synced React HUD snapshot (~10 Hz)
  const worldData = useMemo(() => getEnvironmentWorld(envConfig.environmentId), [envConfig.environmentId]);
  const vesselStateRef = useRef<VesselState>(createInitialVesselState(TRAINING_MODULES[0], VESSEL_PROFILES[0]));
  const trafficRef = useRef<TrafficVessel[]>(worldData.traffic);

  const [hudVessel, setHudVessel] = useState<VesselState>(vesselStateRef.current);
  const [hudTraffic, setHudTraffic] = useState<TrafficVessel[]>(worldData.traffic);
  const [collisionAlarm, setCollisionAlarm] = useState<CollisionAlarmState | null>(null);
  const [silencedAlarmKey, setSilencedAlarmKey] = useState<string | null>(null);

  // Objectives & Evaluation
  const [objectives, setObjectives] = useState<TrainingObjective[]>(
    TRAINING_MODULES[0].objectivesTemplate.map((o) => ({
      ...o,
      completed: false,
      progressPct: 0,
    }))
  );
  const [evalMetrics, setEvalMetrics] = useState<EvaluationMetrics>({
    headingAccuracyScore: 95,
    speedManagementScore: 95,
    routeAdherenceScore: 95,
    rudderControlScore: 96,
    collisionAvoidanceScore: 100,
    instrumentUsageScore: 70,
    alarmResponseScore: 100,
    overallScore: 93,
    mistakes: [],
    observations: [],
    instrumentsOpened: { radar: false, ecdis: false, ais: false, vhf: false },
    soundSignalsUsed: 0,
  });

  // Objective flags
  const flagsRef = useRef({
    vhfContactedPort: false,
    vhfAlertedUrgency: false,
    usedAstern: false,
    usedBowThruster: false,
    steeringRestored: false,
    lastAlarmKey: '' as string,
  });

  const [crewMessages, setCrewMessages] = useState<CrewMessage[]>([
    {
      id: 'init-1',
      timestamp: '00:00',
      sender: 'Captain',
      text: TRAINING_MODULES[0].briefing,
      priority: 'info',
    },
  ]);

  const [records, setRecords] = useState<StudentRecord[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as StudentRecord[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      // storage full
    }
  }, [records]);

  const pushCrewMsg = useCallback(
    (sender: CrewMessage['sender'], text: string, priority: CrewMessage['priority'] = 'info', speak = false) => {
      const t = vesselStateRef.current.simTimeSec;
      const mins = Math.floor(t / 60);
      const secs = Math.floor(t % 60);
      const ts = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      setCrewMessages((prev) => [
        { id: `${Date.now()}-${Math.random()}`, timestamp: ts, sender, text, priority },
        ...prev.slice(0, 29),
      ]);
      if (speak) {
        maritimeAudio.speakCrew(text);
      }
    },
    []
  );

  // Load scenario/module cleanly
  const loadScenario = useCallback(
    (mod: TrainingModule, vesselOverride?: VesselProfile) => {
      const vProfile = vesselOverride ?? selectedVessel;
      const envWorld = getEnvironmentWorld(mod.environmentId);

      setActiveModule(mod);
      setEnvConfig({
        environmentId: mod.environmentId,
        timeOfDay: mod.defaultTimeOfDay,
        weather: mod.defaultWeather,
        windSpeedKnots: mod.windSpeedKnots,
        windDirectionDeg: 45,
        currentSpeedKnots: mod.currentSpeedKnots,
        currentDirectionDeg: 115,
        waveHeightM: mod.waveHeightM,
        visibilityNm: mod.visibilityNm,
      });

      const initFail: FailureState = {
        engineFailure: Boolean(mod.initialFailure?.engineFailure),
        steeringFailure: Boolean(mod.initialFailure?.steeringFailure),
        jammedRudderDeg: mod.initialFailure?.jammedRudderDeg ?? 0,
        gpsLoss: Boolean(mod.initialFailure?.gpsLoss),
        manOverboard: false,
        mobPosition: null,
      };
      setFailures(initFail);

      const initialState = createInitialVesselState(mod, vProfile);
      vesselStateRef.current = initialState;
      trafficRef.current = envWorld.traffic;
      setHudVessel(initialState);
      setHudTraffic(envWorld.traffic);
      setActiveWpIdx(0);

      setObjectives(
        mod.objectivesTemplate.map((o) => ({
          ...o,
          completed: false,
          progressPct: 0,
        }))
      );

      flagsRef.current = {
        vhfContactedPort: false,
        vhfAlertedUrgency: false,
        usedAstern: false,
        usedBowThruster: false,
        steeringRestored: false,
        lastAlarmKey: '',
      };
      setCollisionAlarm(null);
      setSilencedAlarmKey(null);

      setEvalMetrics({
        headingAccuracyScore: 95,
        speedManagementScore: 95,
        routeAdherenceScore: 95,
        rudderControlScore: 96,
        collisionAvoidanceScore: 100,
        instrumentUsageScore: 70,
        alarmResponseScore: 100,
        overallScore: 93,
        mistakes: [],
        observations: [],
        instrumentsOpened: { radar: false, ecdis: false, ais: false, vhf: false },
        soundSignalsUsed: 0,
      });

      setCrewMessages([
        {
          id: `brief-${Date.now()}`,
          timestamp: '00:00',
          sender: 'Captain',
          text: mod.briefing,
          priority: initFail.steeringFailure ? 'alert' : 'info',
        },
      ]);

      setPaused(false);
      setScreen('simulator');
    },
    [selectedVessel]
  );

  // Sync traffic list if instructor changes environment manually
  useEffect(() => {
    trafficRef.current = worldData.traffic;
    setHudTraffic(worldData.traffic);
  }, [worldData]);

  // Keyboard shortcut H to toggle console dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Authoritative Physics & Evaluation Loop (20 Hz physics, 8 Hz HUD sync)
  useEffect(() => {
    if (screen !== 'simulator' || paused) return;

    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const interval = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const nextOwn = stepShipPhysics(
        vesselStateRef.current,
        selectedVessel,
        envConfig,
        failures,
        activeModule.waypoints,
        activeWpIdx,
        worldData.landmarks,
        dt
      );
      const nextTraffic = stepTrafficVessels(trafficRef.current, nextOwn, dt);

      vesselStateRef.current = nextOwn;
      trafficRef.current = nextTraffic;

      // Auto-advance waypoint when within 210m
      const curWp = activeModule.waypoints[activeWpIdx];
      if (curWp && Math.hypot(curWp.x - nextOwn.x, curWp.z - nextOwn.z) < 210) {
        if (activeWpIdx < activeModule.waypoints.length - 1) {
          const nextIdx = activeWpIdx + 1;
          setActiveWpIdx(nextIdx);
          pushCrewMsg(
            'Officer of the Watch',
            `Passed ${curWp.name}. Altering to next leg: ${activeModule.waypoints[nextIdx].name}.`,
            'info',
            true
          );
        }
      }

      maritimeAudio.updateContinuous(
        nextOwn.engineRpm,
        selectedVessel.maxRpm,
        envConfig.windSpeedKnots,
        nextOwn.sogKnots
      );

      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.12) {
        hudSyncAccum = 0;
        setHudVessel(nextOwn);
        setHudTraffic(nextTraffic);

        // Collision & Grounding Hazard Detection
        const hazard = detectCollisionHazard(
          nextOwn,
          selectedVessel,
          nextTraffic,
          worldData.landmarks,
          worldData.buoys
        );
        setCollisionAlarm(hazard);
        if (hazard && hazard.key !== flagsRef.current.lastAlarmKey) {
          flagsRef.current.lastAlarmKey = hazard.key;
          setSilencedAlarmKey(null);
          pushCrewMsg('Lookout', hazard.message, 'alert', true);
        } else if (!hazard) {
          flagsRef.current.lastAlarmKey = '';
        }

        const dangerVessel = nextTraffic.find((t) => t.collisionRisk === 'danger');

        // Update Objectives & Evaluation Score
        setObjectives((prevObjs) =>
          evaluateObjectiveProgress(
            activeModule,
            nextOwn,
            nextTraffic,
            failures,
            evalMetrics,
            prevObjs,
            flagsRef.current.vhfContactedPort,
            flagsRef.current.vhfAlertedUrgency,
            flagsRef.current.usedAstern,
            flagsRef.current.usedBowThruster,
            flagsRef.current.steeringRestored
          )
        );

        setEvalMetrics((prev) => {
          const mistakes = [...prev.mistakes];
          if (nextOwn.depthUnderKeelM < 2.2 && !mistakes.some((m) => m.includes('Under-Keel'))) {
            mistakes.push('Shallow water / low Under-Keel Clearance (< 2.2m) detected.');
          }
          if (dangerVessel && !mistakes.some((m) => m.includes('CPA'))) {
            mistakes.push(`Close-quarters CPA violation (< 0.35 NM) with ${dangerVessel.name}.`);
          }
          const instCount = Object.values(prev.instrumentsOpened).filter(Boolean).length;
          const instScore = Math.min(100, 65 + instCount * 10 + (prev.soundSignalsUsed > 0 ? 5 : 0));
          const cpaScore = dangerVessel ? Math.max(55, prev.collisionAvoidanceScore - 1) : prev.collisionAvoidanceScore;
          const overall = Math.round(
            (prev.headingAccuracyScore + prev.speedManagementScore + cpaScore + instScore) / 4
          );
          return {
            ...prev,
            collisionAvoidanceScore: cpaScore,
            instrumentUsageScore: instScore,
            overallScore: overall,
            mistakes,
          };
        });
      }
    }, 50);

    return () => clearInterval(interval);
  }, [
    screen,
    paused,
    selectedVessel,
    envConfig,
    failures,
    activeModule,
    activeWpIdx,
    worldData.landmarks,
    worldData.buoys,
    evalMetrics,
    pushCrewMsg,
  ]);

  // Repeating Bridge Collision Alarm Audio Cadence while active and unacknowledged
  useEffect(() => {
    if (screen !== 'simulator' || paused || !collisionAlarm) return;
    if (silencedAlarmKey === collisionAlarm.key) return;

    maritimeAudio.playCollisionAlarm(collisionAlarm.severity);
    const repeatMs = collisionAlarm.severity === 'imminent' ? 1900 : 4200;
    const timer = window.setInterval(() => {
      maritimeAudio.playCollisionAlarm(collisionAlarm.severity);
    }, repeatMs);

    return () => window.clearInterval(timer);
  }, [screen, paused, collisionAlarm, silencedAlarmKey]);

  // Bridge Control Handlers
  const handleWheelChange = useCallback((deltaDeg: number) => {
    maritimeAudio.init();
    const cur = vesselStateRef.current;
    const nextWheel = Math.max(-360, Math.min(360, cur.wheelAngleDeg + deltaDeg));
    vesselStateRef.current = {
      ...cur,
      autopilotEnabled: false,
      wheelAngleDeg: nextWheel,
    };
  }, []);

  const handleSetWheelExact = useCallback((wheelDeg: number) => {
    maritimeAudio.init();
    maritimeAudio.playButtonClick();
    vesselStateRef.current = {
      ...vesselStateRef.current,
      autopilotEnabled: false,
      wheelAngleDeg: Math.max(-360, Math.min(360, wheelDeg)),
    };
  }, []);

  const handleTelegraphOrder = useCallback(
    (order: TelegraphOrder) => {
      maritimeAudio.playTelegraphBell();
      if (order < 0) flagsRef.current.usedAstern = true;
      vesselStateRef.current = { ...vesselStateRef.current, telegraphOrder: order };
      const step = getTelegraphStep(order);
      pushCrewMsg('Chief Engineer', `Engine Room acknowledges: ${step.label}.`, 'info');
    },
    [pushCrewMsg]
  );

  const handleBowThruster = useCallback(
    (pct: number) => {
      maritimeAudio.playButtonClick();
      if (pct !== 0) flagsRef.current.usedBowThruster = true;
      vesselStateRef.current = { ...vesselStateRef.current, bowThrusterPct: pct };
    },
    []
  );

  const handleToggleAutopilot = useCallback(() => {
    maritimeAudio.playButtonClick();
    const cur = vesselStateRef.current;
    const nextAp = !cur.autopilotEnabled;
    vesselStateRef.current = {
      ...cur,
      autopilotEnabled: nextAp,
      autopilotHeadingDeg: Math.round(cur.headingDeg),
    };
    pushCrewMsg(
      'Helmsman',
      nextAp
        ? `Autopilot engaged holding course ${Math.round(cur.headingDeg).toString().padStart(3, '0')}°.`
        : 'Manual hand-steering engaged.',
      'info'
    );
  }, [pushCrewMsg]);

  const handleEmergencyStop = useCallback(() => {
    maritimeAudio.playTelegraphBell();
    maritimeAudio.playAlarmChime();
    vesselStateRef.current = { ...vesselStateRef.current, telegraphOrder: 0 };
    pushCrewMsg('Chief Engineer', 'Emergency Stop executed — Main Engine fuel shut off!', 'alert', true);
  }, [pushCrewMsg]);

  const handleOpenInstrument = useCallback((tab: InstrumentTab) => {
    maritimeAudio.playButtonClick();
    setInstrumentModal(tab);
    setEvalMetrics((prev) => ({
      ...prev,
      instrumentsOpened: {
        ...prev.instrumentsOpened,
        radar: prev.instrumentsOpened.radar || tab === 'radar',
        ecdis: prev.instrumentsOpened.ecdis || tab === 'ecdis',
        ais: prev.instrumentsOpened.ais || tab === 'ais_gps',
        vhf: prev.instrumentsOpened.vhf || tab === 'comms',
      },
    }));
  }, []);

  const handleSoundWhistle = useCallback(
    (pattern: 'prolonged' | 'one_short' | 'five_short') => {
      maritimeAudio.playShipWhistle(pattern);
      setEvalMetrics((prev) => ({ ...prev, soundSignalsUsed: prev.soundSignalsUsed + 1 }));
      const label =
        pattern === 'prolonged'
          ? '1 Prolonged Fog Signal (Rule 35)'
          : pattern === 'one_short'
            ? '1 Short Blast (Altering Starboard)'
            : '5 Short Rapid Blasts (Doubt / Danger Signal)';
      pushCrewMsg('Officer of the Watch', `Sounded ship whistle: ${label}.`, 'info');
    },
    [pushCrewMsg]
  );

  const handleCrewOrder = useCallback(
    (text: string, channel: 'helm' | 'engine' | 'port_control' | 'all_ships') => {
      maritimeAudio.playButtonClick();
      pushCrewMsg('Officer of the Watch', text, 'info');

      const lower = text.toLowerCase();
      // Parse helm heading commands e.g. "steer 045" or "port 15"
      const hdgMatch = lower.match(/(?:steer|course|heading)\s+(\d{1,3})/);
      if (hdgMatch) {
        const targetHdg = normalizeDeg(Number(hdgMatch[1]));
        vesselStateRef.current = {
          ...vesselStateRef.current,
          autopilotEnabled: true,
          autopilotHeadingDeg: targetHdg,
        };
        pushCrewMsg(
          'Helmsman',
          `Aye aye, steering course ${String(targetHdg).padStart(3, '0')}° by helm.`,
          'info',
          true
        );
        return;
      }

      if (channel === 'port_control') {
        flagsRef.current.vhfContactedPort = true;
        pushCrewMsg(
          'Port Control',
          `${selectedVessel.name}, Port Control copies. Cleared to proceed via approach fairway; keep speed below 7 knots.`,
          'advisory',
          true
        );
      } else if (channel === 'engine') {
        flagsRef.current.vhfAlertedUrgency = true;
        const msg = failures.steeringFailure
          ? 'Engine Room copies steering gear failure. Switching to standby hydraulic pump #2 now.'
          : `Main engine nominal at ${Math.round(vesselStateRef.current.engineRpm)} RPM. Steering gear normal.`;
        pushCrewMsg('Chief Engineer', msg, failures.steeringFailure ? 'advisory' : 'info', true);
      } else if (channel === 'all_ships') {
        flagsRef.current.vhfAlertedUrgency = true;
        pushCrewMsg(
          'VHF Ch 16',
          `All stations acknowledge transmission from ${selectedVessel.name}.`,
          'info',
          true
        );
      } else {
        pushCrewMsg(
          'Helmsman',
          `Steady on heading ${Math.round(vesselStateRef.current.headingDeg).toString().padStart(3, '0')}°, rudder ${Math.round(vesselStateRef.current.rudderAngleDeg)}°.`,
          'info',
          true
        );
      }
    },
    [failures.steeringFailure, pushCrewMsg, selectedVessel.name]
  );

  const handleSaveEvaluationRecord = () => {
    const completedCount = objectives.filter((o) => o.completed).length;
    const objBonus = Math.round((completedCount / Math.max(1, objectives.length)) * 20);
    const finalScore = Math.min(100, Math.max(45, Math.round(evalMetrics.overallScore * 0.8 + objBonus)));

    const newRecord: StudentRecord = {
      id: `REC-${Date.now()}`,
      studentName,
      studentId,
      moduleId: activeModule.id,
      moduleTitle: `${activeModule.code}: ${activeModule.title}`,
      dateIso: new Date().toISOString(),
      durationSec: Math.round(vesselStateRef.current.simTimeSec),
      completedObjectives: completedCount,
      totalObjectives: objectives.length,
      overallScore: finalScore,
      mistakes: evalMetrics.mistakes,
      observations: [
        `Max/Current SOG: ${hudVessel.sogKnots.toFixed(1)} kn · Final Heading: ${Math.round(hudVessel.headingDeg)}°`,
        `Instruments inspected: ${Object.entries(evalMetrics.instrumentsOpened)
          .filter(([, v]) => v)
          .map(([k]) => k.toUpperCase())
          .join(', ') || 'Bridge Visuals'}`,
        activeModule.educationalDebrief,
      ],
      instructorRemarks: '',
    };

    setRecords((prev) => [newRecord, ...prev]);
    setScreen('records');
  };

  const { latStr, lonStr } = formatLatLon(hudVessel.latitude, hudVessel.longitude);
  const completedObjCount = objectives.filter((o) => o.completed).length;
  const activeTele = getTelegraphStep(hudVessel.telegraphOrder);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#070d16] text-slate-100 overflow-hidden">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="h-14 shrink-0 flex items-center justify-between gap-8 px-6 border-b border-slate-800 bg-[#080f1a] z-30">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          onClick={() => setScreen('menu')}
          className="text-base font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-sky-300 transition-colors"
        >
          UCMETC FULL SIMULATOR
        </button>

        {/* Zone 2: 4 Single-line Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          <button
            onClick={() => setScreen('menu')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
              screen === 'menu' ? 'text-white underline underline-offset-8 decoration-sky-500' : ''
            }`}
          >
            Main Menu
          </button>
          <button
            onClick={() => setScreen('simulator')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
              screen === 'simulator' ? 'text-white underline underline-offset-8 decoration-sky-500' : ''
            }`}
          >
            Bridge Sim
          </button>
          <button
            onClick={() => setScreen('instructor')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
              screen === 'instructor' ? 'text-white underline underline-offset-8 decoration-sky-500' : ''
            }`}
          >
            Instructor
          </button>
          <button
            onClick={() => setScreen('records')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
              screen === 'records' ? 'text-white underline underline-offset-8 decoration-sky-500' : ''
            }`}
          >
            Records
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setShowUnityModal(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Unity 6 C# SDK
          </button>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="relative flex-1 overflow-hidden">
        {screen === 'menu' && (
          <MainMenu
            studentName={studentName}
            studentId={studentId}
            onChangeStudent={(n, i) => {
              setStudentName(n);
              setStudentId(i);
            }}
            selectedVessel={selectedVessel}
            onSelectVessel={(v) => setSelectedVessel(v)}
            vrComfortVignette={vrComfortVignette}
            onToggleVrComfort={() => setVrComfortVignette((v) => !v)}
            audioMuted={audioMuted}
            onToggleAudio={() => {
              const next = !audioMuted;
              setAudioMuted(next);
              maritimeAudio.setMuted(next);
            }}
            onStartModule={(mod) => loadScenario(mod)}
            onStartFreeNav={() =>
              loadScenario({
                ...TRAINING_MODULES[0],
                id: 0,
                code: 'FREE',
                title: 'Free Navigation Watch',
                subtitle: 'Unrestricted ship handling and navigation practice.',
                briefing: 'Free navigation active. Adjust course, speed, or weather from Instructor Mode at any time.',
              })
            }
            onOpenInstructor={() => setScreen('instructor')}
            onOpenRecords={() => setScreen('records')}
            onOpenUnityBlueprint={() => setShowUnityModal(true)}
          />
        )}

        {screen === 'instructor' && (
          <InstructorPanel
            envConfig={envConfig}
            onUpdateEnv={(patch) => setEnvConfig((e) => ({ ...e, ...patch }))}
            selectedVessel={selectedVessel}
            onSelectVessel={(v) => setSelectedVessel(v)}
            failures={failures}
            onUpdateFailures={(patch) => setFailures((f) => ({ ...f, ...patch }))}
            activeModule={activeModule}
            onLoadModule={(m) => loadScenario(m)}
            paused={paused}
            onTogglePause={() => setPaused((p) => !p)}
            onResetScenario={() => loadScenario(activeModule)}
            onEnterSimulator={() => setScreen('simulator')}
            onSetStartPose={(hdg, order) => {
              const step = getTelegraphStep(order as TelegraphOrder);
              vesselStateRef.current = {
                ...vesselStateRef.current,
                headingDeg: hdg,
                telegraphOrder: order as TelegraphOrder,
                engineRpm: step.targetRpmRatio * selectedVessel.maxRpm,
                stwKnots: step.targetRpmRatio * selectedVessel.maxSpeedKnots,
                sogKnots: step.targetRpmRatio * selectedVessel.maxSpeedKnots,
              };
            }}
          />
        )}

        {screen === 'records' && (
          <RecordsModal
            records={records}
            onUpdateRemark={(id, remark) =>
              setRecords((prev) =>
                prev.map((r) => (r.id === id ? { ...r, instructorRemarks: remark } : r))
              )
            }
            onDeleteRecord={(id) =>
              setRecords((prev) => prev.filter((r) => r.id !== id))
            }
            onBackToBridge={() => setScreen('simulator')}
          />
        )}

        {screen === 'simulator' && (
          <div className="relative w-full h-full">
            <BridgeViewport
              vesselStateRef={vesselStateRef}
              trafficRef={trafficRef}
              envConfig={envConfig}
              landmarks={worldData.landmarks}
              buoys={worldData.buoys}
              waypoints={activeModule.waypoints}
              activeWpIdx={activeWpIdx}
              activeStation={activeStation}
              vrComfortVignette={vrComfortVignette}
              radarRangeNm={radarRangeNm}
              radarGain={radarGain}
              radarSeaClutter={radarSeaClutter}
              radarHeadUp={radarHeadUp}
              collisionAlarmSeverity={collisionAlarm?.severity ?? null}
              onWheelChange={handleWheelChange}
              onCenterHelm={() => handleSetWheelExact(0)}
              onTelegraphStep={handleTelegraphOrder}
              onToggleAutopilot={handleToggleAutopilot}
              onEmergencyStop={handleEmergencyStop}
              onOpenInstrument={(panel) => handleOpenInstrument(panel)}
              onCycleRadarRange={() => {
                const ranges = [0.75, 1.5, 3, 6, 12];
                setRadarRangeNm((prev) => {
                  const idx = ranges.indexOf(prev);
                  return ranges[(idx + 1) % ranges.length];
                });
              }}
              onToggleRadarMode={() => setRadarHeadUp((prev) => !prev)}
              onCycleStation={() => {
                const order: BridgeStation[] = [
                  'helm',
                  'port_wing',
                  'starboard_wing',
                  'ecdis',
                  'radar',
                  'instructor',
                ];
                setActiveStation((prev) => {
                  const idx = order.indexOf(prev);
                  return order[(idx + 1) % order.length];
                });
              }}
              onSelectStation={(st) => setActiveStation(st)}
              onSoundWhistle={() => handleSoundWhistle('prolonged')}
            />

            {/* Compact Top-Left Repeater Bar (No backdrop-blur over WebGL, solid dark slate) */}
            <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-4 px-4 py-2 rounded-lg bg-[#080f1a]/94 border border-slate-800 shadow-lg">
              <div>
                <div className="text-[10px] text-slate-400">HDG / COG</div>
                <div className="font-mono-tabular text-sm font-semibold text-sky-400">
                  {Math.round(normalizeDeg(hudVessel.headingDeg)).toString().padStart(3, '0')}° /{' '}
                  {Math.round(normalizeDeg(hudVessel.cogDeg)).toString().padStart(3, '0')}°
                </div>
              </div>
              <div className="h-6 w-px bg-slate-800" />
              <div>
                <div className="text-[10px] text-slate-400">SOG / STW</div>
                <div className="font-mono-tabular text-sm font-semibold text-white">
                  {hudVessel.sogKnots.toFixed(1)} / {hudVessel.stwKnots.toFixed(1)} kn
                </div>
              </div>
              <div className="h-6 w-px bg-slate-800" />
              <div>
                <div className="text-[10px] text-slate-400">RUDDER</div>
                <div className="font-mono-tabular text-sm font-semibold text-slate-100">
                  {Math.abs(hudVessel.rudderAngleDeg) < 0.5
                    ? 'MID 0°'
                    : hudVessel.rudderAngleDeg < 0
                      ? `PORT ${Math.abs(hudVessel.rudderAngleDeg).toFixed(0)}°`
                      : `STBD ${hudVessel.rudderAngleDeg.toFixed(0)}°`}
                </div>
              </div>
              <div className="h-6 w-px bg-slate-800" />
              <div>
                <div className="text-[10px] text-slate-400">RPM / ENGINE</div>
                <div className="font-mono-tabular text-sm font-semibold text-emerald-400">
                  {Math.round(hudVessel.engineRpm)} · {activeTele.shortLabel}
                </div>
              </div>
              <div className="h-6 w-px bg-slate-800 hidden sm:block" />
              <div className="hidden sm:block">
                <div className="text-[10px] text-slate-400">UKC / POS</div>
                <div className="font-mono-tabular text-xs font-medium text-slate-300">
                  {hudVessel.depthUnderKeelM.toFixed(1)}m ·{' '}
                  {failures.gpsLoss ? 'GPS LOST' : `${latStr} ${lonStr}`}
                </div>
              </div>
            </div>

            {/* Collision & Grounding Bridge Alarm Banner */}
            {collisionAlarm && (
              <div
                role="alert"
                className={`absolute top-20 left-1/2 -translate-x-1/2 z-30 w-[min(780px,94vw)] flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg border shadow-2xl ${
                  collisionAlarm.severity === 'imminent'
                    ? 'bg-red-950/96 border-red-500 text-red-50'
                    : 'bg-amber-950/95 border-amber-500 text-amber-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AlertTriangle
                    className={`w-5 h-5 shrink-0 ${
                      collisionAlarm.severity === 'imminent' ? 'text-red-400' : 'text-amber-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold tracking-wide">
                      {collisionAlarm.severity === 'imminent'
                        ? 'COLLISION IMMINENT — TAKE EVASIVE ACTION'
                        : 'COLLISION / GROUNDING WARNING'}
                    </div>
                    <div className="text-xs opacity-90 truncate">
                      {collisionAlarm.message}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleSoundWhistle('five_short')}
                    className="px-2.5 py-1.5 rounded bg-slate-900/90 hover:bg-slate-800 border border-white/20 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    5-Short Whistle
                  </button>
                  <button
                    onClick={handleEmergencyStop}
                    className="px-2.5 py-1.5 rounded bg-red-600 hover:bg-red-500 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    All Stop
                  </button>
                  <button
                    onClick={() => setSilencedAlarmKey(collisionAlarm.key)}
                    className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-medium text-white whitespace-nowrap"
                  >
                    {silencedAlarmKey === collisionAlarm.key ? 'Silenced' : 'Acknowledge'}
                  </button>
                </div>
              </div>
            )}

            {/* Active Failure / Alarm Banner if triggered */}
            {(failures.engineFailure || failures.steeringFailure || failures.gpsLoss) && (
              <div className="absolute top-16 left-3 z-20 flex items-center gap-3 px-3.5 py-2 rounded-lg bg-red-950/95 border border-red-600 text-xs text-red-100 shadow-lg">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <span>
                  {failures.steeringFailure
                    ? `Steering Gear Jammed at ${failures.jammedRudderDeg}°`
                    : failures.engineFailure
                      ? 'Main Engine Blackout'
                      : 'GPS Signal Lost'}
                </span>
                {failures.steeringFailure && (
                  <button
                    onClick={() => {
                      flagsRef.current.steeringRestored = true;
                      setFailures((f) => ({ ...f, steeringFailure: false, jammedRudderDeg: 0 }));
                      pushCrewMsg('Chief Engineer', 'Standby Hydraulic Pump #2 online — Steering restored!', 'info', true);
                    }}
                    className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-semibold"
                  >
                    Restore Steering
                  </button>
                )}
              </div>
            )}

            {/* Collapsible Bottom Control Dock (Zero Center Occlusion) */}
            <div
              className={`fixed left-1/2 -translate-x-1/2 z-30 w-[min(960px,95vw)] transition-transform duration-200 ${
                dockCollapsed ? 'bottom-3 translate-y-[calc(100%-34px)]' : 'bottom-3 translate-y-0'
              }`}
            >
              {/* Toggle Bar */}
              <div className="flex justify-center">
                <button
                  onClick={() => setDockCollapsed((c) => !c)}
                  className="flex items-center gap-2 px-4 py-1.5 rounded-t-lg bg-[#09111d] border border-b-0 border-slate-700 text-xs font-medium text-slate-300 hover:text-white"
                >
                  {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  {dockCollapsed ? 'Show Bridge Controls (H)' : 'Hide Controls (H)'}
                </button>
              </div>

              <div className="rounded-xl border border-slate-700/90 bg-[#09111d]/96 shadow-2xl p-3.5 space-y-3">
                {/* Dock Sub-Tabs + Quick Instrument Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setDockTab('controls')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        dockTab === 'controls'
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-800/80 text-slate-300 hover:text-white'
                      }`}
                    >
                      Helm &amp; Telegraph
                    </button>
                    <button
                      onClick={() => setDockTab('stations')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        dockTab === 'stations'
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-800/80 text-slate-300 hover:text-white'
                      }`}
                    >
                      Bridge Stations
                    </button>
                    <button
                      onClick={() => setDockTab('objectives')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        dockTab === 'objectives'
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-800/80 text-slate-300 hover:text-white'
                      }`}
                    >
                      Mission ({completedObjCount}/{objectives.length})
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    <button
                      onClick={() => handleOpenInstrument('radar')}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-emerald-950/60 border border-emerald-700/60 text-emerald-300 text-xs font-medium hover:bg-emerald-900/60 whitespace-nowrap"
                    >
                      <RadarIcon className="w-3.5 h-3.5" />
                      Radar
                    </button>
                    <button
                      onClick={() => handleOpenInstrument('ecdis')}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-sky-950/60 border border-sky-700/60 text-sky-300 text-xs font-medium hover:bg-sky-900/60 whitespace-nowrap"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      ECDIS
                    </button>
                    <button
                      onClick={() => handleOpenInstrument('ais_gps')}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium hover:bg-slate-700 whitespace-nowrap"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      AIS / GPS
                    </button>
                    <button
                      onClick={() => handleOpenInstrument('comms')}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-amber-950/50 border border-amber-700/60 text-amber-300 text-xs font-medium hover:bg-amber-900/50 whitespace-nowrap"
                    >
                      <Radio className="w-3.5 h-3.5" />
                      VHF / Crew
                    </button>
                    <button
                      onClick={() => handleSoundWhistle('prolonged')}
                      title="Sound Prolonged Fog Signal"
                      className="px-2.5 py-1.5 rounded-md bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium hover:bg-slate-700 whitespace-nowrap"
                    >
                      Whistle
                    </button>
                    <button
                      onClick={() => {
                        const next = !audioMuted;
                        setAudioMuted(next);
                        maritimeAudio.setMuted(next);
                      }}
                      aria-label="Toggle Audio"
                      className="p-1.5 rounded-md bg-slate-800 border border-slate-700 text-slate-300 hover:text-white"
                    >
                      {audioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Tab 1: Physical Helm, Telegraph, Bow Thruster & Bridge Switches */}
                {dockTab === 'controls' && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                    {/* Helm / Rudder Wheel Control */}
                    <div className="md:col-span-5 rounded-lg bg-[#070d16] border border-slate-800 p-2.5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400 font-medium">Helm Steering Wheel</span>
                        <span className="font-mono-tabular text-sky-400 font-semibold">
                          Cmd {hudVessel.commandedRudderDeg.toFixed(0)}° · ROT {hudVessel.rotDegPerMin.toFixed(1)}°/m
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-360}
                        max={360}
                        step={5}
                        value={Math.round(hudVessel.wheelAngleDeg)}
                        onChange={(e) => handleSetWheelExact(Number(e.target.value))}
                        className="w-full accent-sky-500"
                      />
                      <div className="grid grid-cols-5 gap-1">
                        {[
                          { label: 'Port 35', deg: -360 },
                          { label: 'Port 15', deg: -155 },
                          { label: 'Mid 0', deg: 0 },
                          { label: 'Stbd 15', deg: 155 },
                          { label: 'Stbd 35', deg: 360 },
                        ].map((b) => (
                          <button
                            key={b.label}
                            onClick={() => handleSetWheelExact(b.deg)}
                            className="py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-mono-tabular text-slate-200"
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Engine Telegraph */}
                    <div className="md:col-span-5 rounded-lg bg-[#070d16] border border-slate-800 p-2.5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400 font-medium">Engine Telegraph</span>
                        <span className="font-mono-tabular text-emerald-400 font-semibold">
                          {activeTele.label}
                        </span>
                      </div>
                      <div className="grid grid-cols-9 gap-1">
                        {TELEGRAPH_STEPS.map((st) => (
                          <button
                            key={st.order}
                            onClick={() => handleTelegraphOrder(st.order)}
                            className={`py-1.5 rounded text-[10px] font-mono-tabular font-semibold transition-colors ${
                              hudVessel.telegraphOrder === st.order
                                ? st.order < 0
                                  ? 'bg-amber-600 text-white'
                                  : st.order === 0
                                    ? 'bg-red-600 text-white'
                                    : 'bg-emerald-600 text-white'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {st.shortLabel}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-400">Bow Thruster:</span>
                        <div className="flex gap-1">
                          {[
                            { l: 'P 100%', v: -100 },
                            { l: 'P 50%', v: -50 },
                            { l: 'Off', v: 0 },
                            { l: 'S 50%', v: 50 },
                            { l: 'S 100%', v: 100 },
                          ].map((bt) => (
                            <button
                              key={bt.l}
                              onClick={() => handleBowThruster(bt.v)}
                              className={`px-2 py-0.5 rounded font-mono-tabular ${
                                hudVessel.bowThrusterPct === bt.v
                                  ? 'bg-sky-600 text-white'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {bt.l}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Autopilot / Nav Lights / E-Stop */}
                    <div className="md:col-span-2 flex md:flex-col gap-1.5">
                      <button
                        onClick={handleToggleAutopilot}
                        className={`flex-1 py-1.5 px-2 rounded text-xs font-semibold transition-colors ${
                          hudVessel.autopilotEnabled
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        AP {hudVessel.autopilotEnabled ? `${hudVessel.autopilotHeadingDeg}°` : 'OFF'}
                      </button>
                      <button
                        onClick={() => {
                          maritimeAudio.playButtonClick();
                          vesselStateRef.current = {
                            ...vesselStateRef.current,
                            navLightsOn: !vesselStateRef.current.navLightsOn,
                          };
                        }}
                        className={`flex-1 py-1.5 px-2 rounded text-xs font-medium ${
                          hudVessel.navLightsOn
                            ? 'bg-amber-600/30 border border-amber-500/50 text-amber-200'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        Nav Lights
                      </button>
                      <button
                        onClick={handleEmergencyStop}
                        className="flex-1 py-1.5 px-2 rounded bg-red-700 hover:bg-red-600 text-xs font-semibold text-white"
                      >
                        E-Stop
                      </button>
                    </div>
                  </div>
                )}

                {/* Tab 2: Camera Bridge Stations & Deck Teleport Pads */}
                {dockTab === 'stations' && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'helm', label: 'Helm Station' },
                          { id: 'ecdis', label: 'ECDIS Desk' },
                          { id: 'radar', label: 'Radar Console' },
                          { id: 'port_wing', label: 'Port Bridge Wing' },
                          { id: 'starboard_wing', label: 'Starboard Wing' },
                          { id: 'captain_chair', label: "Captain's Chair" },
                          { id: 'instructor', label: 'Instructor Station' },
                          { id: 'chase', label: 'External Chase' },
                        ] as { id: BridgeStation; label: string }[]
                      ).map((st) => (
                        <button
                          key={st.id}
                          onClick={() => setActiveStation(st.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                            activeStation === st.id
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Click floor pads or hold VR Left Grip for parabolic teleport · WASD to walk
                    </span>
                  </div>
                )}

                {/* Tab 3: Live Mission Objectives & Report Export */}
                {dockTab === 'objectives' && (
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {objectives.map((obj) => (
                        <div
                          key={obj.id}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs ${
                            obj.completed
                              ? 'border-emerald-700/60 bg-emerald-950/30 text-emerald-200'
                              : 'border-slate-800 bg-[#070d16] text-slate-300'
                          }`}
                        >
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 ${
                              obj.completed ? 'text-emerald-400' : 'text-slate-600'
                            }`}
                          />
                          <span className="truncate">{obj.description}</span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => loadScenario(activeModule)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restart
                      </button>
                      <button
                        onClick={handleSaveEvaluationRecord}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save &amp; Evaluate ({evalMetrics.overallScore}%)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Full Instrument Workstation Modal */}
      {instrumentModal && (
        <NavigationInstrumentsModal
          activeTab={instrumentModal}
          onSelectTab={(t) => handleOpenInstrument(t)}
          onClose={() => setInstrumentModal(null)}
          vesselState={hudVessel}
          profile={selectedVessel}
          envConfig={envConfig}
          traffic={hudTraffic}
          landmarks={worldData.landmarks}
          buoys={worldData.buoys}
          waypoints={activeModule.waypoints}
          activeWpIdx={activeWpIdx}
          radarRangeNm={radarRangeNm}
          setRadarRangeNm={setRadarRangeNm}
          radarGain={radarGain}
          setRadarGain={setRadarGain}
          radarSeaClutter={radarSeaClutter}
          setRadarSeaClutter={setRadarSeaClutter}
          radarHeadUp={radarHeadUp}
          setRadarHeadUp={setRadarHeadUp}
          gpsLoss={failures.gpsLoss}
          crewMessages={crewMessages}
          onSendCrewOrder={handleCrewOrder}
          onSoundWhistle={handleSoundWhistle}
          onSelectWaypoint={(idx) => setActiveWpIdx(idx)}
        />
      )}

      {/* Unity 6 & Meta Quest 3 C# SDK Blueprint Modal */}
      {showUnityModal && <UnityBlueprintModal onClose={() => setShowUnityModal(false)} />}
    </div>
  );
}
