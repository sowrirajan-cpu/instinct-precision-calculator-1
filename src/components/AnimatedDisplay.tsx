import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, type Variants } from 'motion/react';
import { AlertCircle, Check, Copy } from 'lucide-react';
import { formatNumber, type ExprToken } from '../utils/mathEngine';

export type ExitMode = 'backspace' | 'clear' | 'replace';

interface AnimatedDisplayProps {
  exprTokens: ExprToken[];
  evaluatedExprTokens: ExprToken[] | null;
  resultTokens: ExprToken[];
  isShowingEvaluated: boolean;
  evalPulseKey: number;
  countTransition: { from: number; to: number; finalFormatted: string; key: number } | null;
  errorMessage: string | null;
  exitMode: ExitMode;
  livePreview: string | null;
}

const charVariants: Variants = {
  initial: (custom: { exitMode: ExitMode; kind: ExprToken['kind'] }) =>
    custom?.kind === 'operator'
      ? { opacity: 0, y: 8, scale: 0.76 }
      : { opacity: 0, y: 13, scale: 0.86 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 560,
      damping: 32,
      mass: 0.55,
    },
  },
  exit: (custom: { exitMode: ExitMode; kind: ExprToken['kind'] }) => {
    if (custom?.exitMode === 'clear') {
      return {
        opacity: 0,
        y: -12,
        scale: 0.88,
        transition: { duration: 0.16, ease: [0.16, 1, 0.3, 1] },
      };
    }
    if (custom?.exitMode === 'replace') {
      return {
        opacity: 0,
        y: -8,
        scale: 0.94,
        transition: { duration: 0.14, ease: [0.16, 1, 0.3, 1] },
      };
    }
    return {
      opacity: 0,
      x: 10,
      scale: 0.84,
      transition: { duration: 0.13, ease: [0.16, 1, 0.3, 1] },
    };
  },
};

const exprCharVariants: Variants = {
  initial: (custom: { exitMode: ExitMode; kind: ExprToken['kind'] }) =>
    custom?.kind === 'operator'
      ? { opacity: 0, y: 6, scale: 0.74 }
      : { opacity: 0, y: 8, scale: 0.88 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 580,
      damping: 34,
      mass: 0.5,
    },
  },
  exit: (custom: { exitMode: ExitMode }) => {
    if (custom?.exitMode === 'clear') {
      return {
        opacity: 0,
        y: -8,
        scale: 0.9,
        transition: { duration: 0.15, ease: [0.16, 1, 0.3, 1] },
      };
    }
    return {
      opacity: 0,
      x: 8,
      scale: 0.85,
      transition: { duration: 0.12, ease: [0.16, 1, 0.3, 1] },
    };
  },
};

function getResultFontClass(charCount: number): string {
  if (charCount <= 9) return 'text-[2.75rem] sm:text-[3.5rem]';
  if (charCount <= 12) return 'text-[2.25rem] sm:text-[2.85rem]';
  if (charCount <= 16) return 'text-[1.75rem] sm:text-[2.2rem]';
  return 'text-[1.4rem] sm:text-[1.75rem]';
}

