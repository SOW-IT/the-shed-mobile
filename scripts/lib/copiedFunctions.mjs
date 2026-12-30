import { readFileSync } from "node:fs";
import { extname, relative } from "node:path";
import ts from "typescript";

const KINDS = { ".mjs": ts.ScriptKind.JS, ".js": ts.ScriptKind.JS, ".ts": ts.ScriptKind.TS, ".tsx": ts.ScriptKind.TSX };

const isFunction = (node) => node && (ts.isArrowFunction(node) || ts.isFunctionExpression(node));

const wordsOf = (text, variant) => {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, variant, text);
  const words = [];
  for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) words.push(scanner.getTokenText());
  return words.join(" ").replace(/ ,(?= [)\]}])/g, "");
};

const functionsIn = (name, text, minLines) => {
  const source = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, false, KINDS[extname(name)]);
  const found = [];
  const visit = (node) => {
    const named = ts.isFunctionDeclaration(node) || (ts.isVariableDeclaration(node) && isFunction(node.initializer));
    if (named && node.name) {
      const from = node.getStart(source);
      const body = text.slice(from, node.end);
      const lines = body.split("\n").length;
      if (lines >= minLines) found.push({ name: node.name.getText(source), lines, words: wordsOf(body, source.languageVariant), at: `${name}:${source.getLineAndCharacterOfPosition(from).line + 1}` });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
};

export const copiedFunctions = (sources, minLines = 4) => {
  const groups = new Map();
  for (const { name, text } of sources)
    for (const found of functionsIn(name, text, minLines)) {
      const group = groups.get(found.words) ?? { name: found.name, lines: found.lines, at: [] };
      group.at.push(found.at);
      groups.set(found.words, group);
    }
  return [...groups.values()].filter(({ at }) => at.length > 1).sort((a, b) => b.lines * (b.at.length - 1) - a.lines * (a.at.length - 1));
};

export const sourcesOf = (files, root) => files.map((file) => ({ name: relative(root, file), text: readFileSync(file, "utf8") }));
