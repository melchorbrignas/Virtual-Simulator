import { useState } from 'react';
import {
  Anchor,
  Compass,
  Cpu,
  FileText,
  Play,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TrainingModule, VesselProfile } from '../types/maritime';
import { TRAINING_MODULES } from '../sim/scenarios';
import { VESSEL_PROFILES } from '../sim/vessels';

interface MainMenuProps {
  studentName: string;
  studentId: string;
  onChangeStudent: (name: string, id: string) => void;
  selectedVessel: VesselProfile;
  onSelectVessel: (v: VesselProfile) => void;
  vrComfortVignette: boolean;
  onToggleVrComfort: () => void;
  audioMuted: boolean;
  onToggleAudio: () => void;
  onStartModule: (module: TrainingModule) => void;
  onStartFreeNav: () => void;
  onOpenInstructor: () => void;
  onOpenRecords: () => void;
  onOpenUnityBlueprint: () => void;
}

export function MainMenu({
  studentName,
  studentId,
  onChangeStudent,
  selectedVessel,
  onSelectVessel,
  vrComfortVignette,
  onToggleVrComfort,
  audioMuted,
  onToggleAudio,
  onStartModule,
  onStartFreeNav,
  onOpenInstructor,
  onOpenRecords,
  onOpenUnityBlueprint,
}: MainMenuProps) {
  const [showSettings, setShowSettings] = useState(false);

  return (
    <div className="h-full overflow-y-auto bg-[#070d16] px-6 py-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Hero / Quick Launch Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0b1320] p-7 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/aistudio/UC_LOGO__1__c23bcfcc.png"
                  alt="University of Cebu"
                  className="h-9 w-auto rounded bg-white px-1.5 py-0.5 object-contain"
                />
                <div className="text-xs font-medium text-sky-400">
                  Meta Quest 3 WebXR &amp; Unity 6 Maritime Training Platform
                </div>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight text-balance">
                UCMETC FULL SIMULATOR
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                Full Mission Ship Bridge Simulator — operate a merchant vessel from an interactive 3D bridge with realistic hydrodynamic inertia, steering wheel &amp; engine telegraph physics, X-Band ARPA Radar, ECDIS electronic charts, AIS, and crew communications.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={() => onStartModule(TRAINING_MODULES[0])}
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-sm font-semibold text-white transition-colors"
              >
                <Play className="w-4 h-4" />
                Start Module 1
              </button>
              <button
                onClick={onStartFreeNav}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 bg-[#080f1a] hover:bg-slate-800 text-sm font-medium text-slate-200 transition-colors"
              >
                <Compass className="w-4 h-4 text-sky-400" />
                Free Navigation
              </button>
              <button
                onClick={onOpenInstructor}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 bg-[#080f1a] hover:bg-slate-800 text-sm font-medium text-slate-200 transition-colors"
              >
                <Sliders className="w-4 h-4 text-amber-400" />
                Instructor Mode
              </button>
              <button
                onClick={onOpenRecords}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 bg-[#080f1a] hover:bg-slate-800 text-sm font-medium text-slate-200 transition-colors"
              >
                <FileText className="w-4 h-4 text-emerald-400" />
                Student Records
              </button>
            </div>
          </div>

          {/* Right: Cadet Identity, Vessel & VR Comfort Settings */}
          <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0b1320] p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Watchkeeper &amp; Vessel Setup</h2>
                <button
                  onClick={() => setShowSettings((s) => !s)}
                  className="text-xs font-medium text-sky-400 hover:text-sky-300"
                >
                  {showSettings ? 'Hide VR Settings' : 'VR & Audio Settings'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Cadet / Officer Name</label>
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => onChangeStudent(e.target.value, studentId)}
                    className="w-full px-3 py-2 rounded-lg bg-[#080f1a] border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Cadet ID</label>
                  <input
                    type="text"
                    value={studentId}
                    onChange={(e) => onChangeStudent(studentName, e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#080f1a] border border-slate-700 text-xs font-mono-tabular text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Active Training Vessel</label>
                <div className="grid grid-cols-1 gap-2">
                  {VESSEL_PROFILES.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => onSelectVessel(v)}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs text-left transition-colors ${
                        selectedVessel.id === v.id
                          ? 'border-sky-500 bg-sky-950/35 text-white'
                          : 'border-slate-800 bg-[#080f1a] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <span className="font-semibold">{v.name}</span>
                        <span className="text-slate-400"> · {v.type}</span>
                      </div>
                      <span className="font-mono-tabular text-slate-400">{v.lengthMeters}m</span>
                    </button>
                  ))}
                </div>
              </div>

              {showSettings && (
                <div className="pt-3 border-t border-slate-800 grid grid-cols-2 gap-2.5">
                  <button
                    onClick={onToggleVrComfort}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium text-left ${
                      vrComfortVignette
                        ? 'border-sky-500 bg-sky-950/30 text-sky-200'
                        : 'border-slate-800 bg-[#080f1a] text-slate-300'
                    }`}
                  >
                    VR Comfort Vignette: {vrComfortVignette ? 'ON' : 'OFF'}
                  </button>
                  <button
                    onClick={onToggleAudio}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-800 bg-[#080f1a] text-xs font-medium text-slate-300 hover:border-slate-700"
                  >
                    {audioMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                    Audio: {audioMuted ? 'Muted' : 'Active'}
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={onOpenUnityBlueprint}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 bg-[#080f1a] hover:bg-slate-800 text-xs font-semibold text-sky-300 transition-colors"
            >
              <Cpu className="w-4 h-4" />
              Inspect Unity 6 LTS &amp; Meta Quest 3 C# Scripts / APK Guide
            </button>
          </div>
        </section>

        {/* 8 Progressive Training Modules */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-white">Maritime Training Curriculum (Modules 1–8)</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Select any module to launch directly onto the virtual ship bridge with automated objective evaluation.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {TRAINING_MODULES.map((mod) => (
              <div
                key={mod.id}
                className="rounded-xl border border-slate-800 bg-[#0b1320] p-4 flex flex-col justify-between space-y-4 hover:border-slate-700 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-mono-tabular font-semibold text-sky-400">{mod.code}</span>
                    <span className="capitalize">
                      {mod.defaultTimeOfDay} · {mod.defaultWeather}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-white leading-snug">{mod.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{mod.subtitle}</p>
                </div>

                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                  <span className="text-[11px] font-mono-tabular text-slate-400">
                    {mod.objectivesTemplate.length} objectives
                  </span>
                  <button
                    onClick={() => onStartModule(mod)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition-colors"
                  >
                    <Anchor className="w-3 h-3" />
                    Launch
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
