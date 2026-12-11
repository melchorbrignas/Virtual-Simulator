export type AppScreen = 'menu' | 'simulator' | 'instructor' | 'records';

export type BridgeStation =
  | 'helm'
  | 'ecdis'
  | 'radar'
  | 'port_wing'
  | 'starboard_wing'
  | 'captain_chair'
  | 'instructor'
  | 'chase';

export type NavigationEnvironmentId =
  | 'open_sea'
  | 'coastal'
  | 'harbor_approach'
  | 'port_entrance'
  | 'narrow_channel'
  | 'anchorage'
  | 'restricted_visibility';

export type TimeOfDay = 'day' | 'sunset' | 'night' | 'dawn';
export type WeatherCondition = 'clear' | 'fog' | 'rain' | 'storm';

export type TelegraphOrder = -4 | -3 | -2 | -1 | 0 | 1 | 2 | 3 | 4;

export interface TelegraphStep {
  order: TelegraphOrder;
  label: string;
  shortLabel: string;
  targetRpmRatio: number;
}

export interface VesselProfile {
  id: string;
  name: string;
  type: string;
  imo: string;
  callSign: string;
  mmsi: string;
  lengthMeters: number;
  beamMeters: number;
  draftMeters: number;
  displacementTonnes: number;
  maxSpeedKnots: number;
  maxRpm: number;
  maxRudderDeg: number;
  rudderRateDegPerSec: number;
  bowThrusterMaxKn: number;
  /** Turning responsiveness scaling */
  yawAuthority: number;
  /** Longitudinal inertia time constant (seconds) */
  surgeInertia: number;
  /** Yaw inertia damping */
  yawDamping: number;
}

export interface FailureState {
  engineFailure: boolean;
  steeringFailure: boolean;
  jammedRudderDeg: number;
  gpsLoss: boolean;
  manOverboard: boolean;
  mobPosition: { x: number; z: number } | null;
}

export interface VesselState {
  /** World coordinates in meters relative to scenario origin (X = East, Z = South, -Z = North) */
  x: number;
  z: number;
  /** True heading in degrees (0 = North, 90 = East, 180 = South, 270 = West) */
  headingDeg: number;
  /** Course Over Ground in degrees */
  cogDeg: number;
  /** Speed Through Water in knots (signed: negative = astern) */
  stwKnots: number;
  /** Speed Over Ground in knots */
  sogKnots: number;
  /** Lateral sway velocity in m/s */
  swayMps: number;
  /** Rate of turn in degrees per minute */
  rotDegPerMin: number;
  /** Helm steering wheel angle (-360 to +360 deg) */
  wheelAngleDeg: number;
  /** Commanded rudder angle (-35 to +35 deg) */
  commandedRudderDeg: number;
  /** Actual physical rudder angle (-35 to +35 deg) */
  rudderAngleDeg: number;
  /** Engine telegraph order */
  telegraphOrder: TelegraphOrder;
  /** Actual engine RPM */
  engineRpm: number;
  /** Target engine RPM */
  targetRpm: number;
  /** Bow thruster setting (-100% port to +100% starboard) */
  bowThrusterPct: number;
  /** Autopilot enabled */
  autopilotEnabled: boolean;
  /** Autopilot target heading in degrees */
  autopilotHeadingDeg: number;
  /** Navigation lights active */
  navLightsOn: boolean;
  /** Depth under keel in meters */
  depthUnderKeelM: number;
  /** Water depth in meters */
  waterDepthM: number;
  /** Latitude & Longitude derived from origin */
  latitude: number;
  longitude: number;
  /** Wave-induced attitude (radians) */
  rollRad: number;
  pitchRad: number;
  heaveM: number;
  /** Simulation elapsed seconds */
  simTimeSec: number;
  /** Distance to active destination waypoint in NM */
  distanceToDestNm: number;
  /** Cross-track error in meters */
  crossTrackErrorM: number;
}

