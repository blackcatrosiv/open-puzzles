const TILE_COUNT = 4;
const GEN_CAP = 10000;
const PICK_FROM = 40;
const MAX_COMPONENT = 1000000n;

const abs = (n) => n < 0n ? -n : n;
function gcd(a, b) {
  a = abs(a); b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1n;
}
export function rational(n, d = 1n) {
  n = BigInt(n); d = BigInt(d);
  if (!d) throw new RangeError("A fraction cannot have a zero denominator");
  if (d < 0n) { n = -n; d = -d; }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}
const keyOf = ({ n, d }) => `${n}/${d}`;
const add = (a, b) => rational(a.n * b.d + b.n * a.d, a.d * b.d);
const subtract = (a, b) => rational(a.n * b.d - b.n * a.d, a.d * b.d);
const multiply = (a, b) => rational(a.n * b.n, a.d * b.d);
const divide = (a, b) => rational(a.n * b.d, a.d * b.n);
const compare = (a, b) => {
  const d = a.n * b.d - b.n * a.d;
  return d < 0n ? -1 : d > 0n ? 1 : 0;
};
const toNumber = (a) => Number(a.n) / Number(a.d);
const whole = (a) => a.d === 1n;

function bounded(value) {
  return value.n > 0n && value.n <= BigInt(GEN_CAP) * value.d
    && abs(value.n) <= MAX_COMPONENT && value.d <= MAX_COMPONENT;
}

function integerRoot(n) {
  if (n < 0n) return null;
  if (n < 2n) return n;
  let x = n, y = (x + 1n) >> 1n;
  while (y < x) { x = y; y = (x + n / x) >> 1n; }
  return x * x === n ? x : null;
}

function unaryResult(value, op) {
  if (op === "sqrt") {
    const n = integerRoot(value.n), d = integerRoot(value.d);
    return n === null || d === null ? null : rational(n, d);
  }
  if (op === "ceil") return rational((value.n + value.d - 1n) / value.d);
  if (op === "floor") return rational(value.n / value.d);
  if (op === "fact" && whole(value) && value.n <= 7n) {
    let result = 1n;
    for (let i = 2n; i <= value.n; i++) result *= i;
    return rational(result);
  }
  return null;
}

function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatRational(value) {
  if (value.d === 1n) return String(value.n);
  let d = value.d, twos = 0, fives = 0;
  while (d % 2n === 0n) { d /= 2n; twos++; }
  while (d % 5n === 0n) { d /= 5n; fives++; }
  if (d === 1n) {
    const places = Math.max(twos, fives);
    const scaled = value.n * (10n ** BigInt(places)) / value.d;
    const digits = String(abs(scaled)).padStart(places + 1, "0");
    const wholePart = digits.slice(0, -places) || "0";
    const decimalPart = digits.slice(-places).replace(/0+$/, "");
    return `${scaled < 0n ? "−" : ""}${wholePart}${decimalPart ? `.${decimalPart}` : ""}`;
  }
  return `${value.n}/${value.d}`;
}

function recipeText(rec) {
  if (rec.type === "n") return formatRational(rec.value);
  if (rec.type === "u") {
    const arg = recipeText(rec.arg);
    if (rec.op === "sqrt") return `√(${arg})`;
    if (rec.op === "fact") return `(${arg})!`;
    return `${rec.op}(${arg})`;
  }
  return `(${recipeText(rec.left)} ${rec.op} ${recipeText(rec.right)})`;
}

function recipeTokens(rec) {
  if (rec.type === "n") return [{ t: "n", i: rec.index }];
  if (rec.type === "u") {
    if (rec.op === "fact") return [...recipeTokens(rec.arg), { t: "un", v: rec.op }];
    return [{ t: "fn", v: rec.op }, { t: "lp" }, ...recipeTokens(rec.arg), { t: "rp" }];
  }
  return [
    { t: "lp" }, ...recipeTokens(rec.left), { t: "op", v: rec.op },
    ...recipeTokens(rec.right), { t: "rp" },
  ];
}

