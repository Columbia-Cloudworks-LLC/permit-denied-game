import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';

// These jobs put the message first. The next argument is a duration or sound cue.
const radioCalls = new Map([['publicWorks.ts', 'this.say'], ['countyWorks.ts', 'this.report']]);

// Read only dialogue-bearing fields. Never execute a mission or treat every
// string in a TypeScript file (asset IDs, errors, etc.) as player-facing copy.
export function missionLines(file, source) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const lines = [];
  const fields = new Map([
    ['notices', 'Notice'], ['districts', 'On the road'], ['response', 'Dispatch'],
    ['victoryLine', 'Finish'], ['salvageLine', 'Salvage'], ['receipt', 'Receipt'],
  ]);
  const calls = new Map([
    ['this.notices.push', 'Notice'], ['this.notices.splice', 'Notice'],
    ['this.districts.push', 'On the road'], ['this.districts.splice', 'On the road'],
  ]);

  // Keep the two sides of a decision separate. Never join partial strings
  // across variables, guess the result of a condition or evaluate callbacks.
  function record(node, cue) {
    if (!node) return;
    if (ts.isStringLiteralLike(node)) {
      if (node.text.trim()) lines.push({ cue, text: node.text, line: tree.getLineAndCharacterOfPosition(node.getStart()).line + 1 });
    } else if (ts.isConditionalExpression(node)) {
      record(node.whenTrue, cue);
      record(node.whenFalse, cue);
    } else if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) {
      record(node.expression, cue);
    } else if (ts.isArrayLiteralExpression(node)) {
      for (const part of node.elements) record(part, cue);
    } else if (ts.isArrowFunction(node)) {
      record(node.body, cue);
    }
  }

  function visit(node) {
    if (ts.isPropertyDeclaration(node) || ts.isVariableDeclaration(node)) {
      const name = node.name.getText(tree);
      const cue = fields.get(name);
      if (cue) record(node.initializer, cue);
      if (file === 'chicagoMission.ts' && name === 'sites' && ts.isAsExpression(node.initializer)) {
        for (const row of node.initializer.expression.elements) record(row.elements[2], row.elements[1].text);
      }
    } else if (ts.isCallExpression(node)) {
      const call = node.expression.getText(tree);
      if (call === radioCalls.get(file)) record(node.arguments[0], 'Radio');
      const cue = calls.get(call);
      if (cue) for (const arg of node.arguments) record(arg, cue);
      if (call === 'project' || call === 'group') {
        const [label, task, result] = node.arguments;
        const job = label && ts.isStringLiteralLike(label) ? label.text : 'Job';
        record(task, job + ' · task');
        record(result, job + ' · result');
      }
    } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        node.left.getText(tree) === 'this.victoryLine') {
      record(node.right, 'Finish');
    } else if (ts.isReturnStatement(node) && node.expression && ts.isStringLiteralLike(node.expression) &&
        node.expression.text.startsWith('Dispatch')) {
      record(node.expression, 'Dispatch');
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return lines;
}

export function dialogue() {
  const missions = [];
  for (const file of readdirSync('src/game').sort()) {
    if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue;
    const path = 'src/game/' + file;
    const source = readFileSync(path, 'utf8');
    if (!radioCalls.has(file) && !file.endsWith('Mission.ts') && !/class \w+ extends CityProjects\b/.test(source)) continue;
    const lines = missionLines(file, source);
    if (!lines.length) throw Error('Review wiki dialogue extraction for ' + path);
    const words = file.replace(/(Mission)?\.ts$/, '').replace(/[A-Z]/g, ' $&');
    const title = words[0].toUpperCase() + words.slice(1);
    missions.push({ path, title, lines });
  }
  return missions;
}