export interface EnvironmentConfig {
  environmentId: NavigationEnvironmentId;
  timeOfDay: TimeOfDay;
  weather: WeatherCondition;
  windSpeedKnots: number;
  windDirectionDeg: number;
  currentSpeedKnots: number;
  currentDirectionDeg: number;
  waveHeightM: number;
  visibilityNm: number;
}

export interface Waypoint {
  id: string;
  name: string;
  x: number;
  z: number;
  targetSpeedKnots: number;
}

export interface CoastalLandmark {
  id: string;
  name: string;
  type: 'island' | 'headland' | 'port_pier' | 'lighthouse' | 'shoal';
  x: number;
  z: number;
  radiusM: number;
  heightM: number;
}

export interface BuoyMark {
  id: string;
  name: string;
  type: 'port_lateral' | 'starboard_lateral' | 'safe_water' | 'cardinal_north';
  x: number;
  z: number;
  lightColor: string;
  flashPeriodSec: number;
}

export interface TrafficVessel {
  id: string;
  name: string;
  mmsi: string;
  vesselType: 'cargo' | 'tanker' | 'container' | 'pilot' | 'ferry';
  x: number;
  z: number;
  headingDeg: number;
  speedKnots: number;
  lengthM: number;
  beamM: number;
  /** Computed live relative to own ship */
  rangeNm: number;
  bearingDeg: number;
  cpaNm: number;
  tcpaMin: number;
  collisionRisk: 'safe' | 'caution' | 'danger';
  acquired: boolean;
}

export interface TrainingObjective {
  id: string;
  description: string;
  completed: boolean;
  progressPct: number;
}

export interface TrainingModule {
  id: number;
  code: string;
  title: string;
  subtitle: string;
  environmentId: NavigationEnvironmentId;
  defaultTimeOfDay: TimeOfDay;
  defaultWeather: WeatherCondition;
  windSpeedKnots: number;
  currentSpeedKnots: number;
  waveHeightM: number;
  visibilityNm: number;
  startHeadingDeg: number;
  startSpeedOrder: TelegraphOrder;
  startPosition: { x: number; z: number };
  waypoints: Waypoint[];
  briefing: string;
  educationalDebrief: string;
  targetHeadingDeg?: number;
  targetSpeedKnots?: number;
  initialFailure?: Partial<FailureState>;
  objectivesTemplate: { id: string; description: string }[];
}

export interface EvaluationMetrics {
  headingAccuracyScore: number;
  speedManagementScore: number;
  routeAdherenceScore: number;
  rudderControlScore: number;
  collisionAvoidanceScore: number;
  instrumentUsageScore: number;
  alarmResponseScore: number;
  overallScore: number;
  mistakes: string[];
  observations: string[];
  instrumentsOpened: {
    radar: boolean;
    ecdis: boolean;
    ais: boolean;
    vhf: boolean;
  };
  soundSignalsUsed: number;
}

export interface StudentRecord {
  id: string;
  studentName: string;
  studentId: string;
  moduleId: number;
  moduleTitle: string;
  dateIso: string;
  durationSec: number;
  completedObjectives: number;
  totalObjectives: number;
  overallScore: number;
  mistakes: string[];
  observations: string[];
  instructorRemarks: string;
}

export interface CrewMessage {
  id: string;
  timestamp: string;
  sender: 'Captain' | 'Officer of the Watch' | 'Helmsman' | 'Lookout' | 'Chief Engineer' | 'Port Control' | 'VHF Ch 16';
  text: string;
  priority: 'info' | 'advisory' | 'alert';
}

export interface CollisionAlarmState {
  key: string;
  severity: 'warning' | 'imminent';
  sourceType: 'vessel' | 'landmark' | 'shoal' | 'buoy';
  targetName: string;
  distanceMeters: number;
  bearingDeg: number;
  cpaNm?: number;
  tcpaMin?: number;
  message: string;
}

