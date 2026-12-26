import ts from "typescript";
import { relative } from "node:path";

const RUN_ON_UI = new Set(["useAnimatedStyle", "useDerivedValue", "useFrameCallback", "useAnimatedReaction", "useAnimatedProps", "useAnimatedScrollHandler"]);

const isFunction = (node) => ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node);

const hasDirective = (node) =>
  node.body !== undefined && ts.isBlock(node.body) && node.body.statements.some((line) => ts.isExpressionStatement(line) && ts.isStringLiteral(line.expression) && line.expression.text === "worklet");

const calledName = (call) => (ts.isIdentifier(call.expression) ? call.expression.text : ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : null);

const runsOnUi = (node) => hasDirective(node) || (node.parent !== undefined && ts.isCallExpression(node.parent) && node.parent.arguments.includes(node) && RUN_ON_UI.has(calledName(node.parent) ?? ""));

const unwrapped = (node) => (node && (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) ? unwrapped(node.expression) : node);

const functionOf = (declaration) => {
  if (declaration === undefined) return null;
  if (isFunction(declaration)) return declaration;
  const value = ts.isVariableDeclaration(declaration) ? unwrapped(declaration.initializer) : undefined;
  return value && isFunction(value) ? value : null;
};

const within = (node, ancestor) => {
  for (let at = node; at; at = at.parent) if (at === ancestor) return true;
  return false;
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
        const target = functionOf(symbol?.valueDeclaration);
        const source = target?.getSourceFile();
        if (target && source && !source.isDeclarationFile && !source.fileName.includes("/node_modules/") && !within(target, worklet)) {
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
