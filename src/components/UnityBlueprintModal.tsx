import { useState } from 'react';
import { Check, Copy, Download, FolderTree, Cpu, X } from 'lucide-react';
import {
  QUEST3_BUILD_CHECKLIST,
  UNITY_CS_SCRIPTS,
  UNITY_HIERARCHY_TREE,
} from '../data/unityBlueprintData';

interface UnityBlueprintModalProps {
  onClose: () => void;
}

export function UnityBlueprintModal({ onClose }: UnityBlueprintModalProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  const activeScript = UNITY_CS_SCRIPTS[selectedIdx];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeScript.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadCs = () => {
    const blob = new Blob([activeScript.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeScript.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04080f]/88 p-4">
      <div className="w-full max-w-6xl rounded-xl border border-slate-700 bg-[#0b1320] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#080f1a]">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-white">
              Unity 6 LTS &amp; Meta Quest 3 (OpenXR / ARM64 APK) Engineering Blueprint
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Blueprint"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left column: Unity Hierarchy + Quest 3 Build Checklist */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-lg border border-slate-800 bg-[#080f1a] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-300 mb-2.5">
                <FolderTree className="w-4 h-4" />
                Unity 6 Scene Hierarchy
              </div>
              <pre className="text-[11px] leading-relaxed font-mono-tabular text-slate-300 overflow-x-auto whitespace-pre">
                {UNITY_HIERARCHY_TREE}
              </pre>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#080f1a] p-4">
              <h3 className="text-xs font-semibold text-white mb-2.5">
                Meta Quest 3 Standalone APK Checklist (72–90 FPS)
              </h3>
              <ul className="space-y-2 text-xs text-slate-300">
                {QUEST3_BUILD_CHECKLIST.map((item, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono-tabular text-sky-400 font-semibold">{i + 1}.</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right column: Modular C# Scripts */}
          <div className="lg:col-span-7 flex flex-col rounded-lg border border-slate-800 bg-[#080f1a] overflow-hidden">
            <div className="flex flex-wrap items-center gap-1.5 p-3 border-b border-slate-800 bg-[#060c16]">
              {UNITY_CS_SCRIPTS.map((sc, idx) => (
                <button
                  key={sc.filename}
                  onClick={() => setSelectedIdx(idx)}
                  className={`px-2.5 py-1.5 rounded text-xs font-mono-tabular transition-colors ${
                    idx === selectedIdx
                      ? 'bg-sky-600 text-white font-semibold'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {sc.filename}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-800">
              <div>
                <div className="text-xs font-semibold text-white">{activeScript.system}</div>
                <div className="text-xs text-slate-400 mt-0.5">{activeScript.summary}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy C#'}
                </button>
                <button
                  onClick={handleDownloadCs}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .cs
                </button>
              </div>
            </div>

            <pre className="p-4 text-[11.5px] leading-relaxed font-mono-tabular text-sky-100 overflow-auto max-h-[460px]">
              <code>{activeScript.code}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
