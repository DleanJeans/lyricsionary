#!/usr/bin/env bash
# Perf harness only (LYR-515): makes the app in $1 log what React draws. Changes only that checkout.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; cd "$1"
cp "$here/hook.js" ./perfHook.js
{ echo "import './perfHook';"; cat index.ts; } > index.tmp && mv index.tmp index.ts
sed -i "s/^function push(e: Event) {/function push(e: Event) {\n  (globalThis as any).__perfPush?.(e);/" src/utils/perfLog.ts
grep -q __perfPush src/utils/perfLog.ts
python3 - <<'PY'
s = open('metro.config.js').read()
s = s.replace("module.exports = config;", """const real = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const found = real(context, moduleName, platform);
  if (found.type === 'sourceFile' && /ReactFabric-prod\\.js$/.test(found.filePath)) {
    console.log('perf: profiling renderer');
    return { ...found, filePath: found.filePath.replace('-prod', '-profiling') };
  }
  return found;
};
config.transformer.minifierConfig = { ...config.transformer.minifierConfig, mangle: false, keep_fnames: true, keep_classnames: true };
module.exports = config;""")
open('metro.config.js', 'w').write(s)
PY
grep -q profiling metro.config.js
cp "$here/babel.js" ./perfBabel.js
cat > babel.config.js <<'JS'
module.exports = (api) => {
  api.cache(true);
  return { presets: [require.resolve('babel-preset-expo', { paths: [require.resolve('expo/package.json')] })], plugins: ['./perfBabel.js'] };
};
JS

# How long Fabric's own part of a commit takes: the layout and the changes for the native views
R=node_modules/react-native/Libraries/Renderer/implementations/ReactFabric-profiling.js
sed 's/completeRoot = _nativeFabricUIManage.completeRoot/completeRoot = globalThis.__perfRoot(_nativeFabricUIManage.completeRoot)/' "$R" > /tmp/fabric.js
rm "$R"; cp /tmp/fabric.js "$R"
grep -q __perfRoot "$R"
