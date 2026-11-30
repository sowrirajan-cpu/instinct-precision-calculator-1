export type TokenKind = 'digit' | 'decimal' | 'operator' | 'percent' | 'negate';

export interface ExprToken {
  id: string;
  char: string;
  raw: string;
  kind: TokenKind;
}

export type EvalResult =
  | {
      ok: true;
      value: number;
      formatted: string;
    }
  | {
      ok: false;
      code: 'DIV_ZERO' | 'SYNTAX' | 'OVERFLOW' | 'EMPTY';
      message: string;
    };

let tokenSeq = 1;

export function nextTokenId(prefix = 'tok'): string {
  tokenSeq += 1;
  return `${prefix}-${tokenSeq}`;
}

const OPERATOR_DISPLAY_MAP: Record<string, string> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
};

export function makeToken(raw: string, kind: TokenKind): ExprToken {
  let char = raw;
  if (kind === 'operator') {
    char = OPERATOR_DISPLAY_MAP[raw] ?? raw;
  } else if (kind === 'negate') {
    char = '−';
  }
  return {
    id: nextTokenId(kind),
    char,
    raw,
    kind,
  };
}

export function createTokensFromString(str: string): ExprToken[] {
  const tokens: ExprToken[] = [];
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch >= '0' && ch <= '9') {
      tokens.push(makeToken(ch, 'digit'));
    } else if (ch === '.') {
      tokens.push(makeToken('.', 'decimal'));
    } else if (ch === '-') {
      // Leading '-' or '-' right after operator/exponent
      if (i === 0) {
        tokens.push(makeToken('-', 'negate'));
      } else {
        tokens.push(makeToken('-', 'operator'));
      }
    } else if (ch === '+' || ch === '*' || ch === '/') {
      tokens.push(makeToken(ch, 'operator'));
    } else if (ch === '%') {
      tokens.push(makeToken('%', 'percent'));
    } else if (ch === 'e' || ch === 'E') {
      // Scientific notation from formatted result: store as readable characters
      tokens.push({
        id: nextTokenId('sci'),
        char: 'e',
        raw: 'e',
        kind: 'digit',
      });
      if (str[i + 1] === '+' || str[i + 1] === '-') {
        const sign = str[i + 1];
        tokens.push({
          id: nextTokenId('sci'),
          char: sign,
          raw: sign,
          kind: 'digit',
        });
        i += 1;
      }
    }
  }
  return tokens;
}

export function getLastOperatorIndex(tokens: ExprToken[]): number {
  for (let i = tokens.length - 1; i >= 0; i--) {
    if (tokens[i].kind === 'operator') {
      return i;
    }
  }
  return -1;
}

export function getActiveOperandTokens(tokens: ExprToken[]): ExprToken[] {
  const lastOpIdx = getLastOperatorIndex(tokens);
  return tokens.slice(lastOpIdx + 1);
}

export function getActiveBinaryOperator(tokens: ExprToken[]): string | null {
  if (tokens.length === 0) return null;
  const last = tokens[tokens.length - 1];
  return last.kind === 'operator' ? last.raw : null;
}

export function tokensToRawExpression(tokens: ExprToken[]): string {
  return tokens.map((t) => t.raw).join('');
}

export function tokensToDisplayString(tokens: ExprToken[]): string {
  return tokens
    .map((t) => (t.kind === 'operator' ? ` ${t.char} ` : t.char))
    .join('')
    .trim();
}