export function AnimatedDisplay({
  exprTokens,
  evaluatedExprTokens,
  resultTokens,
  isShowingEvaluated,
  evalPulseKey,
  countTransition,
  errorMessage,
  exitMode,
  livePreview,
}: AnimatedDisplayProps) {
  const prefersReducedMotion = useReducedMotion();
  const exprScrollRef = useRef<HTMLDivElement | null>(null);
  const resultScrollRef = useRef<HTMLDivElement | null>(null);

  const [countingText, setCountingText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Smooth rAF counting animation for significant result changes after '='
  useEffect(() => {
    if (!countTransition || prefersReducedMotion) {
      setCountingText(null);
      return;
    }

    const { from, to, finalFormatted } = countTransition;
    const diff = Math.abs(to - from);
    if (
      !Number.isFinite(from) ||
      !Number.isFinite(to) ||
      diff < 5 ||
      finalFormatted.includes('e') ||
      Math.abs(to) >= 1e12
    ) {
      setCountingText(null);
      return;
    }

    const decimalPart = finalFormatted.split('.')[1];
    const decimals = decimalPart ? Math.min(decimalPart.length, 4) : 0;

    let rafId = 0;
    const duration = 260;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // easeOutQuart for natural settling without artificial rolling
      const eased = 1 - Math.pow(1 - t, 4);
      const currentVal = from + (to - from) * eased;

      if (t >= 1) {
        setCountingText(null);
        return;
      }

      if (decimals === 0) {
        setCountingText(formatNumber(Math.round(currentVal)));
      } else {
        setCountingText(Number(currentVal.toFixed(decimals)).toString());
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [countTransition, prefersReducedMotion]);

  // Keep long expressions and results scrolled to the active trailing digit
  useEffect(() => {
    if (exprScrollRef.current) {
      exprScrollRef.current.scrollLeft = exprScrollRef.current.scrollWidth;
    }
  }, [exprTokens, evaluatedExprTokens]);

  useEffect(() => {
    if (resultScrollRef.current) {
      resultScrollRef.current.scrollLeft = resultScrollRef.current.scrollWidth;
    }
  }, [resultTokens, countingText]);

  const activeExprTokens = isShowingEvaluated && evaluatedExprTokens ? evaluatedExprTokens : exprTokens;
  const displayCharCount = countingText ? countingText.length : Math.max(1, resultTokens.length);
  const resultPlainText = resultTokens.map((t) => t.char).join('') || '0';

  const handleCopyResult = async () => {
    if (errorMessage) return;
    try {
      await navigator.clipboard.writeText(resultPlainText.replace(/−/g, '-'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-cyan-400/15 bg-[#070d1d]/90 px-5 pt-4 pb-5 shadow-[inset_0_1px_0_rgba(56,189,248,0.14),inset_0_-12px_28px_rgba(2,6,23,0.65)]">
      {/* Subtle inner display horizon light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-blue-500/[0.08] via-cyan-500/[0.03] to-transparent"
      />

      {/* Brief neon-blue luminous wash when '=' completes */}
      <AnimatePresence>
        {evalPulseKey > 0 && !prefersReducedMotion && (
          <motion.div
            key={`eval-wash-${evalPulseKey}`}
            aria-hidden="true"
            initial={{ opacity: 0.55 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-blue-600/15 via-cyan-400/20 to-sky-300/10"
          />
        )}
      </AnimatePresence>

      {/* Top row: Copy affordance + live preview cue + Expression Display */}
      <div className="relative z-10 flex items-center justify-between gap-3 pb-2">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyResult}
            disabled={Boolean(errorMessage)}
            aria-label="Copy result to clipboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/60 bg-slate-900/60 px-2.5 py-1 text-[11px] font-medium text-slate-400 transition-colors hover:border-cyan-400/40 hover:text-cyan-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 disabled:opacity-35 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-cyan-400" />
                <span className="text-cyan-300">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy</span>
              </>
            )}
          </button>

          <AnimatePresence>
            {livePreview && !isShowingEvaluated && !errorMessage && (
              <motion.span
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="font-mono text-xs tabular-nums text-cyan-300/65"
              >
                = {livePreview}
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        {/* Section A: Expression Display */}
        <motion.div
          ref={exprScrollRef}
          animate={
            isShowingEvaluated && !prefersReducedMotion
              ? { y: -2, opacity: 0.88 }
              : { y: 0, opacity: 1 }
          }
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          aria-label="Current mathematical expression"
          className="no-scrollbar flex min-h-[26px] flex-1 items-center justify-end overflow-x-auto whitespace-nowrap font-mono text-sm sm:text-[15px] tabular-nums tracking-tight text-slate-400"
        >
          <AnimatePresence mode="popLayout" initial={false} custom={{ exitMode }}>
            {activeExprTokens.length === 0 ? (
              <motion.span
                key="expr-empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.4 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
                className="select-none text-slate-500"
              >
                0
              </motion.span>
            ) : (
              activeExprTokens.map((tok) => {
                const isOp = tok.kind === 'operator';
                const isPercent = tok.kind === 'percent';
                return (
                  <motion.span
                    key={tok.id}
                    layout={prefersReducedMotion ? false : 'position'}
                    custom={
                      prefersReducedMotion
                        ? undefined
                        : { exitMode, kind: tok.kind }
                    }
                    variants={prefersReducedMotion ? undefined : exprCharVariants}
                    initial={prefersReducedMotion ? false : 'initial'}
                    animate="animate"
                    exit="exit"
                    className={
                      isOp
                        ? 'mx-1.5 inline-block font-semibold text-cyan-300 drop-shadow-[0_0_8px_rgba(34,211,238,0.45)]'
                        : isPercent
                          ? 'ml-0.5 inline-block text-cyan-300/90'
                          : 'inline-block text-slate-300'
                    }
                  >
                    {tok.char}
                  </motion.span>
                );
              })
            )}
            {isShowingEvaluated && evaluatedExprTokens && (
              <motion.span
                key="expr-eq-marker"
                layout={prefersReducedMotion ? false : 'position'}
                initial={prefersReducedMotion ? false : { opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="ml-1.5 inline-block font-semibold text-cyan-400"
              >
                =
              </motion.span>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      {/* Hairline divider */}
      <div
        aria-hidden="true"
        className="mb-3 h-px w-full bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent"
      />

      {/* Section B: Result / Active Input Display */}
      <div className="relative z-10 flex min-h-[68px] sm:min-h-[78px] items-end justify-end">
        {errorMessage ? (
          <motion.div
            key="calc-error"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-2 text-right font-sans text-base sm:text-lg font-medium text-amber-200"
            role="alert"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" />
            <span>{errorMessage}</span>
          </motion.div>
        ) : (
          <div
            ref={resultScrollRef}
            aria-live="polite"
            aria-label="Calculator result"
            className={`no-scrollbar flex w-full items-baseline justify-end overflow-x-auto whitespace-nowrap font-mono font-semibold tabular-nums tracking-tight leading-none transition-[font-size] duration-150 ${getResultFontClass(
              displayCharCount,
            )}`}
          >
            {countingText !== null ? (
              <span className="inline-block text-cyan-100 drop-shadow-[0_0_16px_rgba(34,211,238,0.45)]">
                {countingText}
              </span>
            ) : isShowingEvaluated ? (
              <motion.div
                key={`evaluated-result-${evalPulseKey}`}
                initial={
                  prefersReducedMotion
                    ? false
                    : { opacity: 0, y: 14, scale: 0.96 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.24,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="flex items-baseline justify-end"
              >
                {resultTokens.map((tok) => (
                  <span
                    key={tok.id}
                    className={`inline-block ${
                      tok.kind === 'negate'
                        ? 'mr-0.5 text-cyan-300'
                        : 'text-white drop-shadow-[0_0_14px_rgba(56,189,248,0.3)]'
                    }`}
                  >
                    {tok.char}
                  </span>
                ))}
              </motion.div>
            ) : (
              <AnimatePresence
                mode="popLayout"
                initial={false}
                custom={{ exitMode }}
              >
                {resultTokens.length === 0 ? (
                  <motion.span
                    key="idle-zero"
                    custom={{ exitMode, kind: 'digit' }}
                    variants={prefersReducedMotion ? undefined : charVariants}
                    initial={prefersReducedMotion ? false : 'initial'}
                    animate="animate"
                    exit="exit"
                    className="inline-block text-slate-200"
                  >
                    0
                  </motion.span>
                ) : (
                  resultTokens.map((tok) => {
                    const isOperatorOrPct =
                      tok.kind === 'operator' || tok.kind === 'percent';
                    return (
                      <motion.span
                        key={tok.id}
                        layout={prefersReducedMotion ? false : 'position'}
                        custom={
                          prefersReducedMotion
                            ? undefined
                            : { exitMode, kind: tok.kind }
                        }
                        variants={prefersReducedMotion ? undefined : charVariants}
                        initial={prefersReducedMotion ? false : 'initial'}
                        animate="animate"
                        exit="exit"
                        className={
                          isOperatorOrPct
                            ? 'ml-0.5 inline-block text-cyan-300 drop-shadow-[0_0_10px_rgba(34,211,238,0.4)]'
                            : tok.kind === 'negate'
                              ? 'mr-0.5 inline-block text-cyan-300'
                              : 'inline-block text-slate-50 drop-shadow-[0_0_10px_rgba(59,130,246,0.16)]'
                        }
                      >
                        {tok.char}
                      </motion.span>
                    );
                  })
                )}
              </AnimatePresence>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
