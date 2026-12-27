const { version } = require('../package.json');

const MINOR_STEP = 1000;
const MAJOR_STEP = MINOR_STEP * MINOR_STEP;

function versionCodeOf(name) {
  const [major, minor, patch] = name.split('.').map(Number);
  return major * MAJOR_STEP + minor * MINOR_STEP + patch;
}

module.exports = (config) => ({
  ...config,
  android: { ...config.android, versionCode: versionCodeOf(version) },
});
module.exports.versionCodeOf = versionCodeOf;
