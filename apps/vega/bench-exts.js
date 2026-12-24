module.exports = function benchExts(env) {
  return env.LUCARNE_BENCH === '1' ? ['bench.tsx', 'bench.ts'] : [];
};