export function generateAdvancedPuzzle(dateStr) {
  const rand = mulberry32(xmur3("operand:" + dateStr)());
  const numbers = [];
  while (numbers.length < TILE_COUNT) {
    const avail = [];
    for (let n = 2; n <= 12; n++) {
      if (n <= 6 || numbers.filter((x) => x === n).length < 2) avail.push(n);
    }
    numbers.push(rational(avail[Math.floor(rand() * avail.length)]));
  }

  if (rand() < 0.45) {
    const index = Math.floor(rand() * TILE_COUNT);
    const offset = rand() < 0.5 ? 1n : -1n;
    numbers[index] = rational(numbers[index].n * 4n + offset, 4n);
  }
  numbers.sort(compare);

  const full = (1 << TILE_COUNT) - 1;
  const ways = Array.from({ length: full + 1 }, () => new Map());
  numbers.forEach((value, i) => {
    ways[1 << i].set(keyOf(value), {
      value, count: 1, rec: { type: "n", index: i, value },
    });
  });
  const bitCount = (mask) => { let count = 0; for (; mask; mask >>= 1) count += mask & 1; return count; };
  const masks = Array.from({ length: full }, (_, i) => i + 1).sort((a, b) => bitCount(a) - bitCount(b));
  const addValue = (map, value, count, rec) => {
    if (!bounded(value)) return;
    const key = keyOf(value), previous = map.get(key);
    if (previous) previous.count = Math.min(1e15, previous.count + count);
    else map.set(key, { value, count, rec });
  };
  const closeUnary = (map) => {
    const queue = [...map.values()];
    const visited = new Set(queue.map((entry) => keyOf(entry.value)));
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];
      for (const op of ["sqrt", "fact", "ceil", "floor"]) {
        const value = unaryResult(current.value, op);
        if (!value || !bounded(value)) continue;
        const key = keyOf(value);
        if (visited.has(key)) continue;
        visited.add(key);
        const rec = { type: "u", op, arg: current.rec };
        map.set(key, { value, count: current.count, rec });
        queue.push(map.get(key));
      }
    }
  };

  for (const mask of masks) {
    if (bitCount(mask) > 1) {
      const map = ways[mask];
      for (let a = (mask - 1) & mask; a > 0; a = (a - 1) & mask) {
        const b = mask ^ a;
        if (a >= b) continue;
        for (const left of ways[a].values()) for (const right of ways[b].values()) {
          const x = left.value, y = right.value, count = left.count * right.count;
          const binary = (value, op, l = left, r = right) => addValue(map, value, count, {
            type: "b", op, left: l.rec, right: r.rec,
          });
          binary(add(x, y), "+");
          if (compare(x, rational(1)) > 0 && compare(y, rational(1)) > 0) binary(multiply(x, y), "*");
          if (compare(x, y) > 0) binary(subtract(x, y), "-");
          else if (compare(y, x) > 0) binary(subtract(y, x), "-", right, left);
          if (y.n !== 0n) binary(divide(x, y), "/");
          if (x.n !== 0n) binary(divide(y, x), "/", right, left);
          if (whole(y) && y.n >= 2n && y.n <= 4n) {
            binary(rational(x.n ** y.n, x.d ** y.n), "^");
          }
          if (whole(x) && x.n >= 2n && x.n <= 4n) {
            binary(rational(y.n ** x.n, y.d ** x.n), "^", right, left);
          }
        }
      }
    }
    closeUnary(ways[mask]);
  }

  let candidates = [...ways[full].values()].filter(({ value }) => compare(value, rational(499)) <= 0);
  if (!candidates.length) candidates = [...ways[full].values()];
  candidates.sort((a, b) => a.count - b.count || compare(a.value, b.value));
  const pool = candidates.slice(0, PICK_FROM);
  if (!pool.length) throw new Error(`Could not generate an Advanced Operdle puzzle for ${dateStr}`);
  const chosen = pool[Math.floor(rand() * pool.length)];
  const solutionTokens = recipeTokens(chosen.rec);
  if (compare(evaluateAdvanced(solutionTokens, numbers), chosen.value) !== 0) {
    throw new Error(`Generated solution does not reach its target for ${dateStr}`);
  }
  return {
    numbers,
    target: chosen.value,
    solution: recipeText(chosen.rec),
    solutionTokens,
    solutionCount: chosen.count,
  };
}

