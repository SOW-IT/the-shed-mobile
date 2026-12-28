import ts from "typescript";
import { relative } from "node:path";

const RUN_ON_UI = new Set(["useAnimatedStyle", "useDerivedValue", "useFrameCallback", "useAnimatedReaction", "useAnimatedProps", "useAnimatedScrollHandler", "runOnUI", "scheduleOnUI"]);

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

const COMPONENT_OR_HOOK = /^(use[A-Z0-9]|[A-Z])/;

const nameOf = (fn) => {
  if ((ts.isFunctionDeclaration(fn) || ts.isFunctionExpression(fn)) && fn.name) return fn.name.text;
  let at = fn.parent;
  while (at && ts.isCallExpression(at) && ["memo", "forwardRef"].includes(calledName(at) ?? "")) at = at.parent;
  return at && ts.isVariableDeclaration(at) && ts.isIdentifier(at.name) ? at.name.text : null;
};

const compiledByReact = (fn) => {
  for (let at = fn.parent; at; at = at.parent) if (isFunction(at)) return false;
  return COMPONENT_OR_HOOK.test(nameOf(fn) ?? "");
};

const insideWorkletOfComponent = (node) => {
  let worklet = false;
  for (let at = node.parent; at; at = at.parent) {
    if (isFunction(at) && runsOnUi(at)) worklet = true;
    if (isFunction(at) && compiledByReact(at)) return worklet;
  }
  return false;
};

const isPrimitive = (value) =>
  value !== undefined &&
  (ts.isNumericLiteral(value) ||
    ts.isStringLiteral(value) ||
    ts.isNoSubstitutionTemplateLiteral(value) ||
    [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(value.kind) ||
    (ts.isPrefixUnaryExpression(value) && ts.isNumericLiteral(value.operand)));

const foldedAway = (declaration) => ts.isVariableDeclaration(declaration) && (declaration.parent.flags & ts.NodeFlags.Const) !== 0 && isPrimitive(declaration.initializer);

const holdsValue = (declaration) =>
  ts.isVariableDeclaration(declaration) || ts.isParameter(declaration) || ts.isBindingElement(declaration) || ts.isFunctionDeclaration(declaration) || ts.isClassDeclaration(declaration);

const usesItsSurroundings = (inline, checker) => {
  let uses = false;
  const visit = (node) => {
    if (uses || ts.isTypeNode(node)) return;
    if (node.kind === ts.SyntaxKind.ThisKeyword) uses = true;
    const named = node.parent && (ts.isPropertyAccessExpression(node.parent) || ts.isPropertyAssignment(node.parent) || ts.isPropertySignature(node.parent)) && node.parent.name === node;
    if (ts.isIdentifier(node) && !named) {
      const symbol = ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);
      for (const declaration of symbol?.declarations ?? []) {
        if (!holdsValue(declaration) || declaration.getSourceFile() !== inline.getSourceFile() || foldedAway(declaration)) continue;
        if (declaration.pos >= inline.pos && declaration.end <= inline.end) continue;
        for (let at = declaration.parent; at; at = at.parent) if (isFunction(at) && inline.pos >= at.pos && inline.end <= at.end) uses = true;
      }
    }
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(inline, visit);
  return uses;
};

export const liftedOutOfWorklets = ({ files, options, root }) => {
  const program = ts.createProgram(files, options);
  const checker = program.getTypeChecker();
  const found = [];
  for (const file of files) {
    const source = program.getSourceFile(file);
    if (!source) continue;
    const find = (node) => {
      const inline = ts.isArrowFunction(node) || (ts.isFunctionExpression(node) && !node.name);
      if (inline && !runsOnUi(node) && insideWorkletOfComponent(node) && !usesItsSurroundings(node, checker)) {
        const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        found.push(`${relative(root, file)}:${line} the React Compiler lifts ${node.getText().replace(/\s+/g, " ").slice(0, 60)} out of its worklet`);
      }
      ts.forEachChild(node, find);
    };
    find(source);
  }
  return found.sort();
};
