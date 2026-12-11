import { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Navigation,
  Radio,
  Radar as RadarIcon,
  Volume2,
  X,
  Mic,
  MicOff,
} from 'lucide-react';
import {
  BuoyMark,
  CoastalLandmark,
  CrewMessage,
  EnvironmentConfig,
  TrafficVessel,
  VesselProfile,
  VesselState,
  Waypoint,
} from '../types/maritime';
import { drawEcdisCanvas, drawRadarCanvas } from '../three/canvasInstruments';
import { formatLatLon, normalizeDeg } from '../sim/shipPhysics';

export type InstrumentTab = 'radar' | 'ecdis' | 'ais_gps' | 'comms';

interface NavigationInstrumentsModalProps {
  activeTab: InstrumentTab;
  onSelectTab: (tab: InstrumentTab) => void;
  onClose: () => void;
  vesselState: VesselState;
  profile: VesselProfile;
  envConfig: EnvironmentConfig;
  traffic: TrafficVessel[];
  landmarks: CoastalLandmark[];
  buoys: BuoyMark[];
  waypoints: Waypoint[];
  activeWpIdx: number;
  radarRangeNm: number;
  setRadarRangeNm: (v: number) => void;
  radarGain: number;
  setRadarGain: (v: number) => void;
  radarSeaClutter: number;
  setRadarSeaClutter: (v: number) => void;
  radarHeadUp: boolean;
  setRadarHeadUp: (v: boolean) => void;
  gpsLoss: boolean;
  crewMessages: CrewMessage[];
  onSendCrewOrder: (orderText: string, channel: 'helm' | 'engine' | 'port_control' | 'all_ships') => void;
  onSoundWhistle: (pattern: 'prolonged' | 'one_short' | 'five_short') => void;
  onSelectWaypoint: (idx: number) => void;
}

