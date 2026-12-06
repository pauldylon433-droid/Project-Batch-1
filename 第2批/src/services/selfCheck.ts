import { extractNumbers, runLocalFactChecks } from '@shared/fact-check.mjs';
import type { FactItem } from '@/types';

// Editorial prompts, matched only against words present in the author's text.
// They are writing references, never a translation or a simulated reply.
const notes = [
  ['搭子', '是约着做哪件事？把活动说出来，读者才知道你在找什么样的伙伴。', 'a dim sum buddy', '搭伴吃早茶时'],
  ['躺平', '是想歇一会儿，还是不想再拼了？写商品文案时，别让玩笑变成对产品功能的承诺。', 'Time to switch off.', '说下班想歇歇时'],
  ['不卷', '是不想加班，还是不想跟人比？写出你打算做什么，玩笑更好懂。', 'The hustle can wait.', '想暂时放下工作时'],
  ['打工人', '谁在自嘲？换成品牌口吻，读者会不会觉得在说自己？', 'We made it to Friday.', '同事之间感叹终于周五时'],
  ['排面', '是想夸气氛，还是想夸档次？说出让你有这种感觉的细节。', 'Small space, big style.', '夸小户型布置得好看时'],
  ['种草', '是自己心动了，还是想推荐给别人？', 'It just made my wish list.', '说自己想买时'],
  ['上头', '是停不下来，还是一时冲动？两种意思在英文里差得很远。', "I can't get enough of it.", '喜欢到停不下来时'],
  ['真香', '你是在夸味道，还是想说自己改了主意？', 'Okay, you won me over.', '承认自己改了主意时'],
  ['破防', '是被打动、被逗笑，还是有点难受？最好点明是哪一种。', 'That got to me.', '说自己被触动时'],
] as const;

export function wordNotes(source: string) {
  return notes.filter(([word]) => source.includes(word)).sort((a,b) => source.indexOf(a[0]) - source.indexOf(b[0]));
}

export function numberNote(source: string, english: string) {
  if (!english.trim()) return '';
  const values = (text: string) => new Set(extractNumbers(text.replace(/\b([01]?\d|2[0-3]):00\b/g, '$1')).map(n => n.value));
  const wanted = values(source), found = values(english);
  const show = (a: number[]) => a.slice(0, 6).join('、') + (a.length > 6 ? ' 等' : '');
  const missing = [...wanted].filter(n => !found.has(n));
  const extra = [...found].filter(n => !wanted.has(n));
  if (missing.length || extra.length) return [
    missing.length ? '英文里没找到原文中的数字 ' + show(missing) + '。' : '',
    extra.length ? '英文里多了数字 ' + show(extra) + '。' : '',
    '请检查是否换了写法或单位。',
  ].join('');
  return wanted.size ? '两边出现的数字相同。请再核对单位和每个数字指的内容。' : '';
}

export function selfFacts(facts: FactItem[], english: string) {
  if (!english.trim()) return [];
  return runLocalFactChecks(facts, english).map(c => c.method === 'structural' ? c
    : { ...c, note:'请对照英文，确认这层意思有没有变。' });
}