export function stabilizeFloat(num: number): number {
  if (!Number.isFinite(num)) return num;
  if (Object.is(num, -0) || Math.abs(num) < 1e-14) return 0;
  // Eliminate binary floating-point noise like 0.1 + 0.2 = 0.30000000000000004
  const rounded = Number(num.toPrecision(12));
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatNumber(num: number): string {
  if (!Number.isFinite(num)) return 'Error';
  const clean = stabilizeFloat(num);
  if (clean === 0) return '0';

  const abs = Math.abs(clean);
  if (abs >= 1e12 || (abs > 0 && abs < 1e-8)) {
    const exp = clean.toExponential(6);
    return exp.replace(/(\.\d*?[1-9])0+e/, '$1e').replace(/\.0+e/, 'e');
  }

  // Use string representation of 12-sig-fig stabilized float
  const str = String(clean);
  if (str.length <= 15) return str;
  return Number(clean.toPrecision(10)).toString();
}

// --- Safe Recursive-Descent Mathematical Parser (Zero eval) ---

type LexToken =
  | { type: 'num'; value: number }
  | { type: 'op'; op: '+' | '-' | '*' | '/' | '%' }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenizeRaw(expr: string): LexToken[] | null {
  const out: LexToken[] = [];
  let i = 0;
  const n = expr.length;

  while (i < n) {
    const ch = expr[i];
    if (ch === ' ' || ch === '\t') {
      i += 1;
      continue;
    }

    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (i < n && ((expr[i] >= '0' && expr[i] <= '9') || expr[i] === '.')) {
        if (expr[i] === '.') {
          dotCount += 1;
          if (dotCount > 1) return null;
        }
        numStr += expr[i];
        i += 1;
      }
      // Support scientific notation e.g. 1.25e+15 or 3e-9
      if (i < n && (expr[i] === 'e' || expr[i] === 'E')) {
        numStr += expr[i];
        i += 1;
        if (i < n && (expr[i] === '+' || expr[i] === '-')) {
          numStr += expr[i];
          i += 1;
        }
        let expDigits = 0;
        while (i < n && expr[i] >= '0' && expr[i] <= '9') {
          numStr += expr[i];
          i += 1;
          expDigits += 1;
        }
        if (expDigits === 0) return null;
      }

      if (numStr === '.') return null;
      const val = Number(numStr);
      if (Number.isNaN(val)) return null;
      out.push({ type: 'num', value: val });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%') {
      out.push({ type: 'op', op: ch });
      i += 1;
      continue;
    }

    if (ch === '(') {
      out.push({ type: 'lparen' });
      i += 1;
      continue;
    }

    if (ch === ')') {
      out.push({ type: 'rparen' });
      i += 1;
      continue;
    }

    return null;
  }

  return out;
}

class DivisionByZeroError extends Error {}
class OverflowError extends Error {}
class SyntaxErrorCalc extends Error {}

export function evaluateRawExpression(raw: string): EvalResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, code: 'EMPTY', message: 'Empty expression' };
  }

  // Strip trailing binary operator if user hits '=' right after an operator
  const sanitized = trimmed.replace(/[+\-*/]+$/, '');
  if (!sanitized) {
    return { ok: false, code: 'EMPTY', message: 'Empty expression' };
  }

  const lexed = tokenizeRaw(sanitized);
  if (!lexed || lexed.length === 0) {
    return { ok: false, code: 'SYNTAX', message: 'Invalid expression' };
  }

  let pos = 0;

  const peek = (): LexToken | undefined => lexed[pos];
  const consume = (): LexToken => lexed[pos++];

  function parseExpression(): number {
    let left = parseTerm();
    while (true) {
      const tok = peek();
      if (tok && tok.type === 'op' && (tok.op === '+' || tok.op === '-')) {
        consume();
        const right = parseTerm();
        left = tok.op === '+' ? left + right : left - right;
        if (!Number.isFinite(left)) throw new OverflowError();
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseUnary();
    while (true) {
      const tok = peek();
      if (tok && tok.type === 'op' && (tok.op === '*' || tok.op === '/')) {
        consume();
        const right = parseUnary();
        if (tok.op === '*') {
          left = left * right;
        } else {
          if (right === 0) throw new DivisionByZeroError();
          left = left / right;
        }
        if (!Number.isFinite(left)) throw new OverflowError();
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): number {
    const tok = peek();
    if (tok && tok.type === 'op' && (tok.op === '-' || tok.op === '+')) {
      consume();
      const val = parseUnary();
      return tok.op === '-' ? -val : val;
    }
    return parsePostfix();
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (true) {
      const tok = peek();
      if (tok && tok.type === 'op' && tok.op === '%') {
        consume();
        val = val / 100;
      } else {
        break;
      }
    }
    return val;
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new SyntaxErrorCalc();

    if (tok.type === 'num') {
      consume();
      return tok.value;
    }

    if (tok.type === 'lparen') {
      consume();
      const inner = parseExpression();
      const close = peek();
      if (!close || close.type !== 'rparen') throw new SyntaxErrorCalc();
      consume();
      return inner;
    }

    throw new SyntaxErrorCalc();
  }

  try {
    const result = parseExpression();
    if (pos !== lexed.length) {
      return { ok: false, code: 'SYNTAX', message: 'Invalid expression' };
    }
    if (!Number.isFinite(result)) {
      return { ok: false, code: 'OVERFLOW', message: 'Result out of range' };
    }
    const clean = stabilizeFloat(result);
    return {
      ok: true,
      value: clean,
      formatted: formatNumber(clean),
    };
  } catch (err) {
    if (err instanceof DivisionByZeroError) {
      return { ok: false, code: 'DIV_ZERO', message: 'Cannot divide by 0' };
    }
    if (err instanceof OverflowError) {
      return { ok: false, code: 'OVERFLOW', message: 'Result out of range' };
    }
    return { ok: false, code: 'SYNTAX', message: 'Invalid expression' };
  }
}
