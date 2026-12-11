import {
  BuoyMark,
  CoastalLandmark,
  NavigationEnvironmentId,
  TrafficVessel,
  TrainingModule,
} from '../types/maritime';

export interface EnvironmentWorldData {
  id: NavigationEnvironmentId;
  name: string;
  description: string;
  landmarks: CoastalLandmark[];
  buoys: BuoyMark[];
  traffic: TrafficVessel[];
}

export function getEnvironmentWorld(envId: NavigationEnvironmentId): EnvironmentWorldData {
  switch (envId) {
    case 'coastal':
      return {
        id: 'coastal',
        name: 'Coastal Navigation Sector',
        description: 'Offshore shipping lane parallel to rocky headlands, lighthouse point, and coastal shoals.',
        landmarks: [
          { id: 'c1', name: 'Cape Meridian Headland', type: 'headland', x: 1650, z: -2400, radiusM: 550, heightM: 72 },
          { id: 'c2', name: 'Meridian Point Lighthouse', type: 'lighthouse', x: 1220, z: -2150, radiusM: 45, heightM: 48 },
          { id: 'c3', name: 'Sentinel Island', type: 'island', x: -1950, z: -4200, radiusM: 640, heightM: 95 },
          { id: 'c4', name: 'East Shoal Bank', type: 'shoal', x: 920, z: -1350, radiusM: 220, heightM: 3 },
        ],
        buoys: [
          { id: 'cb1', name: 'Fairway Stbd #2', type: 'starboard_lateral', x: 520, z: -1200, lightColor: '#22c55e', flashPeriodSec: 3.0 },
          { id: 'cb2', name: 'Fairway Port #1', type: 'port_lateral', x: -480, z: -1400, lightColor: '#ef4444', flashPeriodSec: 3.0 },
          { id: 'cb3', name: 'Cape Cardinal N', type: 'cardinal_north', x: 760, z: -2600, lightColor: '#f8fafc', flashPeriodSec: 1.5 },
          { id: 'cb4', name: 'Channel Stbd #4', type: 'starboard_lateral', x: 460, z: -3800, lightColor: '#22c55e', flashPeriodSec: 4.0 },
        ],
        traffic: [
          makeTraffic('tv1', 'M/V Nordic Star', '257891000', 'cargo', -880, -2800, 175, 11.5, 145, 22),
          makeTraffic('tv2', 'M/T Coral Crown', '563902110', 'tanker', 1400, -3400, 225, 10.0, 190, 28),
        ],
      };

    case 'harbor_approach':
      return {
        id: 'harbor_approach',
        name: 'Harbor Approach & Pilot Station',
        description: 'Outer anchorage and dredged approach channel leading toward commercial terminal breakwaters.',
        landmarks: [
          { id: 'h1', name: 'North Breakwater Head', type: 'port_pier', x: -380, z: -3400, radiusM: 180, heightM: 12 },
          { id: 'h2', name: 'South Breakwater Light', type: 'lighthouse', x: 380, z: -3400, radiusM: 65, heightM: 28 },
          { id: 'h3', name: 'Harbor Terminal Basin', type: 'port_pier', x: 680, z: -4350, radiusM: 480, heightM: 18 },
          { id: 'h4', name: 'West Bay Island', type: 'island', x: -1600, z: -2600, radiusM: 420, heightM: 58 },
        ],
        buoys: [
          { id: 'hb1', name: 'Approach Fairway RW', type: 'safe_water', x: 0, z: -900, lightColor: '#f8fafc', flashPeriodSec: 2.5 },
          { id: 'hb2', name: 'Approach Port #1', type: 'port_lateral', x: -240, z: -1700, lightColor: '#ef4444', flashPeriodSec: 3.0 },
          { id: 'hb3', name: 'Approach Stbd #2', type: 'starboard_lateral', x: 240, z: -1700, lightColor: '#22c55e', flashPeriodSec: 3.0 },
          { id: 'hb4', name: 'Approach Port #3', type: 'port_lateral', x: -220, z: -2600, lightColor: '#ef4444', flashPeriodSec: 3.0 },
          { id: 'hb5', name: 'Approach Stbd #4', type: 'starboard_lateral', x: 220, z: -2600, lightColor: '#22c55e', flashPeriodSec: 3.0 },
        ],
        traffic: [
          makeTraffic('hp1', 'Pilot Boat Alpha', '563001900', 'pilot', 310, -1450, 195, 13.0, 24, 6),
          makeTraffic('hp2', 'M/V Harbor Trader', '477120300', 'container', -90, -3900, 180, 7.5, 160, 24),
        ],
      };

    case 'port_entrance':
      return {
        id: 'port_entrance',
        name: 'Port Entrance & Berth Approach',
        description: 'Confined harbor entrance between stone breakwaters with cross-traffic and tug/pilot coordination.',
        landmarks: [
          { id: 'pe1', name: 'West Mole Pier', type: 'port_pier', x: -340, z: -1950, radiusM: 210, heightM: 14 },
          { id: 'pe2', name: 'East Mole Pier', type: 'port_pier', x: 340, z: -1950, radiusM: 210, heightM: 14 },
          { id: 'pe3', name: 'Container Terminal Berth 4', type: 'port_pier', x: 520, z: -3100, radiusM: 360, heightM: 22 },
          { id: 'pe4', name: 'Entrance Beacon', type: 'lighthouse', x: 260, z: -1820, radiusM: 35, heightM: 24 },
        ],
        buoys: [
          { id: 'pb1', name: 'Gate Port #1', type: 'port_lateral', x: -170, z: -1100, lightColor: '#ef4444', flashPeriodSec: 2.5 },
          { id: 'pb2', name: 'Gate Stbd #2', type: 'starboard_lateral', x: 170, z: -1100, lightColor: '#22c55e', flashPeriodSec: 2.5 },
          { id: 'pb3', name: 'Basin Port #3', type: 'port_lateral', x: -180, z: -2400, lightColor: '#ef4444', flashPeriodSec: 3.0 },
          { id: 'pb4', name: 'Basin Stbd #4', type: 'starboard_lateral', x: 180, z: -2400, lightColor: '#22c55e', flashPeriodSec: 3.0 },
        ],
        traffic: [
          makeTraffic('pet1', 'Harbor Ferry Express', '563442100', 'ferry', -750, -2300, 90, 9.5, 65, 14),
        ],
      };

    case 'narrow_channel':
      return {
        id: 'narrow_channel',
        name: 'Narrow Dredged Channel',
        description: 'Buoyed Traffic Separation Scheme with shallow banks on both flanks and overtaking/meeting vessels.',
        landmarks: [
          { id: 'nc1', name: 'West Ridge Island', type: 'island', x: -820, z: -2200, radiusM: 380, heightM: 64 },
          { id: 'nc2', name: 'East Reef Headland', type: 'headland', x: 860, z: -2600, radiusM: 410, heightM: 52 },
          { id: 'nc3', name: 'North Bend Lighthouse', type: 'lighthouse', x: -580, z: -3900, radiusM: 40, heightM: 36 },
        ],
        buoys: [
          { id: 'nb1', name: 'Gate 1 Port', type: 'port_lateral', x: -185, z: -900, lightColor: '#ef4444', flashPeriodSec: 2.5 },
          { id: 'nb2', name: 'Gate 1 Stbd', type: 'starboard_lateral', x: 185, z: -900, lightColor: '#22c55e', flashPeriodSec: 2.5 },
          { id: 'nb3', name: 'Gate 2 Port', type: 'port_lateral', x: -185, z: -1900, lightColor: '#ef4444', flashPeriodSec: 2.5 },
          { id: 'nb4', name: 'Gate 2 Stbd', type: 'starboard_lateral', x: 185, z: -1900, lightColor: '#22c55e', flashPeriodSec: 2.5 },
          { id: 'nb5', name: 'Gate 3 Port', type: 'port_lateral', x: 40, z: -2900, lightColor: '#ef4444', flashPeriodSec: 2.5 },
          { id: 'nb6', name: 'Gate 3 Stbd', type: 'starboard_lateral', x: 410, z: -2900, lightColor: '#22c55e', flashPeriodSec: 2.5 },
        ],
        traffic: [
          makeTraffic('nct1', 'M/V Strait Challenger', '371204900', 'cargo', -85, -3100, 180, 9.0, 155, 23),
        ],
      };

    case 'anchorage':
      return {
        id: 'anchorage',
        name: 'Outer Anchorage Area',
        description: 'Sheltered deep-water anchorage zone with anchored ships and approach fairway.',
        landmarks: [
          { id: 'an1', name: 'Anchor Bay Headland', type: 'headland', x: -2200, z: -2800, radiusM: 700, heightM: 88 },
          { id: 'an2', name: 'Anchor Point Light', type: 'lighthouse', x: -1450, z: -2200, radiusM: 42, heightM: 32 },
        ],
        buoys: [
          { id: 'ab1', name: 'Anchorage Limit NE', type: 'cardinal_north', x: 650, z: -1600, lightColor: '#f8fafc', flashPeriodSec: 2.0 },
          { id: 'ab2', name: 'Anchorage Limit NW', type: 'safe_water', x: -450, z: -1600, lightColor: '#f8fafc', flashPeriodSec: 3.5 },
          { id: 'ab3', name: 'Berth Sector B', type: 'starboard_lateral', x: 520, z: -2900, lightColor: '#22c55e', flashPeriodSec: 4.0 },
        ],
        traffic: [
          makeTraffic('ant1', 'M/V Jade Voyager (Anchored)', '412883100', 'cargo', -680, -2300, 315, 0.0, 175, 28),
          makeTraffic('ant2', 'M/T Southern Crest (Anchored)', '538004120', 'tanker', 820, -2600, 310, 0.0, 210, 32),
        ],
      };

    case 'restricted_visibility':
      return {
        id: 'restricted_visibility',
        name: 'Restricted Visibility Sector',
        description: 'Dense coastal advection fog requiring continuous X-Band radar plotting, sound signals, and safe speed.',
        landmarks: [
          { id: 'rv1', name: 'Fog Bank Island', type: 'island', x: 1850, z: -2900, radiusM: 520, heightM: 68 },
          { id: 'rv2', name: 'Horn Point Lighthouse', type: 'lighthouse', x: 1320, z: -2650, radiusM: 45, heightM: 42 },
        ],
        buoys: [
          { id: 'rb1', name: 'Racon Buoy Alpha', type: 'safe_water', x: 0, z: -1400, lightColor: '#f8fafc', flashPeriodSec: 2.0 },
          { id: 'rb2', name: 'Sector Buoy Stbd', type: 'starboard_lateral', x: 650, z: -2800, lightColor: '#22c55e', flashPeriodSec: 3.0 },
        ],
        traffic: [
          makeTraffic('rvt1', 'M/V Baltic Arrow', '211498200', 'container', -1100, -2700, 92, 11.2, 195, 29),
          makeTraffic('rvt2', 'M/T Aegean Wave', '240881200', 'tanker', 450, -4100, 185, 10.5, 182, 27),
        ],
      };

    case 'open_sea':
    default:
      return {
        id: 'open_sea',
        name: 'Open Sea Shipping Lane',
        description: 'Deep-water blue-ocean passage with crossing merchant vessels for COLREG watchkeeping.',
        landmarks: [
          { id: 'os1', name: 'Distant Atoll Peak', type: 'island', x: 4200, z: -5500, radiusM: 750, heightM: 110 },
        ],
        buoys: [
          { id: 'ob1', name: 'ODAS Met Buoy', type: 'safe_water', x: -750, z: -1800, lightColor: '#f59e0b', flashPeriodSec: 4.0 },
        ],
        traffic: [
          makeTraffic('ost1', 'M/V Atlantic Pioneer', '636019820', 'container', 1550, -2450, 268, 13.5, 220, 32),
          makeTraffic('ost2', 'M/T Orion Venture', '354991000', 'tanker', -1800, -3200, 122, 11.0, 185, 28),
          makeTraffic('ost3', 'M/V Coral Express', '563201880', 'cargo', 420, -4500, 190, 12.2, 150, 23),
        ],
      };
  }
}

