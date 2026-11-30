import { useCallback, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';

export type ButtonVariant = 'digit' | 'operator' | 'utility' | 'clear' | 'equals';

interface CalcButtonProps {
  label: ReactNode;
  ariaLabel: string;
  variant?: ButtonVariant;
  isActive?: boolean;
  isKeyboardFocused?: boolean;
  isFinePointer?: boolean;
  className?: string;
  onPress: (rect?: DOMRect) => void;
}

interface Ripple {
  id: number;
  x: number;
  y: number;
}

let rippleSeq = 1;

export function CalcButton({
  label,
  ariaLabel,
  variant = 'digit',
  isActive = false,
  isKeyboardFocused = false,
  isFinePointer = true,
  className = '',
  onPress,
}: CalcButtonProps) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLButtonElement>) => {
      if (!isFinePointer || !btnRef.current) return;
      const rect = btnRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      btnRef.current.style.setProperty('--bx', `${x.toFixed(1)}px`);
      btnRef.current.style.setProperty('--by', `${y.toFixed(1)}px`);
    },
    [isFinePointer],
  );

  const handlePointerDown = useCallback(
    (e: PointerEvent<HTMLButtonElement>) => {
      if (prefersReducedMotion || !btnRef.current) return;
      const rect = btnRef.current.getBoundingClientRect();
      const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
      const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
      const id = ++rippleSeq;
      setRipples((prev) => [...prev.slice(-2), { id, x, y }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 460);
    },
    [prefersReducedMotion],
  );

  const handleClick = useCallback(() => {
    const rect = btnRef.current?.getBoundingClientRect();
    onPress(rect);
  }, [onPress]);

  const variantClasses: Record<ButtonVariant, string> = {
    digit:
      'bg-gradient-to-b from-[#111b36]/90 to-[#0a1124]/95 text-slate-100 border-blue-400/15 hover:border-cyan-400/45 hover:from-[#162447]/95 hover:to-[#0d1730]/95 shadow-[inset_0_1px_0_rgba(148,163,184,0.12),0_4px_14px_rgba(2,6,23,0.45)]',
    operator: isActive
      ? 'bg-gradient-to-b from-cyan-500/30 to-blue-600/35 text-cyan-200 border-cyan-400/75 shadow-[0_0_20px_rgba(34,211,238,0.28),inset_0_1px_0_rgba(165,243,252,0.35)]'
      : 'bg-gradient-to-b from-[#132245]/95 to-[#0c1733]/95 text-cyan-300 border-cyan-400/20 hover:border-cyan-300/55 hover:text-cyan-200 hover:from-[#182d5c]/95 hover:to-[#102046]/95 shadow-[inset_0_1px_0_rgba(56,189,248,0.18),0_4px_14px_rgba(2,6,23,0.45)]',
    utility:
      'bg-gradient-to-b from-[#141f3a]/90 to-[#0d152a]/95 text-sky-200/90 border-sky-400/15 hover:border-sky-300/45 hover:text-white hover:from-[#1b294c]/95 hover:to-[#111c38]/95 shadow-[inset_0_1px_0_rgba(148,163,184,0.14),0_4px_14px_rgba(2,6,23,0.45)]',
    clear:
      'bg-gradient-to-b from-[#1d223f]/95 to-[#12172d]/95 text-indigo-200 border-indigo-400/25 hover:border-sky-300/60 hover:text-white hover:from-[#262d54]/95 hover:to-[#171e3a]/95 shadow-[inset_0_1px_0_rgba(165,180,252,0.16),0_4px_14px_rgba(2,6,23,0.45)]',
    equals:
      'bg-gradient-to-br from-blue-600 via-cyan-500 to-sky-400 text-slate-950 font-semibold border-cyan-300/60 hover:border-cyan-200/90 hover:brightness-110 shadow-[0_0_24px_rgba(6,182,212,0.38),0_6px_18px_rgba(37,99,235,0.35),inset_0_1px_0_rgba(255,255,255,0.45)]',
  };

  const localizedGlowColor =
    variant === 'equals'
      ? 'rgba(224, 242, 254, 0.38)'
      : variant === 'clear'
        ? 'rgba(129, 140, 248, 0.25)'
        : variant === 'operator'
          ? 'rgba(34, 211, 238, 0.28)'
          : 'rgba(56, 189, 248, 0.22)';

  return (
    <motion.button
      ref={btnRef}
      type="button"
      aria-label={ariaLabel}
      aria-pressed={variant === 'operator' ? isActive : undefined}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      animate={
        isKeyboardFocused && !prefersReducedMotion
          ? { scale: 1.03 }
          : { scale: 1 }
      }
      whileHover={
        isFinePointer && !prefersReducedMotion
          ? { scale: 1.025 }
          : undefined
      }
      whileTap={
        prefersReducedMotion
          ? undefined
          : {
              scale: 0.94,
              filter: variant === 'equals' ? 'brightness(1.16)' : 'brightness(1.12)',
            }
      }
      transition={{
        type: 'spring',
        stiffness: 540,
        damping: 32,
        mass: 0.58,
      }}
      className={`group relative flex h-14 sm:h-[62px] w-full select-none items-center justify-center overflow-hidden rounded-2xl border text-lg sm:text-xl font-medium tracking-tight transition-[border-color,background-color,box-shadow,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050914] cursor-pointer ${variantClasses[variant]} ${
        isKeyboardFocused
          ? 'ring-2 ring-cyan-300/90 border-cyan-300/80 shadow-[0_0_24px_rgba(34,211,238,0.35)]'
          : ''
      } ${className}`}
    >
      {/* Localized cursor-tracking inner light (fine pointer only) */}
      {isFinePointer && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
          style={{
            background: `radial-gradient(110px circle at var(--bx, 50%) var(--by, 50%), ${localizedGlowColor}, transparent 72%)`,
          }}
        />
      )}

      {/* Subtle top-edge specular highlight */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-cyan-200/25 to-transparent opacity-60 transition-opacity duration-200 group-hover:opacity-100"
      />

      {/* Active operator indicator */}
      {isActive && variant === 'operator' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-cyan-300/45"
        />
      )}

      {/* Subtle compositor-only press ripple */}
      {ripples.map((r) => (
        <motion.span
          key={r.id}
          aria-hidden="true"
          initial={{ scale: 0.15, opacity: 0.48 }}
          animate={{ scale: 2.3, opacity: 0 }}
          transition={{ duration: 0.44, ease: [0.16, 1, 0.3, 1] }}
          style={{
            left: r.x,
            top: r.y,
            width: 68,
            height: 68,
            marginLeft: -34,
            marginTop: -34,
          }}
          className={`pointer-events-none absolute rounded-full ${
            variant === 'equals' ? 'bg-white/45' : 'bg-cyan-300/35'
          }`}
        />
      ))}

      {/* Keycap glyph */}
      <span className="relative z-10 flex items-center justify-center font-sans leading-none">
        {label}
      </span>
    </motion.button>
  );
}
