export const BENCH_TAG = 'LUCARNE_BENCH';

export function logBench(record: Record<string, unknown>): void {
  console.info(`${BENCH_TAG} ${JSON.stringify({...record, t: Date.now()})}`);
}
