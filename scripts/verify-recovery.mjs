/**
 * 异常恢复路径 验证（临时脚本）
 * ------------------------------------------------------------------
 * 直接驱动生产代码里的「退出码 / 返回体 -> 用户提示」映射层。
 * 不伪造子进程，而是复用 server/zhihu-cli.mjs 导出的真实映射逻辑，
 * 验证各类失败是否给出具体、可操作、不含凭据的提示。
 */
import { interpretCliResult, EXIT_CODE_MAP } from '../server/zhihu-cli.mjs';

const cases = [
  { name: '参数错误 (exit 2)', exit: 2, stdout: '' },
  { name: '鉴权失败 (exit 3)', exit: 3, stdout: JSON.stringify({ ok:false, error:{ source:'cli', code:'AUTH_INVALID', message:'Access Secret 无效' } }) },
  { name: '额度/频率限制 (exit 4)', exit: 4, stdout: JSON.stringify({ ok:false, error:{ source:'cli', code:'QUOTA_EXHAUSTED', message:'配额耗尽' } }) },
  { name: '网络错误或超时 (exit 5)', exit: 5, stdout: '' },
  { name: '服务端错误 (exit 6)', exit: 6, stdout: '' },
  { name: '凭据库不可用 (exit 7)', exit: 7, stdout: '' },
  { name: '频率限制 (rate limit)', exit: 4, stdout: JSON.stringify({ ok:false, error:{ code:'rate_limit_exceeded', message:'rate limit exceeded' } }) },
  { name: '业务错误码 (exit 0 + Code=30002)', exit: 0, stdout: JSON.stringify({ Code: 30002, Message: 'quota exceeded' }) },
  { name: '业务错误码 (exit 0 + Code=20001)', exit: 0, stdout: JSON.stringify({ Code: 20001, Message: 'invalid' }) },
  { name: '异常返回（非 JSON）', exit: 0, stdout: 'this is not json at all' },
  { name: '空结果 (exit 0 + 空 Items)', exit: 0, stdout: JSON.stringify({ Code: 0, Message: 'success', Data: { Items: [] } }) },
  { name: '正常结果', exit: 0, stdout: JSON.stringify({ Code: 0, Data: { Items: [{ Title: 'T', Url: 'https://x', ContentText: 's' }] } }) },
];

let pass = 0, fail = 0;
for (const c of cases) {
  const r = interpretCliResult(c.exit, c.stdout, '');
  const dump = JSON.stringify(r);
  const leaked = /674d2e48|ZHIHU_ACCESS_SECRET|"secret"/i.test(dump);
  console.log(`\n【${c.name}】`);
  if (r.ok) {
    const items = r.data?.Data?.Items ?? [];
    console.log(`  ok=true  items=${items.length}` + (items.length === 0 ? '  -> 空结果：上层显示「暂未找到相关资料」并继续处理' : ''));
  } else {
    console.log(`  code    = ${r.code}`);
    console.log(`  message = ${r.message}`);
    console.log(`  action  = ${r.action}`);
  }
  // 失败场景必须同时给出 message 与 action，且不泄漏凭据
  const ok = leaked ? false : (r.ok ? true : Boolean(r.message && r.action));
  console.log(`  提示具体且可操作: ${ok ? '✓' : '✗'}   凭据泄漏: ${leaked ? '✗ 是' : '✓ 否'}`);
  ok ? pass++ : fail++;
}

console.log('\n=== 退出码映射表完整性 ===');
for (const [code, v] of Object.entries(EXIT_CODE_MAP)) {
  console.log(`  exit ${code} -> ${v.code}：${v.action}`);
}

console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
if (fail > 0) process.exitCode = 1;
