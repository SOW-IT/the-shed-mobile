import ts from "typescript";
import { relative } from "node:path";

const RUN_ON_UI = new Set(["useAnimatedStyle", "useDerivedValue", "useFrameCallback", "useAnimatedReaction", "useAnimatedProps", "useAnimatedScrollHandler"]);

const DONE_CALLBACK_OF = new Set(["withTiming", "withSpring", "withDecay", "withRepeat"]);
const GESTURE_STEP = /^on(Begin|Start|Update|End|Finalize|Change|Touches\w+)$/;

const isFunction = (node) => ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node);

const hasDirective = (node) =>
  node.body !== undefined && ts.isBlock(node.body) && node.body.statements.some((line) => ts.isExpressionStatement(line) && ts.isStringLiteral(line.expression) && line.expression.text === "worklet");

const calledName = (call) => (ts.isIdentifier(call.expression) ? call.expression.text : ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : null);

const wholeChain = (call) => {
  let at = call;
  while (at.parent && (ts.isPropertyAccessExpression(at.parent) || ts.isCallExpression(at.parent)) && at.parent.expression === at) at = at.parent;
  return at.getText();
};

const isGestureStep = (call) => {
  if (!GESTURE_STEP.test(calledName(call) ?? "")) return false;
  const chain = wholeChain(call);
  return /^Gesture\s*\./.test(chain) && !/\.runOnJS\(\s*true\s*\)/.test(chain);
};

const runsOnUi = (node) => {
  if (hasDirective(node)) return true;
  const call = node.parent;
  if (call === undefined || !ts.isCallExpression(call) || !call.arguments.includes(node)) return false;
  const name = calledName(call) ?? "";
  return RUN_ON_UI.has(name) || DONE_CALLBACK_OF.has(name) || isGestureStep(call);
};

const isInsideWorklet = (node) => {
  for (let at = node.parent; at; at = at.parent) if (isFunction(at) && runsOnUi(at)) return true;
  return false;
};

const unwrapped = (node) => (node && (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) ? unwrapped(node.expression) : node);

const functionOf = (declaration) => {
  if (declaration === undefined) return null;
  if (isFunction(declaration)) return declaration;
  const value = ts.isVariableDeclaration(declaration) ? unwrapped(declaration.initializer) : undefined;
  return value && isFunction(value) ? value : null;
};

export const blockedWorkletCalls = ({ files, options, root }) => {
  const program = ts.createProgram(files, options);
  const checker = program.getTypeChecker();
  const found = [];
  const seen = new Set();
  const look = (worklet) => {
    if (seen.has(worklet)) return;
    seen.add(worklet);
    const visit = (node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        let symbol = checker.getSymbolAtLocation(node.expression);
        if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
        const target = (symbol?.declarations ?? []).map(functionOf).find((fn) => fn?.body) ?? null;
        const source = target?.getSourceFile();
        if (target && source && !source.isDeclarationFile && !source.fileName.includes("/node_modules/") && !isInsideWorklet(target)) {
          if (runsOnUi(target)) look(target);
          else {
            const from = node.getSourceFile();
            found.push(`${relative(root, from.fileName)}:${from.getLineAndCharacterOfPosition(node.getStart()).line + 1} calls ${node.expression.text}, which has no "worklet"`);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    if (worklet.body) visit(worklet.body);
  };
  for (const file of files) {
    const find = (node) => {
      if (isFunction(node) && runsOnUi(node)) look(node);
      ts.forEachChild(node, find);
    };
    const source = program.getSourceFile(file);
    if (source) find(source);
  }
  return [...new Set(found)].sort();
};