export class RuleError extends Error {}

export function evaluateAdvanced(tokens, numbers) {
  let pos = 0;
  const peek = () => tokens[pos];
  const positive = (value) => {
    if (value.n <= 0n) throw new RuleError("Every step must stay positive");
    return value;
  };
  const parseExpression = () => {
    let value = parseTerm();
    while (peek() && peek().t === "op" && (peek().v === "+" || peek().v === "-")) {
      const op = tokens[pos++].v, right = parseTerm();
      value = positive(op === "+" ? add(value, right) : subtract(value, right));
    }
    return value;
  };
  const parseTerm = () => {
    let value = parsePower();
    while (peek() && peek().t === "op" && ["*", "/"].includes(peek().v)) {
      const op = tokens[pos++].v, right = parsePower();
      if (op === "/" && right.n === 0n) throw new RuleError("Can't divide by zero");
      value = positive(op === "*" ? multiply(value, right) : divide(value, right));
    }
    return value;
  };
  const parsePower = () => {
    const base = parseFactor();
    if (peek() && peek().t === "op" && peek().v === "^") {
      pos++;
      const exponent = parsePower();
      if (!whole(exponent) || exponent.n < 2n || exponent.n > 4n) {
        throw new RuleError("Exponents must be whole numbers from 2 to 4");
      }
      return positive(rational(base.n ** exponent.n, base.d ** exponent.n));
    }
    return base;
  };
  const parseFactor = () => {
    const token = tokens[pos++];
    let value;
    if (!token) throw new RuleError("Finish the expression");
    if (token.t === "n") {
      if (!numbers[token.i]) throw new RuleError("That number tile is unavailable");
      value = numbers[token.i];
    } else if (token.t === "lp") {
      value = parseExpression();
      const close = tokens[pos++];
      if (!close || close.t !== "rp") throw new RuleError("Close your brackets");
    } else if (token.t === "fn") {
      if (!tokens[pos] || tokens[pos++].t !== "lp") throw new RuleError("Open the function parentheses");
      value = parseExpression();
      const close = tokens[pos++];
      if (!close || close.t !== "rp") throw new RuleError("Close the function parentheses");
      const result = unaryResult(value, token.v);
      if (!result) {
        if (token.v === "sqrt") throw new RuleError("Square roots must be exact");
        throw new RuleError("Unknown advanced operation");
      }
      value = positive(result);
    } else {
      throw new RuleError("That expression doesn't parse");
    }
    while (peek() && peek().t === "un") {
      const op = tokens[pos++].v;
      if (op === "sqrt") {
        const result = unaryResult(value, "sqrt");
        if (!result) throw new RuleError("Square roots must be exact");
        value = result;
      } else if (op === "fact") {
        if (!whole(value) || value.n < 1n || value.n > 7n) {
          throw new RuleError("Factorials need a whole number from 1 to 7");
        }
        value = unaryResult(value, "fact");
      } else if (op === "ceil" || op === "floor") {
        value = unaryResult(value, op);
      } else {
        throw new RuleError("Unknown advanced operation");
      }
      value = positive(value);
    }
    return value;
  };
  const value = parseExpression();
  if (pos < tokens.length) throw new RuleError("That expression doesn't parse");
  return value;
}

export function formatAdvancedValue(value) {
  return formatRational(value);
}
export function advancedNumber(value) {
  return toNumber(value);
}
export function compareAdvancedValues(a, b) {
  return compare(a, b);
}