export function NavigationInstrumentsModal({
  activeTab,
  onSelectTab,
  onClose,
  vesselState,
  profile,
  envConfig,
  traffic,
  landmarks,
  buoys,
  waypoints,
  activeWpIdx,
  radarRangeNm,
  setRadarRangeNm,
  radarGain,
  setRadarGain,
  radarSeaClutter,
  setRadarSeaClutter,
  radarHeadUp,
  setRadarHeadUp,
  gpsLoss,
  crewMessages,
  onSendCrewOrder,
  onSoundWhistle,
  onSelectWaypoint,
}: NavigationInstrumentsModalProps) {
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ecdisCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [eblDeg, setEblDeg] = useState(0);
  const [vrmNm, setVrmNm] = useState(1.2);
  const [ecdisScaleNm, setEcdisScaleNm] = useState(2.5);
  const [customVhfText, setCustomVhfText] = useState('');
  const [listeningVoice, setListeningVoice] = useState(false);

  // Live Radar PPI rendering at 20Hz while tab open
  useEffect(() => {
    if (activeTab !== 'radar') return;
    let raf = 0;
    let sweep = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      sweep = (sweep + dt * 2.1) % (Math.PI * 2);
      const canvas = radarCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          drawRadarCanvas(
            ctx,
            canvas.width,
            canvas.height,
            vesselState,
            traffic,
            landmarks,
            buoys,
            radarRangeNm,
            radarGain,
            radarSeaClutter,
            radarHeadUp,
            sweep,
            eblDeg,
            vrmNm
          );
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [
    activeTab,
    vesselState,
    traffic,
    landmarks,
    buoys,
    radarRangeNm,
    radarGain,
    radarSeaClutter,
    radarHeadUp,
    eblDeg,
    vrmNm,
  ]);

  // Live ECDIS rendering
  useEffect(() => {
    if (activeTab !== 'ecdis') return;
    const canvas = ecdisCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawEcdisCanvas(
      ctx,
      canvas.width,
      canvas.height,
      vesselState,
      traffic,
      landmarks,
      buoys,
      waypoints,
      activeWpIdx,
      ecdisScaleNm
    );
  }, [activeTab, vesselState, traffic, landmarks, buoys, waypoints, activeWpIdx, ecdisScaleNm]);

  const { latStr, lonStr } = formatLatLon(vesselState.latitude, vesselState.longitude);

  const handleVoiceCommand = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      onSendCrewOrder('Voice recognition unavailable in this browser; use quick bridge orders.', 'helm');
      return;
    }
    try {
      const rec = new SpeechRec() as {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
      };
      rec.lang = 'en-US';
      rec.interimResults = false;
      setListeningVoice(true);
      rec.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        onSendCrewOrder(transcript, 'helm');
      };
      rec.onend = () => setListeningVoice(false);
      rec.onerror = () => setListeningVoice(false);
      rec.start();
    } catch {
      setListeningVoice(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#04080f]/85 p-4">
      <div className="w-full max-w-5xl rounded-xl border border-slate-700/80 bg-[#0b1320] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#080f1a]">
          <div className="flex items-center gap-2 overflow-x-auto">
            <button
              onClick={() => onSelectTab('radar')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'radar'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <RadarIcon className="w-4 h-4" />
              X-Band ARPA Radar
            </button>
            <button
              onClick={() => onSelectTab('ecdis')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'ecdis'
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Navigation className="w-4 h-4" />
              ECDIS Chart
            </button>
            <button
              onClick={() => onSelectTab('ais_gps')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'ais_gps'
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Compass className="w-4 h-4" />
              AIS / GPS / Echo Sounder
            </button>
            <button
              onClick={() => onSelectTab('comms')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'comms'
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Radio className="w-4 h-4" />
              VHF & Crew Comms
            </button>
          </div>

          <button
            onClick={onClose}
            aria-label="Close Instrument Console"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {activeTab === 'radar' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 flex flex-col items-center bg-[#040b08] rounded-lg border border-emerald-900/50 p-3">
                <canvas
                  ref={radarCanvasRef}
                  width={500}
                  height={460}
                  className="w-full max-w-[500px] h-auto rounded"
                />
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-lg border border-slate-800 bg-[#080f1a] p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-white">Radar Tuning & Orientation</h3>

                  <div>
                    <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                      <span>Range Scale (NM)</span>
                      <span className="font-mono-tabular text-emerald-400">{radarRangeNm} NM</span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[0.75, 1.5, 3, 6, 12].map((rng) => (
                        <button
                          key={rng}
                          onClick={() => setRadarRangeNm(rng)}
                          className={`py-1.5 rounded text-xs font-mono-tabular font-medium transition-colors ${
                            radarRangeNm === rng
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {rng}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-slate-400">Presentation Mode</span>
                    <div className="flex gap-1 bg-slate-900 p-1 rounded-md border border-slate-800">
                      <button
                        onClick={() => setRadarHeadUp(true)}
                        className={`px-3 py-1 rounded text-xs font-medium ${
                          radarHeadUp ? 'bg-emerald-600 text-white' : 'text-slate-400'
                        }`}
                      >
                        Head-Up
                      </button>
                      <button
                        onClick={() => setRadarHeadUp(false)}
                        className={`px-3 py-1 rounded text-xs font-medium ${
                          !radarHeadUp ? 'bg-emerald-600 text-white' : 'text-slate-400'
                        }`}
                      >
                        North-Up
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-400 mb-1">
                      <span>Receiver Gain</span>
                      <span className="font-mono-tabular text-slate-200">{Math.round(radarGain * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={radarGain}
                      onChange={(e) => setRadarGain(Number(e.target.value))}
                      className="w-full accent-emerald-500"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-400 mb-1">
                      <span>Sea Clutter (STC)</span>
                      <span className="font-mono-tabular text-slate-200">{Math.round(radarSeaClutter * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={radarSeaClutter}
                      onChange={(e) => setRadarSeaClutter(Number(e.target.value))}
                      className="w-full accent-emerald-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <div className="flex justify-between text-xs text-slate-400 mb-1">
                        <span>EBL</span>
                        <span className="font-mono-tabular text-amber-300">{eblDeg}°</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={359}
                        value={eblDeg}
                        onChange={(e) => setEblDeg(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs text-slate-400 mb-1">
                        <span>VRM</span>
                        <span className="font-mono-tabular text-amber-300">{vrmNm.toFixed(2)} NM</span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={radarRangeNm}
                        step={0.1}
                        value={Math.min(vrmNm, radarRangeNm)}
                        onChange={(e) => setVrmNm(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>
                  </div>
                </div>

                {/* ARPA Targets List */}
                <div className="rounded-lg border border-slate-800 bg-[#080f1a] p-4">
                  <h3 className="text-sm font-semibold text-white mb-2.5">ARPA Tracked Targets</h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {traffic.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between text-xs border-b border-slate-800/80 pb-2 last:border-0 last:pb-0"
                      >
                        <div>
                          <div className="font-medium text-slate-200">{t.name}</div>
                          <div className="font-mono-tabular text-slate-400">
                            BRG {Math.round(t.bearingDeg).toString().padStart(3, '0')}° · RNG {t.rangeNm.toFixed(2)} NM
                          </div>
                        </div>
                        <div className="text-right font-mono-tabular">
                          <div
                            className={
                              t.collisionRisk === 'danger'
                                ? 'text-red-400 font-semibold'
                                : t.collisionRisk === 'caution'
                                  ? 'text-amber-400 font-semibold'
                                  : 'text-emerald-400'
                            }
                          >
                            CPA {t.cpaNm.toFixed(2)} NM
                          </div>
                          <div className="text-slate-400">TCPA {t.tcpaMin.toFixed(1)} min</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'ecdis' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8 bg-[#071525] rounded-lg border border-sky-900/50 p-3">
                <canvas
                  ref={ecdisCanvasRef}
                  width={640}
                  height={460}
                  className="w-full h-auto rounded"
                />
              </div>

              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-lg border border-slate-800 bg-[#080f1a] p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-white">Chart Scale & Position</h3>
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Chart Range</span>
                    <span className="font-mono-tabular text-sky-400">{ecdisScaleNm.toFixed(1)} NM</span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={6.0}
                    step={0.2}
                    value={ecdisScaleNm}
                    onChange={(e) => setEcdisScaleNm(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />

                  <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-800">
                    <div>
                      <div className="text-slate-400">Latitude</div>
                      <div className="font-mono-tabular text-slate-100 mt-0.5">
                        {gpsLoss ? 'GPS SIGNAL LOST' : latStr}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Longitude</div>
                      <div className="font-mono-tabular text-slate-100 mt-0.5">
                        {gpsLoss ? 'GPS SIGNAL LOST' : lonStr}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Cross-Track Error</div>
                      <div className="font-mono-tabular text-amber-300 mt-0.5">
                        {Math.round(vesselState.crossTrackErrorM)} m
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Dist to Final WP</div>
                      <div className="font-mono-tabular text-sky-300 mt-0.5">
                        {vesselState.distanceToDestNm.toFixed(2)} NM
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#080f1a] p-4">
                  <h3 className="text-sm font-semibold text-white mb-2.5">Planned Route Waypoints</h3>
                  <div className="space-y-2">
                    {waypoints.map((wp, idx) => (
                      <button
                        key={wp.id}
                        onClick={() => onSelectWaypoint(idx)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-left transition-colors ${
                          idx === activeWpIdx
                            ? 'bg-sky-600/25 border border-sky-500/60 text-white'
                            : 'bg-slate-900/70 border border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <span className="font-medium">{wp.name}</span>
                        <span className="font-mono-tabular text-slate-400">
                          {wp.targetSpeedKnots} kn
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'ais_gps' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-lg border border-slate-800 bg-[#080f1a] p-3.5">
                  <div className="text-xs text-slate-400">GPS Position (WGS-84)</div>
                  <div className="font-mono-tabular text-sm font-semibold text-white mt-1">
                    {gpsLoss ? 'NO FIX' : latStr}
                  </div>
                  <div className="font-mono-tabular text-sm font-semibold text-sky-400">
                    {gpsLoss ? 'CHECK ANTENNA' : lonStr}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080f1a] p-3.5">
                  <div className="text-xs text-slate-400">Gyro / Magnetic Compass</div>
                  <div className="font-mono-tabular text-xl font-semibold text-white mt-1">
                    {Math.round(normalizeDeg(vesselState.headingDeg)).toString().padStart(3, '0')}° T
                  </div>
                  <div className="font-mono-tabular text-xs text-slate-400">
                    COG {Math.round(vesselState.cogDeg).toString().padStart(3, '0')}° · ROT{' '}
                    {vesselState.rotDegPerMin.toFixed(1)}°/m
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080f1a] p-3.5">
                  <div className="text-xs text-slate-400">Echo Sounder (UKC)</div>
                  <div
                    className={`font-mono-tabular text-xl font-semibold mt-1 ${
                      vesselState.depthUnderKeelM < 3.5 ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  >
                    {vesselState.depthUnderKeelM.toFixed(1)} m
                  </div>
                  <div className="font-mono-tabular text-xs text-slate-400">
                    Depth {vesselState.waterDepthM.toFixed(1)} m · Draft {profile.draftMeters} m
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080f1a] p-3.5">
                  <div className="text-xs text-slate-400">Anemometer & Current</div>
                  <div className="font-mono-tabular text-xl font-semibold text-white mt-1">
                    {envConfig.windSpeedKnots} kn
                  </div>
                  <div className="font-mono-tabular text-xs text-slate-400">
                    Wind {envConfig.windDirectionDeg}° · Cur {envConfig.currentSpeedKnots} kn
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#080f1a] overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">AIS Class A Receiver</h3>
                  <span className="text-xs font-mono-tabular text-slate-400">
                    Own MMSI {profile.mmsi} · Call Sign {profile.callSign}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900/70 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2.5 px-4 font-medium">Vessel Name</th>
                        <th className="py-2.5 px-3 font-medium">MMSI</th>
                        <th className="py-2.5 px-3 font-medium">HDG / SPD</th>
                        <th className="py-2.5 px-3 font-medium">Range / Bearing</th>
                        <th className="py-2.5 px-3 font-medium">CPA</th>
                        <th className="py-2.5 px-3 font-medium">TCPA</th>
                        <th className="py-2.5 px-4 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 font-mono-tabular">
                      {traffic.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-800/30">
                          <td className="py-2.5 px-4 font-sans font-medium text-slate-200">{t.name}</td>
                          <td className="py-2.5 px-3 text-slate-400">{t.mmsi}</td>
                          <td className="py-2.5 px-3 text-slate-200">
                            {Math.round(t.headingDeg).toString().padStart(3, '0')}° / {t.speedKnots.toFixed(1)} kn
                          </td>
                          <td className="py-2.5 px-3 text-slate-200">
                            {t.rangeNm.toFixed(2)} NM / {Math.round(t.bearingDeg).toString().padStart(3, '0')}°
                          </td>
                          <td className="py-2.5 px-3 text-slate-200">{t.cpaNm.toFixed(2)} NM</td>
                          <td className="py-2.5 px-3 text-slate-200">{t.tcpaMin.toFixed(1)} min</td>
                          <td className="py-2.5 px-4 font-sans">
                            <span
                              className={
                                t.collisionRisk === 'danger'
                                  ? 'text-red-400 font-semibold'
                                  : t.collisionRisk === 'caution'
                                    ? 'text-amber-400 font-semibold'
                                    : 'text-emerald-400'
                              }
                            >
                              {t.collisionRisk === 'danger'
                                ? 'RISK OF COLLISION'
                                : t.collisionRisk === 'caution'
                                  ? 'CLOSE QUARTERS'
                                  : 'CLEAR'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'comms' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Radio & Crew Orders */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-lg border border-slate-800 bg-[#080f1a] p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-white">Bridge & VHF Quick Orders</h3>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      onClick={() => onSendCrewOrder('Helm, steady as she goes. Report heading.', 'helm')}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-left text-slate-200 transition-colors"
                    >
                      Helm: &ldquo;Steady as she goes — report heading&rdquo;
                    </button>
                    <button
                      onClick={() => onSendCrewOrder('Chief Engineer, report main engine and steering gear status.', 'engine')}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-left text-slate-200 transition-colors"
                    >
                      Engine Room: &ldquo;Report propulsion &amp; steering status&rdquo;
                    </button>
                    <button
                      onClick={() => onSendCrewOrder('Port Control on VHF Ch 16, requesting harbor entry clearance.', 'port_control')}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-left text-slate-200 transition-colors"
                    >
                      Port Control (VHF Ch 16): &ldquo;Request harbor clearance&rdquo;
                    </button>
                    <button
                      onClick={() => onSendCrewOrder('All ships on Ch 16, passing intentions confirmed starboard alteration.', 'all_ships')}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-left text-slate-200 transition-colors"
                    >
                      VHF Ch 16: &ldquo;Broadcast crossing / urgency message&rdquo;
                    </button>
                  </div>

                  <div className="pt-2 border-t border-slate-800 space-y-2">
                    <div className="text-xs text-slate-400">Sound Signals (Ship Whistle / Foghorn)</div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => onSoundWhistle('prolonged')}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-600/20 border border-amber-500/40 text-amber-200 text-xs font-medium hover:bg-amber-600/30"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        1 Prolonged (Fog)
                      </button>
                      <button
                        onClick={() => onSoundWhistle('one_short')}
                        className="px-3 py-1.5 rounded bg-slate-800 text-slate-200 text-xs font-medium hover:bg-slate-700"
                      >
                        1 Short (Stbd Turn)
                      </button>
                      <button
                        onClick={() => onSoundWhistle('five_short')}
                        className="px-3 py-1.5 rounded bg-red-600/20 border border-red-500/40 text-red-200 text-xs font-medium hover:bg-red-600/30"
                      >
                        5 Short (Danger)
                      </button>
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!customVhfText.trim()) return;
                      onSendCrewOrder(customVhfText.trim(), 'all_ships');
                      setCustomVhfText('');
                    }}
                    className="pt-2 border-t border-slate-800 flex gap-2"
                  >
                    <input
                      type="text"
                      value={customVhfText}
                      onChange={(e) => setCustomVhfText(e.target.value)}
                      placeholder="Transmit custom VHF / Helm order..."
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={handleVoiceCommand}
                      title="Voice Command"
                      className={`px-3 py-2 rounded-lg border text-xs transition-colors ${
                        listeningVoice
                          ? 'bg-red-600 border-red-500 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      {listeningVoice ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>
                    <button
                      type="submit"
                      className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white"
                    >
                      Send
                    </button>
                  </form>
                </div>
              </div>

              {/* Right: Bridge Communication Log */}
              <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#080f1a] p-4 flex flex-col h-[380px]">
                <h3 className="text-sm font-semibold text-white mb-3">Bridge Audio & VHF Log</h3>
                <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                  {crewMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-lg border text-xs ${
                        msg.priority === 'alert'
                          ? 'bg-red-950/35 border-red-700/50 text-red-100'
                          : msg.priority === 'advisory'
                            ? 'bg-amber-950/25 border-amber-700/40 text-amber-100'
                            : 'bg-slate-900/70 border-slate-800 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                        <span className="font-semibold text-sky-300">{msg.sender}</span>
                        <span className="font-mono-tabular">{msg.timestamp}</span>
                      </div>
                      <p className="leading-relaxed">{msg.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
