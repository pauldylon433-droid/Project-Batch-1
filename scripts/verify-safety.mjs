// 安全与校验测试（临时）
import * as V from '../server/validate.mjs';

const allowed = new Set([1, 2, 3]);
console.log('=== 引用编号防伪造（服务端只持有 1,2,3）===');
console.log('模型给 [1,2,99,"[7]",-1,3] ->', JSON.stringify(V.sanitizeRefs([1, 2, 99, '[7]', -1, 3], allowed)));
console.log('模型给 ["任意文字"]        ->', JSON.stringify(V.sanitizeRefs(['任意文字'], allowed)));
console.log('无来源时给 [1,2]           ->', JSON.stringify(V.sanitizeRefs([1, 2], new Set())));

console.log('\n=== 非 JSON / 残缺输出拦截 ===');
console.log('纯文本       ->', JSON.stringify(V.validateUnderstanding('我觉得这句话的意思是...')));
console.log('缺必填字段   ->', JSON.stringify(V.validateUnderstanding('{"summary":"x"}')));
const fenced = '```json\n{"summary":"好","tone":"轻松","candidateIntents":["a","b"],"expressions":[],"searchQueries":[]}\n```';
console.log('代码块包裹   -> ok =', V.validateUnderstanding(fenced).ok);
console.log('前后带说明   -> ok =', V.validateUnderstanding('好的，结果如下：{"summary":"s","tone":"t","candidateIntents":["x"],"expressions":[],"searchQueries":[]} 希望有帮助').ok);

console.log('\n=== 对照状态白名单 + intentId 校验 ===');
console.log(JSON.stringify(V.validateComparison(
  '{"checks":[{"intentId":"i1","status":"伪造状态","evidence":"e","note":"n"},{"intentId":"不存在的id","status":"reflected"}]}',
  ['i1'],
)));

console.log('\n=== 策略数量不足时拦截 ===');
console.log(JSON.stringify(V.validateStrategies('{"strategies":[{"key":"context","english":"only one"}]}', allowed, 280)));

console.log('\n=== 超长英文标记 overLimit ===');
const long = 'x'.repeat(300);
const sv = V.validateStrategies(JSON.stringify({ strategies: [
  { key: 'context', english: long, backTranslation: 'b' },
  { key: 'scenario', english: 'short one', backTranslation: 'b' },
] }), allowed, 280);
console.log('ok =', sv.ok, '| overLimit =', sv.ok ? sv.value.map((s) => `${s.key}:${s.overLimit}`).join(' ') : '-');

console.log('\n=== 控制字符与脚本文本清洗 ===');
console.log(JSON.stringify(V.cleanText('正常\u0000文本\u001b[31m带控制符')));
console.log(JSON.stringify(V.cleanText('<script>alert(1)</script> 作为纯文本保留')));
