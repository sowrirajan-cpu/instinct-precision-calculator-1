import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react';
import { Delete, History, X } from 'lucide-react';
import { AnimatedDisplay, type ExitMode } from './components/AnimatedDisplay';
import { CalcButton, type ButtonVariant } from './components/CalcButton';
import { HistoryPanel, type HistoryEntry } from './components/HistoryPanel';
import { ParticleField, type ParticleFieldHandle } from './components/ParticleField';
import { usePointerAtmosphere } from './hooks/usePointerAtmosphere';
import {
  createTokensFromString,
  evaluateRawExpression,
  getActiveBinaryOperator,
  getActiveOperandTokens,
  getLastOperatorIndex,
  makeToken,
  tokensToDisplayString,
  tokensToRawExpression,
  type ExprToken,
} from './utils/mathEngine';

export default function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const particleRef = useRef<ParticleFieldHandle | null>(null);
  const calcContainerRef = useRef<HTMLDivElement | null>(null);

  const { isFinePointer } = usePointerAtmosphere({ containerRef: stageRef });
  const prefersReducedMotion = useReducedMotion();

  const [exprTokens, setExprTokens] = useState<ExprToken[]>([]);
  const [evaluatedExprTokens, setEvaluatedExprTokens] = useState<ExprToken[] | null>(null);
  const [isShowingEvaluated, setIsShowingEvaluated] = useState(false);
  const [evalPulseKey, setEvalPulseKey] = useState(0);
  const [countTransition, setCountTransition] = useState<{
    from: number;
    to: number;
    finalFormatted: string;
    key: number;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exitMode, setExitMode] = useState<ExitMode>('backspace');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [navButtonIndex, setNavButtonIndex] = useState<number | null>(null);

  const emitButtonSparkles = useCallback(
    (rect: DOMRect | undefined, count: number, tone: 'cyan' | 'cobalt' | 'ice') => {
      if (!rect || !particleRef.current) return;
      particleRef.current.emitSparkles(
        rect.left + rect.width * 0.5,
        rect.top + rect.height * 0.5,
        { count, spread: Math.min(rect.width, rect.height) * 0.7, tone },
      );
    },
    [],
  );

  // Derive which tokens appear in the primary large Result Display
  const resultTokens = useMemo<ExprToken[]>(() => {
    if (isShowingEvaluated) return exprTokens;
    if (exprTokens.length === 0) return [];

    const lastOpIdx = getLastOperatorIndex(exprTokens);
    if (lastOpIdx === -1) {
      return exprTokens;
    }

    if (lastOpIdx < exprTokens.length - 1) {
      return exprTokens.slice(lastOpIdx + 1);
    }

    // Trailing operator just entered (e.g. "128 ×"): keep left operand stable if single term,
    // or show evaluated partial value if compound expression (e.g. "10 + 5 ×")
    const beforeOp = exprTokens.slice(0, lastOpIdx);
    if (getLastOperatorIndex(beforeOp) === -1) {
      return beforeOp;
    }

    const partial = evaluateRawExpression(tokensToRawExpression(beforeOp));
    if (partial.ok) {
      return createTokensFromString(partial.formatted);
    }
    return beforeOp;
  }, [exprTokens, isShowingEvaluated]);

  // Live preview cue when typing a complete multi-term expression
  const livePreview = useMemo<string | null>(() => {
    if (isShowingEvaluated || exprTokens.length === 0) return null;
    const lastOpIdx = getLastOperatorIndex(exprTokens);
    const hasPercent = exprTokens.some((t) => t.kind === 'percent');
    if (lastOpIdx === -1 && !hasPercent) return null;
    if (lastOpIdx === exprTokens.length - 1) return null;

    const last = exprTokens[exprTokens.length - 1];
    if (last.kind === 'negate') return null;

    const res = evaluateRawExpression(tokensToRawExpression(exprTokens));
    return res.ok ? res.formatted : null;
  }, [exprTokens, isShowingEvaluated]);

  const activeOperator = useMemo(
    () => (isShowingEvaluated ? null : getActiveBinaryOperator(exprTokens)),
    [exprTokens, isShowingEvaluated],
  );

  // --- Calculator Input Handlers ---

  const handleDigit = useCallback(
    (digit: string) => {
      setErrorMessage(null);
      setExitMode('backspace');
      setCountTransition(null);

      if (isShowingEvaluated) {
        setIsShowingEvaluated(false);
        setEvaluatedExprTokens(null);
        setExprTokens([makeToken(digit, 'digit')]);
        return;
      }

      setExprTokens((prev) => {
        const lastOpIdx = getLastOperatorIndex(prev);
        const prefix = prev.slice(0, lastOpIdx + 1);
        const operand = prev.slice(lastOpIdx + 1);

        if (operand.length >= 24) return prev;

        // If last token is '%', insert implicit multiplication before digit
        if (operand.length > 0 && operand[operand.length - 1].kind === 'percent') {
          return [...prev, makeToken('*', 'operator'), makeToken(digit, 'digit')];
        }

        // Prevent redundant leading zeros ("00")
        if (operand.length === 1 && operand[0].raw === '0') {
          if (digit === '0') return prev;
          return [...prefix, makeToken(digit, 'digit')];
        }
        if (operand.length === 2 && operand[0].kind === 'negate' && operand[1].raw === '0') {
          if (digit === '0') return prev;
          return [...prefix, operand[0], makeToken(digit, 'digit')];
        }

        return [...prev, makeToken(digit, 'digit')];
      });
    },
    [isShowingEvaluated],
  );

  const handleDecimal = useCallback(() => {
    setErrorMessage(null);
    setExitMode('backspace');
    setCountTransition(null);

    if (isShowingEvaluated) {
      setIsShowingEvaluated(false);
      setEvaluatedExprTokens(null);
      setExprTokens([makeToken('0', 'digit'), makeToken('.', 'decimal')]);
      return;
    }

    setExprTokens((prev) => {
      const operand = getActiveOperandTokens(prev);
      if (operand.some((t) => t.kind === 'decimal' || t.raw === '.')) {
        return prev;
      }
      if (operand.length > 0 && operand[operand.length - 1].kind === 'percent') {
        return [...prev, makeToken('*', 'operator'), makeToken('0', 'digit'), makeToken('.', 'decimal')];
      }
      const hasDigits = operand.some((t) => t.kind === 'digit');
      if (!hasDigits) {
        return [...prev, makeToken('0', 'digit'), makeToken('.', 'decimal')];
      }
      return [...prev, makeToken('.', 'decimal')];
    });
  }, [isShowingEvaluated]);

  const handleOperator = useCallback(
    (op: '+' | '-' | '*' | '/', rect?: DOMRect) => {
      setErrorMessage(null);
      setExitMode('backspace');
      setCountTransition(null);
      emitButtonSparkles(rect, 5, 'cyan');

      if (isShowingEvaluated) {
        setIsShowingEvaluated(false);
        setEvaluatedExprTokens(null);
        setExprTokens((prev) => [...prev, makeToken(op, 'operator')]);
        return;
      }

      setExprTokens((prev) => {
        if (prev.length === 0) {
          return [makeToken('0', 'digit'), makeToken(op, 'operator')];
        }

        const last = prev[prev.length - 1];
        if (last.kind === 'operator') {
          return [...prev.slice(0, -1), makeToken(op, 'operator')];
        }

        if (last.kind === 'negate') {
          if (prev.length === 1) {
            return [makeToken('0', 'digit'), makeToken(op, 'operator')];
          }
          const beforeNegate = prev[prev.length - 2];
          if (beforeNegate.kind === 'operator') {
            return [...prev.slice(0, -2), makeToken(op, 'operator')];
          }
        }

        return [...prev, makeToken(op, 'operator')];
      });
    },
    [emitButtonSparkles, isShowingEvaluated],
  );

  const handlePercent = useCallback(
    (rect?: DOMRect) => {
      setErrorMessage(null);
      setExitMode('backspace');
      setCountTransition(null);

      if (isShowingEvaluated) {
        setIsShowingEvaluated(false);
        setEvaluatedExprTokens(null);
        setExprTokens((prev) => {
          if (prev.length === 0) return prev;
          return [...prev, makeToken('%', 'percent')];
        });
        emitButtonSparkles(rect, 4, 'cyan');
        return;
      }

      setExprTokens((prev) => {
        if (prev.length === 0) return prev;
        const last = prev[prev.length - 1];
        if (last.kind === 'operator' || last.kind === 'negate' || last.kind === 'decimal') {
          return prev;
        }
        emitButtonSparkles(rect, 4, 'cyan');
        return [...prev, makeToken('%', 'percent')];
      });
    },
    [emitButtonSparkles, isShowingEvaluated],
  );

  const handleToggleSign = useCallback(() => {
    setErrorMessage(null);
    setExitMode('backspace');
    setCountTransition(null);

    if (isShowingEvaluated) {
      setIsShowingEvaluated(false);
      setEvaluatedExprTokens(null);
      setExprTokens((prev) => {
        if (prev.length === 0) return prev;
        if (prev.length === 1 && prev[0].raw === '0') return prev;
        if (prev[0].kind === 'negate') return prev.slice(1);
        return [makeToken('-', 'negate'), ...prev];
      });
      return;
    }

    setExprTokens((prev) => {
      const lastOpIdx = getLastOperatorIndex(prev);
      const prefix = prev.slice(0, lastOpIdx + 1);
      const operand = prev.slice(lastOpIdx + 1);

      if (operand.length === 0) {
        return [...prefix, makeToken('-', 'negate')];
      }

      if (operand[0].kind === 'negate') {
        return [...prefix, ...operand.slice(1)];
      }

      if (operand.length === 1 && operand[0].raw === '0' && prefix.length === 0) {
        return prev;
      }

      return [...prefix, makeToken('-', 'negate'), ...operand];
    });
  }, [isShowingEvaluated]);

  const handleBackspace = useCallback(() => {
    setExitMode('backspace');
    setCountTransition(null);

    if (errorMessage) {
      setErrorMessage(null);
      setExprTokens([]);
      setEvaluatedExprTokens(null);
      setIsShowingEvaluated(false);
      return;
    }

    if (isShowingEvaluated) {
      setIsShowingEvaluated(false);
      setEvaluatedExprTokens(null);
      setExprTokens((prev) => (prev.length > 0 ? prev.slice(0, -1) : []));
      return;
    }

    setExprTokens((prev) => (prev.length > 0 ? prev.slice(0, -1) : prev));
  }, [errorMessage, isShowingEvaluated]);

  const handleClear = useCallback(
    (rect?: DOMRect) => {
      setExitMode('clear');
      setCountTransition(null);
      setErrorMessage(null);
      setExprTokens([]);
      setEvaluatedExprTokens(null);
      setIsShowingEvaluated(false);
      emitButtonSparkles(rect, 6, 'ice');
    },
    [emitButtonSparkles],
  );

  const handleEquals = useCallback(
    (rect?: DOMRect) => {
      if (errorMessage) {
        setErrorMessage(null);
        setExprTokens([]);
        setEvaluatedExprTokens(null);
        setIsShowingEvaluated(false);
        return;
      }

      if (exprTokens.length === 0) return;

      // Clean trailing operator/negate for evaluation snapshot
      let cleanTokens = [...exprTokens];
      while (
        cleanTokens.length > 0 &&
        (cleanTokens[cleanTokens.length - 1].kind === 'operator' ||
          cleanTokens[cleanTokens.length - 1].kind === 'negate')
      ) {
        cleanTokens.pop();
      }

      if (cleanTokens.length === 0) return;

      const raw = tokensToRawExpression(cleanTokens);
      const res = evaluateRawExpression(raw);

      if (!res.ok) {
        if (res.code !== 'EMPTY') {
          setErrorMessage(res.message);
        }
        return;
      }

      // Determine previous visible numeric value for smooth counting transition
      const prevDisplayRaw = resultTokens.map((t) => t.raw).join('');
      const prevNumeric = prevDisplayRaw ? Number(prevDisplayRaw) : 0;

      const nextPulse = evalPulseKey + 1;
      setExitMode('replace');
      setEvaluatedExprTokens(cleanTokens);
      setExprTokens(createTokensFromString(res.formatted));
      setIsShowingEvaluated(true);
      setEvalPulseKey(nextPulse);

      if (Number.isFinite(prevNumeric) && Math.abs(res.value - prevNumeric) >= 5) {
        setCountTransition({
          from: prevNumeric,
          to: res.value,
          finalFormatted: res.formatted,
          key: nextPulse,
        });
      } else {
        setCountTransition(null);
      }

      // Emit subtle localized sparkles around Equals button
      if (rect) {
        emitButtonSparkles(rect, 8, 'cyan');
      } else if (calcContainerRef.current) {
        const cRect = calcContainerRef.current.getBoundingClientRect();
        particleRef.current?.emitSparkles(cRect.right - 52, cRect.bottom - 44, {
          count: 7,
          spread: 24,
          tone: 'cyan',
        });
      }

      const displayExpr = tokensToDisplayString(cleanTokens);
      if (displayExpr !== res.formatted) {
        setHistory((prev) => {
          const top = prev[0];
          if (top && top.expression === displayExpr && top.result === res.formatted) {
            return prev;
          }
          return [
            {
              id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              expression: displayExpr,
              rawExpression: raw,
              result: res.formatted,
            },
            ...prev.slice(0, 29),
          ];
        });
      }
    },
    [emitButtonSparkles, errorMessage, evalPulseKey, exprTokens, resultTokens],
  );

  const handleRecallHistory = useCallback((entry: HistoryEntry) => {
    setErrorMessage(null);
    setCountTransition(null);
    setExitMode('replace');
    setIsShowingEvaluated(false);
    setEvaluatedExprTokens(null);
    setExprTokens(createTokensFromString(entry.result));
    setShowMobileHistory(false);
  }, []);

  const keypadButtons = useMemo<
    Array<{
      id: string;
      label: ReactNode;
      ariaLabel: string;
      variant?: ButtonVariant;
      isActive?: boolean;
      action: (rect?: DOMRect) => void;
    }>
  >(
    () => [
      { id: 'clear', label: 'AC', ariaLabel: 'Clear all', variant: 'clear', action: (r) => handleClear(r) },
      { id: 'sign', label: '+/−', ariaLabel: 'Toggle positive or negative sign', variant: 'utility', action: () => handleToggleSign() },
      { id: 'pct', label: '%', ariaLabel: 'Percentage', variant: 'utility', action: (r) => handlePercent(r) },
      { id: 'div', label: '÷', ariaLabel: 'Divide', variant: 'operator', isActive: activeOperator === '/', action: (r) => handleOperator('/', r) },
      { id: '7', label: '7', ariaLabel: '7', action: () => handleDigit('7') },
      { id: '8', label: '8', ariaLabel: '8', action: () => handleDigit('8') },
      { id: '9', label: '9', ariaLabel: '9', action: () => handleDigit('9') },
      { id: 'mul', label: '×', ariaLabel: 'Multiply', variant: 'operator', isActive: activeOperator === '*', action: (r) => handleOperator('*', r) },
      { id: '4', label: '4', ariaLabel: '4', action: () => handleDigit('4') },
      { id: '5', label: '5', ariaLabel: '5', action: () => handleDigit('5') },
      { id: '6', label: '6', ariaLabel: '6', action: () => handleDigit('6') },
      { id: 'sub', label: '−', ariaLabel: 'Subtract', variant: 'operator', isActive: activeOperator === '-', action: (r) => handleOperator('-', r) },
      { id: '1', label: '1', ariaLabel: '1', action: () => handleDigit('1') },
      { id: '2', label: '2', ariaLabel: '2', action: () => handleDigit('2') },
      { id: '3', label: '3', ariaLabel: '3', action: () => handleDigit('3') },
      { id: 'add', label: '+', ariaLabel: 'Add', variant: 'operator', isActive: activeOperator === '+', action: (r) => handleOperator('+', r) },
      { id: '0', label: '0', ariaLabel: '0', action: () => handleDigit('0') },
      { id: 'dot', label: '.', ariaLabel: 'Decimal point', action: () => handleDecimal() },
      { id: 'bksp', label: <Delete className="h-5 w-5" />, ariaLabel: 'Backspace', variant: 'clear', action: () => handleBackspace() },
      { id: 'eq', label: '=', ariaLabel: 'Equals', variant: 'equals', action: (r) => handleEquals(r) },
    ],
    [
      activeOperator,
      handleBackspace,
      handleClear,
      handleDecimal,
      handleDigit,
      handleEquals,
      handleOperator,
      handlePercent,
      handleToggleSign,
    ],
  );

  // Global keyboard support (numbers, numpad, operators, arrows, Enter/Esc/Backspace)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      const { key, code } = e;

      // Arrow-key navigation across the 4x5 calculator keypad
      if (
        key === 'ArrowRight' ||
        key === 'ArrowLeft' ||
        key === 'ArrowDown' ||
        key === 'ArrowUp'
      ) {
        e.preventDefault();
        setNavButtonIndex((prev) => {
          if (prev === null) {
            return key === 'ArrowLeft' || key === 'ArrowUp' ? 19 : 0;
          }
          if (key === 'ArrowRight') return (prev + 1) % 20;
          if (key === 'ArrowLeft') return (prev - 1 + 20) % 20;
          if (key === 'ArrowDown') return (prev + 4) % 20;
          return (prev - 4 + 20) % 20;
        });
        return;
      }

      // Space activates arrow-highlighted key (or evaluates if none)
      if (key === ' ') {
        if (navButtonIndex !== null) {
          e.preventDefault();
          keypadButtons[navButtonIndex]?.action();
        }
        return;
      }

      // Direct number input (main row & numpad)
      if (key >= '0' && key <= '9') {
        e.preventDefault();
        setNavButtonIndex(null);
        handleDigit(key);
        return;
      }
      if (code.startsWith('Numpad') && code.length === 7 && code[6] >= '0' && code[6] <= '9') {
        e.preventDefault();
        setNavButtonIndex(null);
        handleDigit(code[6]);
        return;
      }

      // Decimal point (main row & numpad)
      if (key === '.' || key === ',' || code === 'NumpadDecimal') {
        e.preventDefault();
        setNavButtonIndex(null);
        handleDecimal();
        return;
      }

      // Mathematical operators (main row, numpad, and 'x' multiply alias)
      if (key === '+' || code === 'NumpadAdd') {
        e.preventDefault();
        setNavButtonIndex(null);
        handleOperator('+');
        return;
      }
      if (key === '-' || key === '−' || code === 'NumpadSubtract') {
        e.preventDefault();
        setNavButtonIndex(null);
        handleOperator('-');
        return;
      }
      if (key === '*' || key === '×' || key === 'x' || key === 'X' || code === 'NumpadMultiply') {
        e.preventDefault();
        setNavButtonIndex(null);
        handleOperator('*');
        return;
      }
      if (key === '/' || key === '÷' || code === 'NumpadDivide') {
        e.preventDefault();
        setNavButtonIndex(null);
        handleOperator('/');
        return;
      }

      if (key === '%') {
        e.preventDefault();
        setNavButtonIndex(null);
        handlePercent();
        return;
      }

      // Enter / Equals
      if (key === 'Enter' || code === 'NumpadEnter' || key === '=') {
        e.preventDefault();
        if (key !== '=' && navButtonIndex !== null) {
          keypadButtons[navButtonIndex]?.action();
        } else {
          setNavButtonIndex(null);
          handleEquals();
        }
        return;
      }

      if (key === 'Backspace') {
        e.preventDefault();
        setNavButtonIndex(null);
        handleBackspace();
        return;
      }

      if (key === 'Escape' || key === 'Delete' || key === 'c' || key === 'C') {
        e.preventDefault();
        setNavButtonIndex(null);
        handleClear();
      }
    };

    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [
    handleBackspace,
    handleClear,
    handleDecimal,
    handleDigit,
    handleEquals,
    handleOperator,
    handlePercent,
    keypadButtons,
    navButtonIndex,
  ]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={stageRef}
        className="relative min-h-screen w-full overflow-hidden bg-[#050914] text-slate-100 flex flex-col items-center justify-center px-4 py-6 sm:px-6 lg:px-10"
      >
        {/* Subtle drifting ambient light fields */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden"
        >
          <div className="animate-ambient-one absolute -top-36 -left-24 h-[460px] w-[460px] rounded-full bg-blue-600/18 blur-[120px]" />
          <div className="animate-ambient-two absolute -bottom-40 -right-24 h-[520px] w-[520px] rounded-full bg-cyan-500/14 blur-[130px]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(30,64,175,0.12),transparent_60%)]" />
        </div>

        {/* Smooth rAF-interpolated mouse-following ambient radial illumination */}
        {isFinePointer && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-300"
            style={{
              opacity: 'var(--cursor-active, 0)',
              background:
                'radial-gradient(560px circle at var(--cursor-x, 50%) var(--cursor-y, 50%), rgba(37, 99, 235, 0.16), rgba(34, 211, 238, 0.06) 38%, transparent 72%)',
            }}
          />
        )}

        {/* Lightweight floating blue particles & localized click sparkles */}
        <ParticleField ref={particleRef} />

        {/* Main Workspace Stage */}
        <main className="relative z-30 flex w-full max-w-[920px] flex-col items-center">
          {/* Compact Instrument Header */}
          <header className="mb-5 flex w-full max-w-[440px] lg:max-w-[840px] items-center justify-between gap-4">
            <div className="flex items-baseline gap-3">
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-white">
                Instinct
              </h1>
              <span className="text-xs text-slate-400">
                Precision Calculator
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowMobileHistory((v) => !v)}
              aria-expanded={showMobileHistory}
              aria-label="Toggle calculation history"
              className="lg:hidden inline-flex items-center gap-1.5 rounded-xl border border-blue-400/20 bg-[#0b1328]/85 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/45 hover:text-cyan-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 cursor-pointer"
            >
              {showMobileHistory ? (
                <>
                  <X className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Close Tape</span>
                </>
              ) : (
                <>
                  <History className="h-3.5 w-3.5 text-cyan-300" />
                  <span>History{history.length > 0 ? ` · ${history.length}` : ''}</span>
                </>
              )}
            </button>
          </header>

          {/* Responsive Calculator + Desktop Calculation Tape Grid */}
          <div className="grid w-full max-w-[440px] lg:max-w-[840px] grid-cols-1 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] items-stretch gap-6">
            {/* Primary Calculator Chassis */}
            <section
              ref={calcContainerRef}
              aria-label="Calculator"
              className="relative rounded-[28px] border border-blue-400/20 bg-[#091022]/85 p-4 sm:p-5 backdrop-blur-md shadow-[0_28px_80px_rgba(2,6,23,0.85),0_0_48px_rgba(37,99,235,0.12),inset_0_1px_0_rgba(125,211,252,0.18)]"
            >
              {/* Subtle outer perimeter highlight triggered on '=' evaluation */}
              <AnimatePresence>
                {evalPulseKey > 0 && !prefersReducedMotion && (
                  <motion.div
                    key={`chassis-aura-${evalPulseKey}`}
                    aria-hidden="true"
                    initial={{ opacity: 0.85, scale: 0.995 }}
                    animate={{ opacity: 0, scale: 1.015 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                    className="pointer-events-none absolute -inset-px rounded-[29px] border border-cyan-400/65 shadow-[0_0_32px_rgba(34,211,238,0.28)]"
                  />
                )}
              </AnimatePresence>

              {/* Display Module */}
              <AnimatedDisplay
                exprTokens={exprTokens}
                evaluatedExprTokens={evaluatedExprTokens}
                resultTokens={resultTokens}
                isShowingEvaluated={isShowingEvaluated}
                evalPulseKey={evalPulseKey}
                countTransition={countTransition}
                errorMessage={errorMessage}
                exitMode={exitMode}
                livePreview={livePreview}
              />

              {/* Keypad Matrix */}
              <div className="mt-4 grid grid-cols-4 gap-2.5 sm:gap-3">
                {keypadButtons.map((btn, idx) => (
                  <CalcButton
                    key={btn.id}
                    label={btn.label}
                    ariaLabel={btn.ariaLabel}
                    variant={btn.variant}
                    isActive={btn.isActive}
                    isKeyboardFocused={navButtonIndex === idx}
                    isFinePointer={isFinePointer}
                    onPress={(rect) => {
                      setNavButtonIndex(null);
                      btn.action(rect);
                    }}
                  />
                ))}
              </div>
            </section>

            {/* Desktop Persistent History Panel */}
            <div className="hidden lg:block h-full">
              <HistoryPanel
                entries={history}
                onRecallResult={handleRecallHistory}
                onClearHistory={() => setHistory([])}
                onEvaluate={() => handleEquals()}
                onClear={() => handleClear()}
                onBackspace={handleBackspace}
              />
            </div>
          </div>

          {/* Mobile/Tablet Collapsible History Drawer */}
          <AnimatePresence>
            {showMobileHistory && (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: 8 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="mt-4 w-full max-w-[440px] lg:hidden"
              >
                <HistoryPanel
                  entries={history}
                  onRecallResult={handleRecallHistory}
                  onClearHistory={() => setHistory([])}
                  onEvaluate={() => handleEquals()}
                  onClear={() => handleClear()}
                  onBackspace={handleBackspace}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>
    </MotionConfig>
  );
}
