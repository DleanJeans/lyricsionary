const { withGradleProperties } = require('@expo/config-plugins');

/**
 * Expo config plugin to configure Gradle JVM memory settings.
 * This prevents OutOfMemoryError: Metaspace during Kotlin KSP tasks.
 * It also disables the Gradle daemon to prevent zombie processes from hanging the build.
 */
module.exports = function withJVMMemory(config) {
  return withGradleProperties(config, (config) => {
    const props = config.modResults;

    const setGradleProperty = (key, value) => {
      const index = props.findIndex((p) => p.type === 'property' && p.key === key);
      if (index >= 0) {
        props[index].value = value;
      } else {
        props.push({ type: 'property', key, value });
      }
    };

    setGradleProperty(
      'org.gradle.jvmargs',
      '-Xmx3g -XX:MaxMetaspaceSize=2g -XX:+HeapDumpOnOutOfMemoryError -Dfile.encoding=UTF-8'
    );
    // AsyncStorage's database stops at 6 MB by default, after which nothing more is saved (LYR-475)
    setGradleProperty('AsyncStorage_db_size_in_MB', '100');
    // Disable the Gradle daemon to prevent zombie daemon processes from hanging
    // the build after an OutOfMemoryError failure
    setGradleProperty('org.gradle.daemon', 'false');

    return config;
  });
};