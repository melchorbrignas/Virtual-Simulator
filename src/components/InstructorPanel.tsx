import {
  AlertTriangle,
  CloudRain,
  Compass,
  Pause,
  Play,
  RotateCcw,
  Ship,
  Sliders,
} from 'lucide-react';
import {
  EnvironmentConfig,
  FailureState,
  NavigationEnvironmentId,
  TimeOfDay,
  TrainingModule,
  VesselProfile,
  WeatherCondition,
} from '../types/maritime';
import { TRAINING_MODULES } from '../sim/scenarios';
import { VESSEL_PROFILES } from '../sim/vessels';

interface InstructorPanelProps {
  envConfig: EnvironmentConfig;
  onUpdateEnv: (patch: Partial<EnvironmentConfig>) => void;
  selectedVessel: VesselProfile;
  onSelectVessel: (v: VesselProfile) => void;
  failures: FailureState;
  onUpdateFailures: (patch: Partial<FailureState>) => void;
  activeModule: TrainingModule;
  onLoadModule: (m: TrainingModule) => void;
  paused: boolean;
  onTogglePause: () => void;
  onResetScenario: () => void;
  onEnterSimulator: () => void;
  onSetStartPose: (headingDeg: number, speedOrder: number) => void;
}

const ENVIRONMENTS: { id: NavigationEnvironmentId; label: string }[] = [
  { id: 'open_sea', label: 'Open Sea' },
  { id: 'coastal', label: 'Coastal Navigation' },
  { id: 'harbor_approach', label: 'Harbor Approach' },
  { id: 'port_entrance', label: 'Port Entrance' },
  { id: 'narrow_channel', label: 'Narrow Channel' },
  { id: 'anchorage', label: 'Anchorage Area' },
  { id: 'restricted_visibility', label: 'Restricted Visibility' },
];

