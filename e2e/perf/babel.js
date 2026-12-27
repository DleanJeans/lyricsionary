// Perf harness only (LYR-515): names each hook's work by file and line, so hook.js can log the slow ones.
const path = require('node:path');
const HOOKS = new Set(['useMemo', 'useEffect', 'useLayoutEffect']);
module.exports = ({ types: t }) => ({
  visitor: {
    CallExpression(p, state) {
      const file = state.filename || '';
      if (!/\/(src\/|App\.tsx)/.test(file) || file.includes('node_modules')) return;
      const c = p.node.callee;
      const name = t.isIdentifier(c) ? c.name : t.isMemberExpression(c) && t.isIdentifier(c.property) ? c.property.name : '';
      const fn = p.node.arguments[0];
      if (!HOOKS.has(name) || !(t.isArrowFunctionExpression(fn) || t.isFunctionExpression(fn))) return;
      const label = `${path.basename(file).replace(/\.tsx?$/, '')}:${p.node.loc ? p.node.loc.start.line : 0} ${name}`;
      p.node.arguments[0] = t.callExpression(t.memberExpression(t.identifier('globalThis'), t.identifier('__perfT')), [t.stringLiteral(label), fn]);
    },
  },
});