function makeTraffic(
  id: string,
  name: string,
  mmsi: string,
  vesselType: TrafficVessel['vesselType'],
  x: number,
  z: number,
  headingDeg: number,
  speedKnots: number,
  lengthM: number,
  beamM: number
): TrafficVessel {
  return {
    id,
    name,
    mmsi,
    vesselType,
    x,
    z,
    headingDeg,
    speedKnots,
    lengthM,
    beamM,
    rangeNm: 1.5,
    bearingDeg: 0,
    cpaNm: 1.0,
    tcpaMin: 10,
    collisionRisk: 'safe',
    acquired: true,
  };
}

export const TRAINING_MODULES: TrainingModule[] = [
  {
    id: 1,
    code: 'MOD-01',
    title: 'Basic Bridge Familiarization',
    subtitle: 'Explore the bridge stations, inspect navigation instruments, and execute basic helm orders.',
    environmentId: 'open_sea',
    defaultTimeOfDay: 'day',
    defaultWeather: 'clear',
    windSpeedKnots: 8,
    currentSpeedKnots: 0.4,
    waveHeightM: 0.8,
    visibilityNm: 10,
    startHeadingDeg: 0,
    startSpeedOrder: 2,
    startPosition: { x: 0, z: 0 },
    targetHeadingDeg: 20,
    waypoints: [
      { id: 'wp1', name: 'WP1 Departure', x: 0, z: -1200, targetSpeedKnots: 8 },
      { id: 'wp2', name: 'WP2 Calibration', x: 550, z: -2600, targetSpeedKnots: 8 },
    ],
    briefing:
      'Welcome to the bridge. Walk or switch stations between Helm, ECDIS, Radar, and Bridge Wings. Test the steering wheel, inspect Radar & ECDIS displays, and alter course 20° to Starboard.',
    educationalDebrief:
      'Bridge familiarization builds spatial awareness between physical helm/telegraph controls and real-time navigational repeaters (Gyrocompass, Rudder Angle Indicator, Speed Log, Radar, and ECDIS).',
    objectivesTemplate: [
      { id: 'inspect_radar', description: 'Open and inspect the X-Band Marine Radar console' },
      { id: 'inspect_ecdis', description: 'Open and inspect the ECDIS electronic chart display' },
      { id: 'helm_turn', description: 'Apply helm steering to turn vessel onto heading 020° (±5°)' },
      { id: 'telegraph_adj', description: 'Adjust Engine Telegraph to Half Ahead or higher' },
    ],
  },
  {
    id: 2,
    code: 'MOD-02',
    title: 'Basic Ship Handling & Inertia',
    subtitle: 'Master propulsion inertia, steady turning, stopping distance, and astern maneuvering.',
    environmentId: 'anchorage',
    defaultTimeOfDay: 'day',
    defaultWeather: 'clear',
    windSpeedKnots: 10,
    currentSpeedKnots: 0.5,
    waveHeightM: 1.0,
    visibilityNm: 10,
    startHeadingDeg: 0,
    startSpeedOrder: 3,
    startPosition: { x: 0, z: 0 },
    targetHeadingDeg: 45,
    targetSpeedKnots: 6.0,
    waypoints: [
      { id: 'wp1', name: 'WP1 Turn Point', x: 0, z: -1100, targetSpeedKnots: 9 },
      { id: 'wp2', name: 'WP2 Approach', x: 950, z: -2050, targetSpeedKnots: 5 },
    ],
    briefing:
      'A 35,000 DWT merchant hull carries substantial momentum. Execute a controlled starboard turn to 045°, reduce speed using Stop/Astern telegraph, and experience rudder flow response.',
    educationalDebrief:
      'Unlike road vehicles, vessels pivot forward of amidships and require water flow over the rudder blade. Stopping requires early telegraph reduction or astern thrust before reaching target berth.',
    objectivesTemplate: [
      { id: 'steady_045', description: 'Turn starboard and steady vessel on heading 045° (±5°)' },
      { id: 'use_astern', description: 'Apply Astern propulsion to arrest vessel headway below 3.0 kn' },
      { id: 'bow_thruster', description: 'Test Bow Thruster control during low-speed maneuvering' },
    ],
  },
  {
    id: 3,
    code: 'MOD-03',
    title: 'Open Sea Passage & Route Keeping',
    subtitle: 'Follow a planned ECDIS route, monitor XTE, and maintain watch over crossing traffic.',
    environmentId: 'open_sea',
    defaultTimeOfDay: 'sunset',
    defaultWeather: 'clear',
    windSpeedKnots: 14,
    currentSpeedKnots: 1.1,
    waveHeightM: 1.6,
    visibilityNm: 10,
    startHeadingDeg: 355,
    startSpeedOrder: 3,
    startPosition: { x: 0, z: 0 },
    waypoints: [
      { id: 'wp1', name: 'WP1 Ocean Gate', x: 180, z: -1400, targetSpeedKnots: 11 },
      { id: 'wp2', name: 'WP2 Lane Turn', x: 650, z: -2900, targetSpeedKnots: 11 },
      { id: 'wp3', name: 'WP3 Passage End', x: 900, z: -4300, targetSpeedKnots: 11 },
    ],
    briefing:
      'Compensate for cross-current drift and maintain Cross-Track Error (XTE) within 150 meters along the planned ECDIS track while monitoring crossing vessels on AIS/Radar.',
    educationalDebrief:
      'Notice the difference between Heading (HDG) and Course Over Ground (COG) caused by ocean current and wind leeway. Use ECDIS XTE and Autopilot course adjustments to stay on track.',
    objectivesTemplate: [
      { id: 'reach_wp1', description: 'Pass within 220m of Waypoint 1 (Ocean Gate)' },
      { id: 'reach_wp2', description: 'Alter course and pass within 220m of Waypoint 2' },
      { id: 'keep_xte', description: 'Maintain Cross-Track Error within ±180m across passage' },
    ],
  },
  {
    id: 4,
    code: 'MOD-04',
    title: 'Coastal Navigation & Seamarks',
    subtitle: 'Navigate coastal waters past Cape Meridian Lighthouse, shoal contours, and lateral buoys.',
    environmentId: 'coastal',
    defaultTimeOfDay: 'dawn',
    defaultWeather: 'clear',
    windSpeedKnots: 12,
    currentSpeedKnots: 0.9,
    waveHeightM: 1.3,
    visibilityNm: 8,
    startHeadingDeg: 0,
    startSpeedOrder: 3,
    startPosition: { x: 0, z: 0 },
    waypoints: [
      { id: 'wp1', name: 'WP1 Fairway Gate', x: 20, z: -1300, targetSpeedKnots: 10 },
      { id: 'wp2', name: 'WP2 Cape Rounding', x: 120, z: -2600, targetSpeedKnots: 9 },
      { id: 'wp3', name: 'WP3 Clear Sea', x: -180, z: -3900, targetSpeedKnots: 10 },
    ],
    briefing:
      'Keep clear of East Shoal Bank and round Cape Meridian safely between the red port and green starboard lateral buoys while monitoring Under-Keel Clearance (UKC) on the Echo Sounder.',
    educationalDebrief:
      'Shallow water induces hydrodynamic squat and sluggish steering. Cross-checking visual buoy bearings with ECDIS safety contours prevents grounding on coastal shoals.',
    objectivesTemplate: [
      { id: 'coastal_wp1', description: 'Clear Fairway Gate buoys without shoal grounding (UKC > 2m)' },
      { id: 'coastal_wp2', description: 'Round Cape Meridian Lighthouse safely via Waypoint 2' },
      { id: 'check_ais', description: 'Verify nearby coastal traffic on AIS & Radar' },
    ],
  },
  {
    id: 5,
    code: 'MOD-05',
    title: 'Harbor Approach & Port Clearance',
    subtitle: 'Coordinate with Port Control on VHF, reduce speed for pilotage, and enter the breakwater.',
    environmentId: 'harbor_approach',
    defaultTimeOfDay: 'day',
    defaultWeather: 'clear',
    windSpeedKnots: 9,
    currentSpeedKnots: 0.6,
    waveHeightM: 0.7,
    visibilityNm: 9,
    startHeadingDeg: 0,
    startSpeedOrder: 3,
    startPosition: { x: 0, z: 0 },
    targetSpeedKnots: 6.5,
    waypoints: [
      { id: 'wp1', name: 'WP1 Pilot Boarding', x: 0, z: -1150, targetSpeedKnots: 6 },
      { id: 'wp2', name: 'WP2 Breakwater Gate', x: 0, z: -2650, targetSpeedKnots: 5 },
      { id: 'wp3', name: 'WP3 Inner Basin', x: 140, z: -3650, targetSpeedKnots: 3 },
    ],
    briefing:
      'Contact Port Control via VHF Ch 16 for entry clearance, slow to Dead Slow / Slow Ahead approaching the Pilot Boarding Ground, and align between the North and South breakwaters.',
    educationalDebrief:
      'Controlled harbor approach demands progressive deceleration well ahead of the breakwater entrance and clear closed-loop VHF communication with Port Control and Pilots.',
    objectivesTemplate: [
      { id: 'vhf_port', description: 'Contact Port Control on VHF radio to request entry clearance' },
      { id: 'pilot_speed', description: 'Reduce speed below 7.0 knots before Breakwater Gate (WP2)' },
      { id: 'enter_basin', description: 'Pass cleanly between North & South Breakwaters to Inner Basin' },
    ],
  },
  {
    id: 6,
    code: 'MOD-06',
    title: 'COLREG Collision Avoidance',
    subtitle: 'Detect a crossing vessel on starboard bow, evaluate CPA/TCPA, and take early COLREG action.',
    environmentId: 'open_sea',
    defaultTimeOfDay: 'day',
    defaultWeather: 'clear',
    windSpeedKnots: 10,
    currentSpeedKnots: 0.3,
    waveHeightM: 1.0,
    visibilityNm: 10,
    startHeadingDeg: 0,
    startSpeedOrder: 4,
    startPosition: { x: 0, z: 0 },
    waypoints: [
      { id: 'wp1', name: 'WP1 Crossing Sector', x: 0, z: -2400, targetSpeedKnots: 12 },
      { id: 'wp2', name: 'WP2 Clear Passage', x: 0, z: -4200, targetSpeedKnots: 12 },
    ],
    briefing:
      'M/V Atlantic Pioneer is crossing from your starboard bow (Rule 15 crossing situation — you are the give-way vessel). Use ARPA Radar to assess CPA/TCPA and execute a bold starboard alteration.',
    educationalDebrief:
      'Under COLREG Rule 15 & Rule 8, when two power-driven vessels cross so as to involve risk of collision, the vessel with the other on her starboard side shall keep out of the way via early, substantial action.',
    objectivesTemplate: [
      { id: 'radar_cpa', description: 'Monitor crossing target CPA & TCPA on X-Band Radar' },
      { id: 'bold_starboard', description: 'Execute a substantial starboard turn (> 25°) to pass astern' },
      { id: 'safe_cpa', description: 'Maintain minimum CPA > 0.30 NM from all traffic vessels' },
    ],
  },
  {
    id: 7,
    code: 'MOD-07',
    title: 'Restricted Visibility Navigation',
    subtitle: 'Navigate in dense 0.4 NM fog using X-Band Radar, safe speed, and COLREG Rule 35 fog signals.',
    environmentId: 'restricted_visibility',
    defaultTimeOfDay: 'dawn',
    defaultWeather: 'fog',
    windSpeedKnots: 7,
    currentSpeedKnots: 0.5,
    waveHeightM: 0.6,
    visibilityNm: 0.4,
    startHeadingDeg: 0,
    startSpeedOrder: 3,
    startPosition: { x: 0, z: 0 },
    targetSpeedKnots: 7.5,
    waypoints: [
      { id: 'wp1', name: 'WP1 Racon Buoy', x: 0, z: -1400, targetSpeedKnots: 7 },
      { id: 'wp2', name: 'WP2 Fog Gate', x: 220, z: -2800, targetSpeedKnots: 7 },
    ],
    briefing:
      'Visibility has dropped below 0.5 NM. Reduce to Safe Speed (Rule 19), switch on Navigation Lights, sound the prolonged foghorn signal (Rule 35), and navigate purely by Radar & ECDIS.',
    educationalDebrief:
      'Rule 19 requires every vessel in restricted visibility to proceed at a safe speed adapted to prevailing conditions, with engines ready for immediate maneuver and continuous systematic radar plotting.',
    objectivesTemplate: [
      { id: 'nav_lights', description: 'Verify Navigation Lights are switched ON' },
      { id: 'sound_foghorn', description: 'Sound Prolonged Fog Signal via Bridge Whistle (Rule 35)' },
      { id: 'safe_speed', description: 'Reduce speed to Safe Speed (≤ 8.0 kn) while passing WP1' },
    ],
  },
  {
    id: 8,
    code: 'MOD-08',
    title: 'Emergency Response & Failures',
    subtitle: 'Manage a simulated propulsion or steering gear failure, broadcast distress/urgency, and recover control.',
    environmentId: 'narrow_channel',
    defaultTimeOfDay: 'night',
    defaultWeather: 'rain',
    windSpeedKnots: 18,
    currentSpeedKnots: 1.0,
    waveHeightM: 2.1,
    visibilityNm: 3.5,
    startHeadingDeg: 0,
    startSpeedOrder: 3,
    startPosition: { x: 0, z: 0 },
    initialFailure: { steeringFailure: true, jammedRudderDeg: 14 },
    waypoints: [
      { id: 'wp1', name: 'WP1 Channel Center', x: 0, z: -1300, targetSpeedKnots: 6 },
      { id: 'wp2', name: 'WP2 Emergency Anchorage', x: 180, z: -2600, targetSpeedKnots: 4 },
    ],
    briefing:
      'ALERT: Hydraulic Steering Gear #1 has jammed at 14° Starboard in a narrow channel at night! Counteract yaw using Bow Thruster and Engine Telegraph, alert Chief Engineer & VHF, then restore Steering Gear.',
    educationalDebrief:
      'During steering failure, prompt reduction of speed limits yaw rate while asymmetric propulsion/bow thruster arrests swing. Emergency communication alerts nearby vessels and Engine Room for changeover.',
    objectivesTemplate: [
      { id: 'slow_emergency', description: 'Reduce Engine Telegraph to Dead Slow / Stop to arrest yaw' },
      { id: 'vhf_urgency', description: 'Broadcast Urgency / Alert Engine Room via Bridge Comms' },
      { id: 'restore_steering', description: 'Engage Emergency Steering Recovery and steady in channel' },
    ],
  },
];
