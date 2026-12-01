const OPERATION_NAMES = {
  "+": "addition", "-": "subtraction", "*": "multiplication", "/": "division",
  "^": "exponents", sqrt: "square roots", fact: "factorials", ceil: "ceiling",
  floor: "floor",
};

export function expressionHints(expression) {
  const found = new Set();
  for (const token of expression.match(/\bceil\b|\bfloor\b|√|\^|!|[+*/−÷×-]/g) || []) {
    const op = token === "×" ? "*" : token === "÷" ? "/" : token === "−" ? "-" : token;
    if (OPERATION_NAMES[op]) found.add(OPERATION_NAMES[op]);
  }
  const operations = [...found];
  const firstStep = expression.match(/\([^()]+\)/)?.[0];
  return [
    operations.length
      ? `The solution uses ${operations.join(", ")}. Think about how those operations can work together.`
      : "Try a different order of operations; the arrangement matters as much as the numbers.",
    firstStep
      ? `A useful sub-expression in one solution is ${firstStep}.`
      : "Pay close attention to the order in which you combine the numbers.",
    `One complete solution is ${expression}.`,
  ];
}
