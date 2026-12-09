import * as ts from 'typescript';

declare const require: (path: string) => any;
const path = require('path');

// A const/let/class used above its declaration crashes the web build with
// "can't access lexical declaration 'X' before initialization" (native Hermes lets it slide).
// TypeScript flags these, so fail the suite if any show up in src/.
const USE_BEFORE_DEFINE = new Set([2448, 2449, 2450, 2454]);

describe('no variable used before its declaration', () => {
  it('src has no use-before-define errors', () => {
    const root: string = (globalThis as any).process.cwd();
    const configPath = path.join(root, 'tsconfig.json');
    const config = ts.readConfigFile(configPath, ts.sys.readFile);
    const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
    const program = ts.createProgram({ rootNames: parsed.fileNames, options: { ...parsed.options, noEmit: true } });
    const srcDir = path.join(root, 'src') + path.sep;
    const found: string[] = [];
    for (const file of program.getSourceFiles()) {
      if (!path.resolve(file.fileName).startsWith(srcDir)) continue;
      for (const d of program.getSemanticDiagnostics(file)) {
        if (!USE_BEFORE_DEFINE.has(d.code) || d.start === undefined) continue;
        const { line } = file.getLineAndCharacterOfPosition(d.start);
        found.push(`${path.relative(root, file.fileName)}:${line + 1} ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`);
      }
    }
    expect(found).toEqual([]);
  }, 120000);
});
