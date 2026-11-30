import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { RotateCcw, Trash2 } from 'lucide-react';

export interface HistoryEntry {
  id: string;
  expression: string;
  rawExpression: string;
  result: string;
}

interface HistoryPanelProps {
  entries: HistoryEntry[];
  onRecallResult: (entry: HistoryEntry) => void;
  onClearHistory: () => void;
  onEvaluate: () => void;
  onClear: () => void;
  onBackspace: () => void;
}

export function HistoryPanel({
  entries,
  onRecallResult,
  onClearHistory,
  onEvaluate,
  onClear,
  onBackspace,
}: HistoryPanelProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <aside
      aria-label="Calculation history"
      className="flex h-full flex-col rounded-3xl border border-blue-400/15 bg-[#091022]/80 p-5 shadow-[0_24px_60px_rgba(2,6,23,0.65),inset_0_1px_0_rgba(56,189,248,0.12)]"
    >
      <div className="flex items-center justify-between pb-3.5 border-b border-blue-400/10">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-slate-100">
            Calculation Tape
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Select any entry to recall its result
          </p>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            aria-label="Clear calculation history"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/60 bg-slate-900/60 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-cyan-400/40 hover:text-cyan-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>

      <div className="custom-scrollbar mt-3 flex-1 space-y-2 overflow-y-auto pr-1 max-h-[360px] lg:max-h-[430px]">
        {entries.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800/80 px-4 text-center">
            <RotateCcw className="mb-2 h-5 w-5 text-slate-600" />
            <p className="text-sm font-medium text-slate-400">No calculations yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Completed equations appear here for quick recall.
            </p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {entries.map((entry) => (
              <motion.button
                key={entry.id}
                type="button"
                layout={prefersReducedMotion ? false : 'position'}
                initial={prefersReducedMotion ? false : { opacity: 0, y: -10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, x: 12 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                onClick={() => onRecallResult(entry)}
                className="group w-full rounded-xl border border-blue-400/10 bg-[#0c152c]/70 px-3.5 py-2.5 text-right transition-all duration-150 hover:border-cyan-400/40 hover:bg-[#101c3a]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 cursor-pointer"
              >
                <div className="truncate font-mono text-xs tabular-nums text-slate-400 transition-colors group-hover:text-slate-300">
                  {entry.expression} =
                </div>
                <div className="mt-1 truncate font-mono text-base font-semibold tabular-nums text-cyan-200 transition-colors group-hover:text-white">
                  {entry.result}
                </div>
              </motion.button>
            ))}
          </AnimatePresence>
        )}
      </div>

      {/* Interactive action shortcuts under Calculation Tape */}
      <div className="mt-4 border-t border-blue-400/10 pt-3 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onEvaluate}
          aria-label="Evaluate current expression (Enter)"
          className="rounded-lg border border-blue-400/15 bg-[#0d1731]/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-cyan-400/45 hover:text-cyan-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 cursor-pointer"
        >
          Enter · Evaluate
        </button>
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear calculator display (Escape)"
          className="rounded-lg border border-blue-400/15 bg-[#0d1731]/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-cyan-400/45 hover:text-cyan-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 cursor-pointer"
        >
          Esc · Clear
        </button>
        <button
          type="button"
          onClick={onBackspace}
          aria-label="Delete last character (Backspace)"
          className="rounded-lg border border-blue-400/15 bg-[#0d1731]/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-cyan-400/45 hover:text-cyan-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 cursor-pointer"
        >
          Backspace · Delete
        </button>
      </div>
    </aside>
  );
}
