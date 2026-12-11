import { useState } from 'react';
import { Download, FileText, Trash2 } from 'lucide-react';
import { StudentRecord } from '../types/maritime';
import { exportTrainingReportPdf } from '../sim/evaluation';

interface RecordsModalProps {
  records: StudentRecord[];
  onUpdateRemark: (id: string, remark: string) => void;
  onDeleteRecord: (id: string) => void;
  onBackToBridge: () => void;
}

export function RecordsModal({
  records,
  onUpdateRemark,
  onDeleteRecord,
  onBackToBridge,
}: RecordsModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(records[0]?.id ?? null);
  const selected = records.find((r) => r.id === selectedId) ?? records[0] ?? null;

  return (
    <div className="h-full overflow-y-auto bg-[#070d16] px-6 py-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-2xl font-bold text-white">Student Training Records &amp; Evaluation</h1>
            <p className="text-sm text-slate-400 mt-1">
              Review automated bridge assessments, add instructor remarks, and export PDF evaluation reports.
            </p>
          </div>
          <button
            onClick={onBackToBridge}
            className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white"
          >
            Return to Bridge
          </button>
        </div>

        {records.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#0b1320] p-10 text-center">
            <FileText className="w-10 h-10 text-slate-500 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-white">No Saved Evaluation Reports Yet</h3>
            <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
              Complete a training exercise or save a live bridge evaluation inside the Simulator to inspect performance breakdowns and export PDF reports.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* List */}
            <div className="lg:col-span-5 space-y-2.5">
              {records.map((rec) => (
                <button
                  key={rec.id}
                  onClick={() => setSelectedId(rec.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors ${
                    selected?.id === rec.id
                      ? 'border-sky-500 bg-[#0e1b2e]'
                      : 'border-slate-800 bg-[#0b1320] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white truncate">{rec.moduleTitle}</span>
                    <span className="font-mono-tabular text-sm font-semibold text-sky-400 shrink-0">
                      {rec.overallScore}/100
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    {rec.studentName} · ID {rec.studentId} · {new Date(rec.dateIso).toLocaleDateString()}
                  </div>
                </button>
              ))}
            </div>

            {/* Detail */}
            {selected && (
              <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0b1320] p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-white">{selected.moduleTitle}</h2>
                    <div className="text-xs text-slate-400 mt-1">
                      {selected.studentName} · {selected.studentId} ·{' '}
                      {new Date(selected.dateIso).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => exportTrainingReportPdf(selected)}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export PDF Report
                    </button>
                    <button
                      onClick={() => onDeleteRecord(selected.id)}
                      aria-label="Delete Record"
                      className="p-2 rounded-lg border border-slate-700 text-slate-400 hover:text-red-400 hover:border-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg bg-[#080f1a] border border-slate-800">
                    <div className="text-xs text-slate-400">Performance Score</div>
                    <div className="font-mono-tabular text-xl font-bold text-sky-400 mt-1">
                      {selected.overallScore}%
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#080f1a] border border-slate-800">
                    <div className="text-xs text-slate-400">Objectives</div>
                    <div className="font-mono-tabular text-xl font-bold text-emerald-400 mt-1">
                      {selected.completedObjectives}/{selected.totalObjectives}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#080f1a] border border-slate-800">
                    <div className="text-xs text-slate-400">Duration</div>
                    <div className="font-mono-tabular text-xl font-bold text-white mt-1">
                      {Math.floor(selected.durationSec / 60)}m {Math.round(selected.durationSec % 60)}s
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-300">Mistakes &amp; Observations</h3>
                  <ul className="space-y-1.5 text-xs text-slate-300 bg-[#080f1a] border border-slate-800 rounded-lg p-3.5">
                    {selected.mistakes.length > 0 ? (
                      selected.mistakes.map((m, i) => <li key={i}>• {m}</li>)
                    ) : (
                      <li className="text-emerald-400">• No critical errors recorded during watch.</li>
                    )}
                    {selected.observations.map((o, i) => (
                      <li key={`obs-${i}`} className="text-slate-400">
                        • {o}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-300">
                    Instructor Remarks
                  </label>
                  <textarea
                    rows={3}
                    value={selected.instructorRemarks}
                    onChange={(e) => onUpdateRemark(selected.id, e.target.value)}
                    placeholder="Enter instructor feedback for the PDF report..."
                    className="w-full rounded-lg bg-[#080f1a] border border-slate-700 p-3 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
