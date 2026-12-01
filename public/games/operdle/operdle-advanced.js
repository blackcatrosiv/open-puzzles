import { confetti } from "./operdle.js";
import {
  compareAdvancedValues, evaluateAdvanced, formatAdvancedValue,
  generateAdvancedPuzzle,
} from "./operdle-advanced-engine.js";
import { expressionHints } from "./hints.js";

(() => {
  "use strict";
  const TILE_COUNT = 4, MAX_ROWS = 6, STORE = "operand-advanced:v1:";
  const TODAY = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();
  const PUZZLE_NO = Math.max(1, Math.round((Date.parse(`${TODAY}T00:00:00Z`) - Date.parse("2026-10-24T00:00:00Z")) / 86400000) + 1);
  const P = generateAdvancedPuzzle(TODAY);
  const HINTS = expressionHints(P.solution);
  const $ = (id) => document.getElementById(id);
  const opDisplay = { "+": "+", "-": "−", "*": "×", "/": "÷", "^": "^" };
  const functionDisplay = { sqrt: "√", ceil: "ceil", floor: "floor" };
  const badgeLabels = {
    "^": "POWER PLAY", sqrt: "ROOTED", fact: "FACTORIAL FLAIR",
    ceil: "CEILING SHOT", floor: "FLOOR IT", fraction: "FRACTION MAGIC",
  };
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(STORE + key) || "null") || fallback; }
    catch { return fallback; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(STORE + key, JSON.stringify(value)); } catch {}
  };
  const defaultStats = () => ({ played: 0, wins: 0, streak: 0, maxStreak: 0, lastWin: null, dist: Array(MAX_ROWS).fill(0) });
  const game = read("game:" + TODAY, null) || { attempts: [], status: "playing", counted: false, discoveries: [] };
  const stats = read("stats", defaultStats());
  let tokens = [], lastAddedRow = -1, toastTimer = null, countdownTimer = null, digitBuffer = "", digitTimer = null, functionBuffer = "";
  const dateShift = (days) => {
    const d = new Date(`${TODAY}T12:00:00`);
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const same = (a, b) => compareAdvancedValues(a, b) === 0;
  const shown = (value) => formatAdvancedValue(value);
  let hintLevel = read("hints:" + TODAY, 0);
  $("advancedApp").innerHTML = [
    '<header class="top"><button class="icon-btn" id="advHelpBtn" aria-label="How to play Advanced Operdle">?</button>',
    '<div class="brand"><span class="logo"><span class="logo-mark" aria-hidden="true"></span>Operdle Advanced</span><span class="meta" id="advMeta"></span></div>',
    '<button class="icon-btn" id="advStatsBtn" aria-label="Advanced statistics">↗</button></header>',
    '<section class="target-card" aria-label="Advanced target"><div><div class="target-label">Today’s advanced target</div><div class="target" id="advTarget"></div></div>',
    '<div class="target-side"><div class="pips" id="advPips" aria-hidden="true"></div><div class="tries-left" id="advTries"></div></div></section>',
    '<section class="history" id="advHistory" aria-label="Advanced attempts" aria-live="polite"></section>',
    '<section class="builder" id="advBuilder" aria-label="Advanced expression builder"><div class="formula" id="advFormula">',
    '<div class="formula-tokens" id="advFormulaTokens"></div><div class="formula-status" id="advFormulaStatus"></div></div>',
    '<div class="puzzle-hints" id="advPuzzleHints"><button class="btn ghost" id="advHintBtn" type="button">Get a hint</button>',
    '<p class="puzzle-hint-text" id="advHintText" role="status" aria-live="polite"></p></div>',
    '<div class="numbers" id="advNumbers"></div><div class="advanced-ops" id="advOps"></div>',
    '<p class="advanced-note">√, ceil, and floor open a function. Build its contents, then close the parentheses. ! applies to the previous value.</p><div class="advanced-discoveries" id="advDiscoveries" aria-label="Techniques discovered"></div>',
    '<div class="actions"><button class="btn ghost" id="advUndo">Undo</button><button class="btn ghost" id="advClear">Clear</button><button class="btn primary" id="advSubmit">Submit</button></div>',
    '<div class="kbd-hint">Keyboard: tile values, + − * / ^, parentheses, sqrt, !, ceil, floor · Backspace undo · Esc clear · Enter submit</div></section>',
    '<section class="finished hidden" id="advFinished"><h2 id="advFinishedTitle"></h2><p id="advFinishedSub"></p><button class="btn primary" id="advResultsBtn">View results &amp; share</button></section>',
    '<div class="backdrop hidden" id="advHelp" role="dialog" aria-modal="true" aria-labelledby="advHelpTitle"><div class="modal">',
    '<button class="close-x" data-adv-close aria-label="Close">✕</button><h2 id="advHelpTitle">How to play Advanced</h2>',
    '<p>Build a positive expression that hits the target using every tile exactly once. You get six tries; the daily puzzle is seeded just like Operdle and picks a target from the rarest reachable results.</p>',
    '<ul><li>Use <b>+ − × ÷</b>, exponent <b>^</b>, and brackets.</li><li><b>√( )</b>, <b>ceil( )</b>, and <b>floor( )</b> open functions around an expression. <b>!</b> applies to the value immediately before it.</li>',
    '<li>Every intermediate result must stay positive. Division may produce fractions; square roots must be exact. Exponents are whole numbers 2–4 and factorials are whole numbers 1–7.</li>',
    '<li>Some days include a quarter-step tile. Fractions stay exact, so a displayed fraction is not rounded.</li></ul>',
    '<p>Each new technique you submit sparks a badge. Stack techniques in a winning expression for an extra-satisfying <b>Eureka</b>.</p><button class="btn primary" data-adv-close style="width:100%">Let’s play</button></div></div>',
    '<div class="backdrop hidden" id="advResults" role="dialog" aria-modal="true" aria-labelledby="advResultsTitle"><div class="modal">',
    '<button class="close-x" data-adv-close aria-label="Close">✕</button><div id="advResultBlock"><div class="result-emoji" id="advEmoji"></div>',
    '<h2 id="advResultsTitle"></h2><p class="result-sub" id="advResultSub"></p><div class="advanced-discoveries" id="advResultBadges"></div>',
    '<div class="advanced-solution" id="advSolution"></div><h3>Your result</h3><pre class="share-preview advanced-share" id="advShare"></pre></div>',
    '<h3>Advanced statistics</h3><div class="advanced-stats" id="advStats"></div><h3>Solved in</h3><div class="dist" id="advDist"></div>',
    '<div class="modal-footer"><div class="countdown"><span>Next puzzle</span><b id="advCountdown">--:--:--</b></div><button class="btn primary" id="advCopy">Copy Results</button></div></div></div>',
    '<div class="toast" id="advToast" role="status"></div>',
  ].join("");

  function builderState() {
    let depth = 0;
    for (const token of tokens) { if (token.t === "lp") depth++; else if (token.t === "rp") depth--; }
    const last = tokens[tokens.length - 1];
    const afterValue = !!last && (last.t === "n" || last.t === "rp" || last.t === "un");
    const used = new Set(tokens.filter((token) => token.t === "n").map((token) => token.i));
    const left = TILE_COUNT - used.size;
    const playing = game.status === "playing";
    return {
      depth, used, left,
      canNum: playing && !afterValue,
      canOp: playing && afterValue,
      canUnary: playing && afterValue,
      canFunction: playing && !afterValue,
      canLp: playing && !afterValue,
      canRp: playing && afterValue && depth > 0,
      complete: tokens.length > 0 && afterValue && depth === 0 && left === 0,
    };
  }

  function exprHTML(list) {
    return list.map((token) => {
      if (token.t === "n") return `<span class="chip">${shown(P.numbers[token.i])}</span>`;
      if (token.t === "op") return `<span class="sym">${opDisplay[token.v]}</span>`;
      if (token.t === "fn") return `<span class="sym">${functionDisplay[token.v]}</span>`;
      if (token.t === "un") return `<span class="sym">${token.v === "sqrt" ? "√" : token.v === "fact" ? "!" : token.v}</span>`;
      return `<span class="sym paren">${token.t === "lp" ? "(" : ")"}</span>`;
    }).join("");
  }

  function activeBadges(list, value) {
    const found = new Set();
    for (const token of list) {
      if (token.t === "un") found.add(token.v);
      if (token.t === "op" && token.v === "^") found.add("^");
    }
    if (P.numbers.some((n) => n.d !== 1n) || value.d !== 1n) found.add("fraction");
    return [...found].map((id) => ({ id, label: badgeLabels[id] }));
  }

  function renderStatic() {
    const day = new Date(`${TODAY}T12:00:00`);
    $("advMeta").textContent = `#${PUZZLE_NO} · ${day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}`;
    $("advTarget").textContent = shown(P.target);
    $("advNumbers").innerHTML = P.numbers.map((number, i) =>
      `<button class="tile" data-i="${i}" aria-label="Number ${shown(number)}">${shown(number)}</button>`).join("");
    const definitions = [
      ["+", "op", "+"], ["-", "op", "-"], ["*", "op", "*"], ["/", "op", "/"], ["^", "op", "^"],
      ["(", "lp", ""], [")", "rp", ""], ["√", "fn", "sqrt"], ["!", "un", "fact"],
      ["ceil", "fn", "ceil"], ["floor", "fn", "floor"],
    ];
    $("advOps").innerHTML = definitions.map(([label, type, value]) =>
      `<button class="op${type === "un" ? " advanced-unary" : type === "lp" || type === "rp" ? " paren" : ""}" data-t="${type}" data-v="${value}" aria-label="${label}">${label}</button>`).join("");
  }

  function renderHistory() {
    const rows = [];
    for (let row = 0; row < MAX_ROWS; row++) {
      const attempt = game.attempts[row];
      if (attempt) {
        const badge = attempt.kind === "exact" ? "🎯 Exact" : "✖ Not exact";
        rows.push(`<div class="row ${attempt.kind === "exact" ? "exact" : "miss"}${row === lastAddedRow ? " enter" : ""}"><span class="row-n">${row + 1}</span><span class="row-expr">${exprHTML(attempt.tokens)}</span><span class="row-right"><span class="row-val">${attempt.valueText}</span><span class="badge">${badge}</span></span></div>`);
      } else {
        const active = game.status === "playing" && row === game.attempts.length;
        rows.push(`<div class="row empty${active ? " active" : ""}"><span class="row-n">${row + 1}</span><span class="row-hint">${active ? "Your next try" : ""}</span><span></span></div>`);
      }
    }
    $("advHistory").innerHTML = rows.join("");
    lastAddedRow = -1;
    $("advPips").innerHTML = game.attempts.map((attempt) => `<span class="pip ${attempt.kind}"></span>`).join("")
      + Array.from({ length: MAX_ROWS - game.attempts.length }, (_, i) => `<span class="pip ${game.status === "playing" && i === 0 ? "current" : ""}"></span>`).join("");
    $("advTries").innerHTML = game.status === "won" ? "Solved!" : game.status === "lost" ? "Out of tries" : `<b>${MAX_ROWS - game.attempts.length}</b> tries left`;
  }

  function renderBuilder() {
    const state = builderState();
    const order = tokens.filter((token) => token.t === "n").map((token) => token.i);
    document.querySelectorAll("#advancedApp .tile").forEach((el) => {
      const i = Number(el.dataset.i), used = state.used.has(i);
      el.classList.toggle("used", used);
      el.disabled = used || !state.canNum;
      el.innerHTML = `${shown(P.numbers[i])}${used ? `<span class="order">${order.indexOf(i) + 1}</span>` : ""}`;
    });
    document.querySelectorAll("#advOps .op").forEach((el) => {
      const type = el.dataset.t;
      el.disabled = type === "op" ? !state.canOp : type === "un" ? !state.canUnary : type === "fn" ? !state.canFunction : type === "lp" ? !state.canLp : !state.canRp;
    });
    $("advFormulaTokens").innerHTML = tokens.length ? exprHTML(tokens) + '<span class="caret"></span>'
      : '<span class="placeholder">Use powers, roots, factorials &amp; rounding to crack it</span><span class="caret"></span>';
    let status = "", cls = "";
    if (state.complete) {
      try { evaluateAdvanced(tokens, P.numbers); status = "✓ Valid. Submit when you’re ready."; cls = "ready"; }
      catch (error) { status = error.message; cls = "error"; }
    } else if (tokens.length) {
      const details = [];
      if (state.left) details.push(`${state.left} tile${state.left > 1 ? "s" : ""} left`);
      if (state.depth) details.push(`${state.depth} open bracket${state.depth > 1 ? "s" : ""}`);
      status = details.join(" · ") || "Keep going…";
    } else status = "Use every tile. Only an exact match solves the puzzle.";
    $("advFormula").classList.toggle("ready", cls === "ready");
    $("advFormula").classList.toggle("error", cls === "error");
    $("advFormulaStatus").textContent = status;
    $("advUndo").disabled = !tokens.length || game.status !== "playing";
    $("advClear").disabled = !tokens.length || game.status !== "playing";
    $("advSubmit").disabled = game.status !== "playing" || cls !== "ready";
    $("advHintBtn").disabled = hintLevel >= HINTS.length || game.status !== "playing";
    $("advHintBtn").textContent = hintLevel >= HINTS.length ? "All hints revealed" : hintLevel ? "Reveal next hint" : "Get a hint";
    $("advHintText").textContent = hintLevel ? HINTS[hintLevel - 1] : "";
  }

  function renderEnd() {
    const over = game.status !== "playing";
    $("advBuilder").classList.toggle("hidden", over);
    $("advFinished").classList.toggle("hidden", !over);
    if (!over) return;
    $("advFinishedTitle").textContent = game.status === "won"
      ? `✨ Eureka! Solved in ${game.attempts.length}/${MAX_ROWS}`
      : "Out of tries";
    $("advFinishedSub").textContent = game.status === "won"
      ? `${game.discoveries.length ? "Your techniques sparked a solution." : "A clean arithmetic solve."} Come back tomorrow for a new puzzle.`
      : "None of your expressions matched exactly. A new puzzle arrives at midnight.";
  }

  function render() {
    renderHistory(); renderBuilder(); renderEnd();
    $("advDiscoveries").innerHTML = game.discoveries.map((badge) => `<span class="advanced-badge">${badge.label}</span>`).join("");
  }

  function push(token) {
    const state = builderState();
    const allowed = token.t === "n" ? state.canNum && !state.used.has(token.i)
      : token.t === "op" ? state.canOp : token.t === "un" ? state.canUnary : token.t === "fn" ? state.canFunction
        : token.t === "lp" ? state.canLp : state.canRp;
    if (!allowed) return;
    tokens.push(token);
    renderBuilder();
  }
  function toast(message) {
    $("advToast").textContent = message;
    $("advToast").classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $("advToast").classList.remove("show"), 2000);
  }
  function recordStats() {
    stats.played++;
    if (game.status === "won") {
      stats.wins++;
      stats.dist[game.attempts.length - 1]++;
      stats.streak = stats.lastWin === dateShift(-1) ? stats.streak + 1 : 1;
      stats.lastWin = TODAY;
      stats.maxStreak = Math.max(stats.maxStreak, stats.streak);
    } else stats.streak = 0;
    game.counted = true;
    write("stats", stats);
  }
  function submit() {
    if (game.status !== "playing") return;
    const state = builderState();
    if (!state.complete) return toast(`Use all four tiles${state.left ? ` (${state.left} left)` : ""}`);
    let value;
    try { value = evaluateAdvanced(tokens, P.numbers); }
    catch (error) { return toast(error.message); }
    const exact = same(value, P.target);
    const kind = exact ? "exact" : "miss";
    const newBadges = activeBadges(tokens, value).filter((badge) => !game.discoveries.some((known) => known.id === badge.id));
    game.discoveries.push(...newBadges);
    game.attempts.push({ tokens: tokens.slice(), valueText: shown(value), kind });
    lastAddedRow = game.attempts.length - 1;
    tokens = [];
    if (kind === "exact") game.status = "won";
    else if (game.attempts.length >= MAX_ROWS) game.status = "lost";
    if (game.status !== "playing" && !game.counted) recordStats();
    write("game:" + TODAY, game);
    render();
    if (game.status === "won") {
      confetti();
      toast(newBadges.length ? `Eureka! ${newBadges.map((badge) => badge.label).join(" · ")}` : "Bullseye!");
      setTimeout(openResults, 1000);
    } else if (game.status === "lost") setTimeout(openResults, 900);
    else toast(newBadges.length ? `Spark unlocked: ${newBadges.map((badge) => badge.label).join(" · ")}` : "Not exact—try another route.");
  }

  function shareText() {
    const score = game.status === "won" ? `${game.attempts.length}/${MAX_ROWS}` : `X/${MAX_ROWS}`;
    const lines = [`Operdle Advanced #${PUZZLE_NO} · ${TODAY}`, `✨ ${shown(P.target)} · ${score}`, ""];
    for (const attempt of game.attempts) {
      const square = attempt.kind === "exact" ? "🟩" : "🟦";
      lines.push(`${square.repeat(TILE_COUNT)} ${attempt.kind === "exact" ? "✨" : "✖"}`);
    }
    return lines.join("\n");
  }
  function openModal(id) {
    $(id).classList.remove("hidden");
    const button = $(id).querySelector(".btn.primary, .close-x");
    if (button) button.focus({ preventScroll: true });
  }
  function openResults() {
    const over = game.status !== "playing";
    $("advResultBlock").classList.toggle("hidden", !over);
    if (over) {
      const won = game.status === "won", n = game.attempts.length;
      $("advEmoji").textContent = won ? (n === 1 ? "🏆" : n <= 3 ? "✨" : "✅") : "🧠";
      $("advResultsTitle").textContent = won ? `Eureka in ${n}/${MAX_ROWS}!` : "Puzzle complete";
      $("advResultSub").textContent = won ? `You hit ${shown(P.target)} using ${game.discoveries.length} technique${game.discoveries.length === 1 ? "" : "s"}.`
        : "None of your guesses matched the target exactly.";
      $("advResultBadges").innerHTML = game.discoveries.map((badge) => `<span class="advanced-badge">${badge.label}</span>`).join("")
        || '<span class="advanced-badge">CLEAN SOLVE</span>';
      $("advSolution").innerHTML = `<b>One way to crack it</b>${P.solution} = ${shown(P.target)}`;
      $("advShare").textContent = shareText();
    } else {
      $("advResultBlock").classList.add("hidden");
    }
    const winPct = stats.played ? Math.round(stats.wins / stats.played * 100) : 0;
    $("advStats").innerHTML = [[stats.played, "Played"], [winPct + "%", "Win rate"], [stats.streak, "Streak"]]
      .map(([value, label]) => `<div><b>${value}</b><span>${label}</span></div>`).join("");
    const max = Math.max(1, ...stats.dist);
    $("advDist").innerHTML = stats.dist.map((count, i) => `<div class="dist-row"><span>${i + 1}</span><div class="dist-bar${game.status === "won" && game.attempts.length === i + 1 ? " hl" : ""}" style="width:${Math.max(8, count / max * 100)}%">${count}</div></div>`).join("");
    const tick = () => {
      const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const seconds = Math.max(0, Math.floor((next - now) / 1000));
      $("advCountdown").textContent = `${String(Math.floor(seconds / 3600)).padStart(2, "0")}:${String(Math.floor(seconds % 3600 / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
      if (seconds === 0) location.reload();
    };
    tick();
    clearInterval(countdownTimer);
    countdownTimer = setInterval(tick, 1000);
    openModal("advResults");
  }

  $("advNumbers").addEventListener("click", (event) => {
    const button = event.target.closest(".tile");
    if (button && !button.disabled) push({ t: "n", i: Number(button.dataset.i) });
  });
  $("advOps").addEventListener("click", (event) => {
    const button = event.target.closest(".op");
    if (!button || button.disabled) return;
    const type = button.dataset.t;
    if (type === "fn") {
      insertFunction(button.dataset.v);
    } else {
      push(type === "op" ? { t: "op", v: button.dataset.v } : type === "un" ? { t: "un", v: button.dataset.v } : { t: type });
    }
  });
  $("advUndo").addEventListener("click", () => { if (tokens.length) { tokens.pop(); renderBuilder(); } });
  $("advClear").addEventListener("click", () => { tokens = []; renderBuilder(); });
  $("advSubmit").addEventListener("click", submit);
  $("advHintBtn").addEventListener("click", () => {
    if (game.status !== "playing" || hintLevel >= HINTS.length) return;
    hintLevel++;
    write("hints:" + TODAY, hintLevel);
    renderBuilder();
  });
  $("advHelpBtn").addEventListener("click", () => openModal("advHelp"));
  $("advStatsBtn").addEventListener("click", openResults);
  $("advResultsBtn").addEventListener("click", openResults);
  $("advCopy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(shareText()); toast("Results copied"); }
    catch { toast("Couldn't copy results"); }
  });
  const closeAdvancedModal = (backdrop) => {
    backdrop.classList.add("hidden");
    if (backdrop.id === "advResults") clearInterval(countdownTimer);
  };
  document.querySelectorAll("#advancedApp [data-adv-close]").forEach((button) => {
    button.addEventListener("click", () => closeAdvancedModal(button.closest(".backdrop")));
  });
  document.querySelectorAll("#advancedApp .backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) closeAdvancedModal(backdrop);
    });
  });
  function flushDigits(force) {
    clearTimeout(digitTimer);
    const available = P.numbers.map((number, i) => ({ label: shown(number), i }))
      .filter((tile) => !builderState().used.has(tile.i));
    const exact = available.find((tile) => tile.label === digitBuffer);
    const longer = available.some((tile) => tile.label.length > digitBuffer.length && tile.label.startsWith(digitBuffer));
    if (exact && (force || !longer)) { push({ t: "n", i: exact.i }); digitBuffer = ""; return; }
    if (!longer || force) {
      if (!exact && digitBuffer) toast(`${digitBuffer} isn’t available`);
      digitBuffer = "";
      return;
    }
    digitTimer = setTimeout(() => flushDigits(true), 700);
  }
  function insertFunction(operation) {
    push({ t: "fn", v: operation });
    push({ t: "lp" });
  }
  function handleFunctionShortcut(key) {
    const shortcuts = ["sqrt", "ceil", "floor"];
    const candidate = functionBuffer + key.toLowerCase();
    if (shortcuts.includes(candidate)) {
      functionBuffer = "";
      insertFunction(candidate);
      return true;
    }
    if (shortcuts.some((shortcut) => shortcut.startsWith(candidate))) {
      functionBuffer = candidate;
      return true;
    }
    functionBuffer = "";
    if (["s", "c", "f"].includes(key.toLowerCase())) {
      functionBuffer = key.toLowerCase();
      return true;
    }
    return false;
  }
  document.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || $("advancedApp").classList.contains("hidden")) return;
    const modal = document.querySelector("#advancedApp .backdrop:not(.hidden)");
    if (modal) { if (event.key === "Escape") closeAdvancedModal(modal); return; }
    if (game.status !== "playing") return;
    if (/^[0-9.]$/.test(event.key)) { functionBuffer = ""; digitBuffer += event.key; flushDigits(false); event.preventDefault(); return; }
    if (digitBuffer) flushDigits(true);
    if (event.key === "√") { functionBuffer = ""; insertFunction("sqrt"); event.preventDefault(); return; }
    if (/^[a-z]$/i.test(event.key) && handleFunctionShortcut(event.key)) { event.preventDefault(); return; }
    functionBuffer = "";
    const map = { "+": { t: "op", v: "+" }, "-": { t: "op", v: "-" }, "*": { t: "op", v: "*" }, x: { t: "op", v: "*" },
      "/": { t: "op", v: "/" }, "^": { t: "op", v: "^" }, "!": { t: "un", v: "fact" }, "(": { t: "lp" }, ")": { t: "rp" } };
    if (map[event.key]) { push(map[event.key]); event.preventDefault(); }
    else if (event.key === "Backspace") { if (tokens.length) tokens.pop(); renderBuilder(); event.preventDefault(); }
    else if (event.key === "Escape") { digitBuffer = ""; tokens = []; renderBuilder(); }
    else if (event.key === "Enter") { submit(); event.preventDefault(); }
  });
  $("puzzleWheel").addEventListener("puzzleselect", (event) => {
    $("advancedApp").classList.toggle("hidden", event.detail.id !== "operdle-advanced");
  });
  renderStatic();
  render();
})();
