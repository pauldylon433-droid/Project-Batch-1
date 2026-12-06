/**
 * 请求竞态与过期响应保护 验证（临时脚本）
 * ------------------------------------------------------------------
 * 复刻 src/state/store.tsx 中 run() 的序号 + AbortController 机制，
 * 验证两条不变量：
 *   1. 新请求发起时，旧的在途请求被 abort（不重复提交）。
 *   2. 旧请求若仍返回，其结果被丢弃，不覆盖新结果。
 */

function createRunner() {
  const seq = { reading: 0 };
  const abort = { reading: null };
  const applied = [];

  async function run(caller) {
    abort.reading?.abort();
    const controller = new AbortController();
    abort.reading = controller;
    const mySeq = ++seq.reading;
    try {
      const data = await caller(controller.signal);
      if (seq.reading !== mySeq) return { dropped: true, data };
      applied.push(data);
      return { applied: true, data };
    } catch (err) {
      if (err.name === 'AbortError') return { aborted: true };
      throw err;
    } finally {
      if (abort.reading === controller) abort.reading = null;
    }
  }
  return { run, applied, seq };
}

// 慢请求：3 秒后返回旧结果，但尊重 abort
const slow = (signal) => new Promise((res, rej) => {
  const t = setTimeout(() => res('OLD_STALE'), 300);
  signal.addEventListener('abort', () => {
    clearTimeout(t);
    const e = new Error('aborted'); e.name = 'AbortError'; rej(e);
  });
});
const fast = () => Promise.resolve('NEW_FRESH');

const r = createRunner();

console.log('=== 场景 A：旧请求尊重 abort（被正确中止）===');
const p1 = r.run(slow);
const p2 = r.run(fast);
const [a, b] = await Promise.all([p1, p2]);
console.log('  旧请求结果:', JSON.stringify(a));
console.log('  新请求结果:', JSON.stringify(b));
console.log('  实际写入界面的值:', JSON.stringify(r.applied));
console.log('  旧结果未覆盖新结果:', r.applied.length === 1 && r.applied[0] === 'NEW_FRESH' ? '✓' : '✗');

console.log('\n=== 场景 B：旧请求忽略 abort 仍返回（必须按序号丢弃）===');
const r2 = createRunner();
const stubborn = () => new Promise((res) => setTimeout(() => res('OLD_STALE'), 300)); // 不监听 abort
const q1 = r2.run(stubborn);
const q2 = r2.run(fast);
const [c, d] = await Promise.all([q1, q2]);
console.log('  旧请求结果:', JSON.stringify(c));
console.log('  新请求结果:', JSON.stringify(d));
console.log('  实际写入界面的值:', JSON.stringify(r2.applied));
console.log('  旧结果被按序号丢弃:', c.dropped === true ? '✓' : '✗');
console.log('  界面最终只保留新结果:', r2.applied.length === 1 && r2.applied[0] === 'NEW_FRESH' ? '✓' : '✗');

console.log('\n=== 场景 C：连点 5 次，只有最后一次生效 ===');
const r3 = createRunner();
const results = await Promise.all([
  r3.run(stubborn), r3.run(stubborn), r3.run(stubborn), r3.run(stubborn), r3.run(fast),
]);
console.log('  各次结果:', results.map((x) => x.applied ? 'applied' : x.dropped ? 'dropped' : 'aborted').join(' '));
console.log('  写入次数:', r3.applied.length, r3.applied.length === 1 ? '✓（无重复提交覆盖）' : '✗');