export function InstructorPanel({
  envConfig,
  onUpdateEnv,
  selectedVessel,
  onSelectVessel,
  failures,
  onUpdateFailures,
  activeModule,
  onLoadModule,
  paused,
  onTogglePause,
  onResetScenario,
  onEnterSimulator,
  onSetStartPose,
}: InstructorPanelProps) {
  return (
    <div className="h-full overflow-y-auto bg-[#070d16] px-6 py-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-2xl font-bold text-white">Instructor Control Station</h1>
            <p className="text-sm text-slate-400 mt-1">
              Configure sea state, visibility, vessel dynamics, training scenario, and live fault injection.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={onTogglePause}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 bg-[#0d1624] text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {paused ? 'Resume Sim' : 'Pause Sim'}
            </button>
            <button
              onClick={onResetScenario}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 bg-[#0d1624] text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Position
            </button>
            <button
              onClick={onEnterSimulator}
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white"
            >
              Return to Bridge
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Column 1: Vessel & Environment Sector */}
          <div className="rounded-xl border border-slate-800 bg-[#0b1320] p-5 space-y-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Ship className="w-4 h-4 text-sky-400" />
              Vessel &amp; Maritime Sector
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-2">Own Ship Model</label>
              <div className="space-y-2">
                {VESSEL_PROFILES.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => onSelectVessel(v)}
                    className={`w-full text-left p-3 rounded-lg border text-xs transition-colors ${
                      selectedVessel.id === v.id
                        ? 'border-sky-500 bg-sky-950/30 text-white'
                        : 'border-slate-800 bg-[#080f1a] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="font-semibold">{v.name}</div>
                    <div className="text-slate-400 mt-0.5">
                      {v.type} · {v.lengthMeters}m · Max {v.maxSpeedKnots} kn
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-2">Navigation Environment</label>
              <select
                value={envConfig.environmentId}
                onChange={(e) =>
                  onUpdateEnv({ environmentId: e.target.value as NavigationEnvironmentId })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#080f1a] border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500"
              >
                {ENVIRONMENTS.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="text-xs text-slate-400">Quick Initial Condition Presets</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => onSetStartPose(0, 0)}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                >
                  All Stop (000°)
                </button>
                <button
                  onClick={() => onSetStartPose(45, 3)}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                >
                  Half Ahead (045°)
                </button>
              </div>
            </div>
          </div>

          {/* Column 2: Weather, Time & Sea State */}
          <div className="rounded-xl border border-slate-800 bg-[#0b1320] p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <CloudRain className="w-4 h-4 text-sky-400" />
              Atmosphere, Wind &amp; Ocean State
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Time of Day</label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['day', 'sunset', 'night', 'dawn'] as TimeOfDay[]).map((tod) => (
                  <button
                    key={tod}
                    onClick={() => onUpdateEnv({ timeOfDay: tod })}
                    className={`py-2 rounded-lg text-xs font-medium capitalize ${
                      envConfig.timeOfDay === tod
                        ? 'bg-sky-600 text-white'
                        : 'bg-[#080f1a] border border-slate-800 text-slate-300'
                    }`}
                  >
                    {tod}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Weather Condition</label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['clear', 'fog', 'rain', 'storm'] as WeatherCondition[]).map((w) => (
                  <button
                    key={w}
                    onClick={() =>
                      onUpdateEnv({
                        weather: w,
                        visibilityNm: w === 'fog' ? 0.4 : w === 'storm' ? 1.8 : 10,
                        waveHeightM: w === 'storm' ? 3.4 : w === 'rain' ? 1.8 : 0.9,
                      })
                    }
                    className={`py-2 rounded-lg text-xs font-medium capitalize ${
                      envConfig.weather === w
                        ? 'bg-sky-600 text-white'
                        : 'bg-[#080f1a] border border-slate-800 text-slate-300'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Visibility</span>
                <span className="font-mono-tabular text-slate-200">{envConfig.visibilityNm.toFixed(1)} NM</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={12}
                step={0.2}
                value={envConfig.visibilityNm}
                onChange={(e) => onUpdateEnv({ visibilityNm: Number(e.target.value) })}
                className="w-full accent-sky-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Wave Height</span>
                <span className="font-mono-tabular text-slate-200">{envConfig.waveHeightM.toFixed(1)} m</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={4.5}
                step={0.1}
                value={envConfig.waveHeightM}
                onChange={(e) => onUpdateEnv({ waveHeightM: Number(e.target.value) })}
                className="w-full accent-sky-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Wind Speed / Direction</span>
                <span className="font-mono-tabular text-slate-200">
                  {envConfig.windSpeedKnots} kn @ {envConfig.windDirectionDeg}°
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="range"
                  min={0}
                  max={45}
                  value={envConfig.windSpeedKnots}
                  onChange={(e) => onUpdateEnv({ windSpeedKnots: Number(e.target.value) })}
                  className="w-full accent-sky-500"
                />
                <input
                  type="range"
                  min={0}
                  max={355}
                  step={5}
                  value={envConfig.windDirectionDeg}
                  onChange={(e) => onUpdateEnv({ windDirectionDeg: Number(e.target.value) })}
                  className="w-full accent-sky-500"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Ocean Current Speed / Set</span>
                <span className="font-mono-tabular text-slate-200">
                  {envConfig.currentSpeedKnots.toFixed(1)} kn @ {envConfig.currentDirectionDeg}°
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="range"
                  min={0}
                  max={3.5}
                  step={0.1}
                  value={envConfig.currentSpeedKnots}
                  onChange={(e) => onUpdateEnv({ currentSpeedKnots: Number(e.target.value) })}
                  className="w-full accent-sky-500"
                />
                <input
                  type="range"
                  min={0}
                  max={355}
                  step={5}
                  value={envConfig.currentDirectionDeg}
                  onChange={(e) => onUpdateEnv({ currentDirectionDeg: Number(e.target.value) })}
                  className="w-full accent-sky-500"
                />
              </div>
            </div>
          </div>

          {/* Column 3: Fault Injection & Scenarios */}
          <div className="rounded-xl border border-slate-800 bg-[#0b1320] p-5 space-y-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              Emergency Fault Injection
            </div>

            <div className="space-y-2.5">
              <button
                onClick={() => onUpdateFailures({ engineFailure: !failures.engineFailure })}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                  failures.engineFailure
                    ? 'border-red-500 bg-red-950/40 text-red-200'
                    : 'border-slate-800 bg-[#080f1a] text-slate-300 hover:border-slate-700'
                }`}
              >
                <span>Main Engine Blackout</span>
                <span className="font-mono-tabular">
                  {failures.engineFailure ? 'ACTIVE' : 'NORMAL'}
                </span>
              </button>

              <button
                onClick={() =>
                  onUpdateFailures({
                    steeringFailure: !failures.steeringFailure,
                    jammedRudderDeg: failures.steeringFailure ? 0 : 15,
                  })
                }
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                  failures.steeringFailure
                    ? 'border-red-500 bg-red-950/40 text-red-200'
                    : 'border-slate-800 bg-[#080f1a] text-slate-300 hover:border-slate-700'
                }`}
              >
                <span>Steering Gear Jam (15° Stbd)</span>
                <span className="font-mono-tabular">
                  {failures.steeringFailure ? 'ACTIVE' : 'NORMAL'}
                </span>
              </button>

              <button
                onClick={() => onUpdateFailures({ gpsLoss: !failures.gpsLoss })}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                  failures.gpsLoss
                    ? 'border-amber-500 bg-amber-950/40 text-amber-200'
                    : 'border-slate-800 bg-[#080f1a] text-slate-300 hover:border-slate-700'
                }`}
              >
                <span>GPS Receiver Loss</span>
                <span className="font-mono-tabular">{failures.gpsLoss ? 'LOST' : 'LOCKED'}</span>
              </button>
            </div>

            <div className="pt-3 border-t border-slate-800">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 mb-2.5">
                <Sliders className="w-3.5 h-3.5 text-sky-400" />
                Load Training Scenario ({activeModule.code})
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {TRAINING_MODULES.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => onLoadModule(m)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-left transition-colors ${
                      activeModule.id === m.id
                        ? 'bg-sky-600/25 border border-sky-500/60 text-white'
                        : 'bg-[#080f1a] border border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="truncate pr-2">
                      {m.code}: {m.title}
                    </span>
                    <Compass className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
