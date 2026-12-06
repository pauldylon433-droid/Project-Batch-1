/**
 * 内置演示样例（原创）
 * ------------------------------------------------------------------
 * 全部文案为本项目原创编写，用于演示交互流程。
 * 不包含真实检索结果，不生成虚构作者、网址或海外用户反馈。
 * 第二轮接通真实检索与模型后，这里仍作为可选的「演示模式」入口保留。
 *
 * V3：三个大湾区品牌场景见 brand-fixtures.mjs，本文件的三关保留为附加案例。
 */
import { brandFixtures, brandFixtureList } from './brand-fixtures.mjs';

/** 读者熟悉程度与阅读场景，影响改写策略的实际产出。 */
export const FAMILIARITY = {
  none: { id: 'none', label: '几乎不了解中文文化', short: '不了解' },
  some: { id: 'some', label: '看过一些中文内容', short: '看过一些' },
  high: { id: 'high', label: '长期接触中文社区', short: '长期接触' },
};

export const SCENE = {
  social: { id: 'social', label: '社交短帖', short: '短帖' },
  friends: { id: 'friends', label: '朋友聊天', short: '朋友' },
  brand: { id: 'brand', label: '轻量品牌表达', short: '品牌' },
};

const MAX_MAIN = 280;

/** 保证英文主文案不超过 280 字符；超出时按句边界回退，不截断成半句。 */
function fitMain(text) {
  const t = String(text).trim();
  if (t.length <= MAX_MAIN) return t;
  const parts = t.split(/(?<=[.!?])\s+/);
  let out = '';
  for (const p of parts) {
    if ((out + ' ' + p).trim().length > MAX_MAIN) break;
    out = (out + ' ' + p).trim();
  }
  return out || t.slice(0, MAX_MAIN);
}

/** 按读者熟悉程度决定是否需要额外铺垫。 */
function needsMoreContext(familiarity) {
  return familiarity === 'none';
}

/* ============================================================
 * 关卡一「真香」：语境缺口 = 反转结构依赖前后两句的时间差
 * ============================================================ */
const zhenxiang = {
  id: 'zhenxiang',
  title: '真香',
  badge: '关卡一',
  sourceText: '昨天说绝对不买，今天已经买了三个。真香。',
  variantTexts: ['这个刚出炉的面包真香', '这个刚出炉的面包真香。'],
  gapType: '反转结构与网络义',
  teaser: '一句自嘲式反转，难点在「真香」的网络义不等于字面香味。',
  literalPathNote:
    '检测到「真香」在这句里指字面的香味（刚出炉的面包），不是「先拒绝后喜欢」的网络义。已切换为字面赞美路径，不套用反转结构。',
  inspectorLines: {
    inspect: '「真香」在这句里不是味道，是你昨天的话被今天的自己打了脸。这点要不要保住？',
    strategy: '材料还差一项：你是认真夸，还是先嫌弃后喜欢？',
    reading: '背景补齐了，这个反转终于跟上来了。',
  },

  buildIntentOptions(_input, isVariant) {
    if (isVariant) {
      return [
        { id: 'literal-praise', label: '字面称赞食物香味', editable: true, preset: true },
        { id: 'warm-moment', label: '分享一个舒服的小瞬间', editable: true },
        { id: 'recommend', label: '轻微推荐给别人', editable: true },
      ];
    }
    return [
      { id: 'reversal', label: '先拒绝后喜欢的反转', editable: true, preset: true },
      { id: 'self-mock', label: '轻松自嘲', editable: true, preset: true },
      { id: 'product-good', label: '东西确实好用', editable: true },
      { id: 'buy-again', label: '可能还会继续买', editable: true },
    ];
  },

  buildFindings(input, isVariant) {
    if (isVariant) {
      return [
        {
          id: 'v-literal',
          span: '真香',
          severity: 'confirm',
          kind: 'question',
          readings: ['字面意思：闻起来很香', '网络义：先否定后喜欢的反转'],
          missing: '这句里没有「之前否定过」的前提，不具备反转结构。',
          suggestion: '按字面香味处理，译为 smells amazing 一类表达。',
          question: '这里的「真香」指的是面包的香味，对吗？如果你想表达的是反转自嘲，请补一句之前的态度。',
          why: {
            basis: [
              '句中没有时间对比或否定在前的成分（如「昨天说不买」）。',
              '搭配对象是食物且带「刚出炉」，指向嗅觉描述。',
            ],
            notice: '原创演示样例，尚未连接资料检索',
          },
        },
      ];
    }
    const fam = input.familiarity;
    const findings = [
      {
        id: 'z1',
        span: '真香',
        severity: 'high',
        kind: 'finding',
        readings: [
          '英文读者容易按字面理解为「闻起来很香」，与购物场景对不上。',
          '原意是网络义：之前嘴硬否定，后来真心喜欢，带自嘲。',
        ],
        missing: '缺少「这是对自己昨天那句话的回应」这层指向。',
        suggestion: '不直译 fragrant；用「我说过绝不买 → 现在有三个」的落差承载反转。',
        why: {
          basis: [
            '「真香」单独成句，脱离任何可嗅物体，语法上是对前文的评价。',
            '前两句构成「昨天否定 / 今天行动」的对立，是反转的触发结构。',
          ],
          notice: '原创演示样例，尚未连接资料检索',
        },
      },
      {
        id: 'z2',
        span: '昨天说绝对不买 → 今天已经买了三个',
        severity: 'medium',
        kind: 'finding',
        readings: [
          '若两句被拆开或压缩，读者只看到「买了三个」，像普通晒单。',
          '「绝对」的强度是自嘲的燃料，弱化后只剩陈述。',
        ],
        missing: '缺少对「我自己立过的规矩」的明示，反转就失去落点。',
        suggestion: '英文保留两段式语序，先说立场再说行动，中间不要加解释打断节奏。',
        why: {
          basis: [
            '反转幽默依赖相邻两句的时间差，顺序一变强度就掉。',
            '「绝对不买」属于自我承诺，不是对他人的评价。',
          ],
          notice: '原创演示样例，尚未连接资料检索',
        },
      },
      {
        id: 'z3',
        span: '三个',
        severity: 'low',
        kind: 'finding',
        readings: ['数量本身就是笑点，说明「不是尝试，是沦陷」。'],
        missing: '没有说明买的是什么；读者不知道对象也能理解反转，但品牌场景会显得悬空。',
        suggestion: '社交短帖可以保留悬空；品牌表达需要你自己补上品类，系统不会替你编。',
        why: {
          basis: ['原文未出现商品名，不可推断具体品类或品牌。'],
          notice: '原创演示样例，尚未连接资料检索',
        },
      },
    ];
    if (needsMoreContext(fam)) {
      findings.push({
        id: 'z4',
        span: '整句语气',
        severity: 'medium',
        kind: 'finding',
        readings: ['对中文文化几乎不了解的读者，可能把自嘲读成抱怨或炫耀。'],
        missing: '缺少「我在笑自己」的语气信号。',
        suggestion: '加一个轻量的自嘲标记（如 So much for my willpower），不改变事实。',
        why: {
          basis: ['已选读者熟悉程度为「几乎不了解中文文化」，自嘲需要显式信号。'],
          notice: '原创演示样例，尚未连接资料检索',
        },
      });
    }
    return findings;
  },
};

zhenxiang.buildStrategies = function (input, isVariant) {
  const fam = input.familiarity;
  const scene = input.scene;
  if (isVariant) {
    return [
      {
        id: 'A', key: 'context',
        name: '补一句背景，让读者跟上',
        english: fitMain('Fresh out of the oven. The whole kitchen smells amazing.'),
        backTranslation: '刚出炉。整个厨房都香了。',
        kept: ['字面的香味', '当下的愉快'],
        tradeoff: ['多了一句场景描写，比原句长'],
        note: '按字面赞美处理，没有加入任何反转含义。',
      },
      {
        id: 'B', key: 'scenario',
        name: '改用具体情景，保留情绪',
        english: fitMain('Just pulled it out of the oven and I had to stop and smell it.'),
        backTranslation: '刚从烤箱里拿出来，我忍不住停下来闻了闻。',
        kept: ['香味带来的停顿感'],
        tradeoff: ['加入了「停下来」这个动作，属于情景化表达'],
        note: '情绪具体化，仍不涉及先否定后喜欢。',
      },
      {
        id: 'C', key: 'keep-term',
        name: '保留中文词并加简短解释',
        english: fitMain('真香 — literally "smells so good." Fresh bread, straight from the oven.'),
        backTranslation: '真香 —— 字面意思就是「好香」。刚出炉的面包。',
        kept: ['中文原词', '字面释义'],
        tradeoff: ['读者需要多读一行解释'],
        note: '解释只给字面义，不提网络义，避免误导。',
      },
    ];
  }
  const aBase = fam === 'none'
    ? 'Yesterday I swore I would never buy it. Today I own three. So much for my willpower.'
    : 'Yesterday: absolutely not buying it. Today: I own three.';
  const bBase = scene === 'brand'
    ? 'Added it to my "definitely not buying" list on Monday. Bought the third one on Tuesday.'
    : 'I told everyone I would never buy one. There are now three of them on my desk.';
  return [
    {
      id: 'A', key: 'context',
      name: '补一句背景，让读者跟上',
      english: fitMain(aBase),
      backTranslation: fam === 'none'
        ? '我昨天还发誓绝对不买。今天我有三个了。我的意志力真行。'
        : '昨天：绝对不买。今天：我有三个了。',
      kept: ['先拒绝后喜欢的反转', '轻松自嘲', '数量造成的笑点'],
      tradeoff: [
        fam === 'none' ? '补了一句自嘲收尾，比原文多一句' : '保持两段式，不额外解释',
        '没有点明买的是什么，和原文一致',
      ],
      note: '用时间对立直接承载反转，最接近原文节奏。',
    },
    {
      id: 'B', key: 'scenario',
      name: '改用具体情景，保留情绪或反转',
      english: fitMain(bBase),
      backTranslation: scene === 'brand'
        ? '周一我把它列进了「绝对不买」清单。周二我买了第三个。'
        : '我跟所有人说我绝对不会买。现在我桌上有三个。',
      kept: ['反转结构', '自嘲', '行动与宣言的对比'],
      tradeoff: [
        '把「昨天 / 今天」换成了更具体的情景，时间描述略有变化',
        scene === 'brand' ? '引入了「清单」这一情景元素' : '引入了「桌上」这一场景位置',
      ],
      note: '情景化后更像真人发言，但增加了原文没有的场景细节，需要你确认是否接受。',
    },
    {
      id: 'C', key: 'keep-term',
      name: '保留中文词，并加简短英文解释',
      english: fitMain('Yesterday I said never. Today I own three. 真香.'),
      backTranslation: '昨天我说绝不。今天我有三个。真香。',
      kept: ['中文原词', '反转', '自嘲'],
      tradeoff: ['需要配一行词条解释，读者多一次停顿'],
      note: '适合长期接触中文社区的读者；对完全不了解的读者建议搭配解释一起发。',
      glossary: {
        term: '真香',
        pinyin: 'zhēn xiāng',
        gloss: 'Literally "smells great." Online, it marks the moment you eat your own words and admit you love the thing you rejected.',
      },
    },
  ];
};

zhenxiang.buildReading = function (input, isVariant) {
  if (isVariant) {
    return {
      understood: 'Someone just baked bread and is enjoying how good it smells right now.',
      tone: 'Warm, relaxed, a small pleasant moment.',
      questions: ['Did they bake it themselves, or buy it fresh?'],
      checks: [
        { intentId: 'literal-praise', label: '字面称赞食物香味', status: 'delivered', note: '读者读到的是真实的香味描述。' },
        { intentId: 'warm-moment', label: '分享一个舒服的小瞬间', status: 'delivered', note: '语气被读成放松愉快。' },
      ],
    };
  }
  const strategy = input.strategyKey || 'context';
  const fam = input.familiarity;
  if (strategy === 'keep-term' && fam === 'none') {
    return {
      understood: 'Someone bought three of something after saying they would not. The last word 真香 is unclear to me.',
      tone: 'Probably joking, but I am not certain whether they regret it or enjoy it.',
      questions: ['What does 真香 mean here?', 'Are they happy about owning three, or complaining?'],
      checks: [
        { intentId: 'reversal', label: '先拒绝后喜欢的反转', status: 'partial', note: '反转读到了，但结论靠中文词承载，读者停在这里。' },
        { intentId: 'self-mock', label: '轻松自嘲', status: 'missing', note: '自嘲语气没有传达，读者无法判断情绪方向。' },
      ],
    };
  }
  if (strategy === 'scenario') {
    return {
      understood: 'They publicly refused to buy this thing, then bought three of them anyway.',
      tone: 'Self-mocking and amused at their own inconsistency.',
      questions: ['What is the product?', 'Is the "list" a real list or a joke?'],
      checks: [
        { intentId: 'reversal', label: '先拒绝后喜欢的反转', status: 'delivered', note: '宣言与行动的对立很清楚。' },
        { intentId: 'self-mock', label: '轻松自嘲', status: 'delivered', note: '读者明确读到在笑自己。' },
        { intentId: 'product-good', label: '东西确实好用', status: 'missing', note: '读者只看到买了，没读到好用；原文也没说，属于预期内。' },
      ],
    };
  }
  return {
    understood: 'They said they would never buy this, and now they own three of them.',
    tone: fam === 'none'
      ? 'Clearly self-mocking — they are laughing at their own willpower.'
      : 'Dry and amused, a quick jab at themselves.',
    questions: ['What exactly did they buy?', fam === 'none' ? null : 'Is "三个" meant literally, or just "a lot"?'].filter(Boolean),
    checks: [
      { intentId: 'reversal', label: '先拒绝后喜欢的反转', status: 'delivered', note: '时间对立让反转直接成立。' },
      { intentId: 'self-mock', label: '轻松自嘲', status: fam === 'none' ? 'delivered' : 'partial', note: fam === 'none' ? '补的自嘲收尾让语气明确。' : '语气偏干，自嘲需要读者自己体会。' },
      { intentId: 'product-good', label: '东西确实好用', status: 'missing', note: '读者没读到好用这层；如需保留请换策略或补一句。' },
    ],
  };
};

/* ============================================================
 * 关卡二「搭子」：语境缺口 = 关系边界容易被读者自动升级
 * ============================================================ */
const dazi = {
  id: 'dazi',
  title: '搭子',
  badge: '关卡二',
  sourceText: '周六找个看展搭子，看完各回各家。',
  variantTexts: [],
  gapType: '关系边界与社交默认值',
  teaser: '一次活动的邀请，难点在「搭子」不等于约会，也不等于长期朋友。',
  literalPathNote: null,
  inspectorLines: {
    inspect: '你想带走的是这个词，还是它后面的那点情绪？「搭子」划的是边界，不是关系。',
    strategy: '「各回各家」是你主动加的护栏，别让英文把它拆了。',
    reading: '边界守住了，读者没有自己加戏。',
  },

  buildIntentOptions() {
    return [
      { id: 'one-off', label: '只约一次活动', editable: true, preset: true },
      { id: 'no-romance', label: '不暗示恋爱关系', editable: true, preset: true },
      { id: 'casual', label: '语气轻松不正式', editable: true },
      { id: 'shared-interest', label: '基于共同兴趣', editable: true },
    ];
  },

  buildFindings(input) {
    const fam = input.familiarity;
    const findings = [
      {
        id: 'd1',
        span: '搭子',
        severity: 'high',
        kind: 'finding',
        readings: [
          '直译成 partner / companion 时，英文读者容易读成约会对象或固定伙伴。',
          '原意是「只为某件具体事临时结伴」，关系不延伸到事情之外。',
        ],
        missing: '缺少「关系范围仅限这一次活动」的限定。',
        suggestion: '用 buddy 搭配具体活动（art buddy / exhibition buddy），并保留时间限定。',
        why: {
          basis: [
            '「搭子」在构词上绑定具体活动，前面必须带活动名（看展搭子、饭搭子）。',
            '英文 partner 默认指向长期或亲密关系，与原词的临时性冲突。',
          ],
          notice: '原创演示样例，尚未连接资料检索',
        },
      },
      {
        id: 'd2',
        span: '看完各回各家',
        severity: 'high',
        kind: 'finding',
        readings: [
          '这句常被当作可省略的补充，一删关系边界立刻松掉。',
          '原意是明确的礼貌护栏：活动结束就各自回家，不安排后续。',
        ],
        missing: '缺少「不进入后续社交」的明示；省略后读者会默认可以一起吃饭或继续聊。',
        suggestion: '必须保留，可译为 just the exhibition, then we each head home 一类直接表述。',
        why: {
          basis: [
            '「各回各家」是对预期的主动管理，属于用户选定的关系边界。',
            '英文社交邀约默认包含延伸活动，不写明就会被补上。',
          ],
          notice: '原创演示样例，尚未连接资料检索',
        },
      },
      {
        id: 'd3',
        span: '周六',
        severity: 'low',
        kind: 'question',
        readings: ['读者不知道是本周六还是泛指周六。'],
        missing: '缺少具体日期；跨时区发布时歧义更明显。',
        suggestion: '按发布时间补成 this Saturday，或写明日期。',
        question: '这里指的是本周六吗？需要我在英文里写成 this Saturday 吗？',
        why: {
          basis: ['原文只有「周六」，没有日期信息，不可替你推断。'],
          notice: '原创演示样例，尚未连接资料检索',
        },
      },
    ];
    if (fam === 'none') {
      findings.push({
        id: 'd4',
        span: '整句意图',
        severity: 'medium',
        kind: 'finding',
        readings: ['对中文社交文化不了解的读者，可能把公开征集同伴读成相亲或商业活动招募。'],
        missing: '缺少「这是普通爱好者的临时邀约」这一身份信号。',
        suggestion: '加一个轻量限定（Anyone up for…），把它定位成开放式轻邀请。',
        why: {
          basis: ['已选读者熟悉程度为「几乎不了解中文文化」，公开征集同伴的社交惯例需要显式说明。'],
          notice: '原创演示样例，尚未连接资料检索',
        },
      });
    }
    return findings;
  },
};

dazi.buildStrategies = function (input) {
  const scene = input.scene;
  const fam = input.familiarity;
  const aBase = fam === 'none'
    ? 'Looking for someone to see an exhibition with this Saturday. Just for the show — we each head home afterwards. No strings attached.'
    : 'Looking for someone to see an exhibition with this Saturday. Just the show, then we each head home.';
  return [
    {
      id: 'A', key: 'context',
      name: '补一句背景，让读者跟上',
      english: fitMain(aBase),
      backTranslation: fam === 'none'
        ? '想找个人本周六一起看展。就看展——结束后各回各家。没有别的意思。'
        : '想找个人本周六一起看展。就看展，然后各回各家。',
      kept: ['只约一次活动', '不暗示恋爱', '各回各家的边界'],
      tradeoff: [
        fam === 'none' ? '补了 No strings attached，比原文直白' : '保持原文的简短',
        '把「周六」明确成 this Saturday',
      ],
      note: '直接把边界写成英文句子，误读空间最小。',
    },
    {
      id: 'B', key: 'scenario',
      name: '改用具体情景，保留情绪',
      english: fitMain(
        scene === 'brand'
          ? 'Saturday plan: one exhibition, one art buddy, zero follow-up dinner. Anyone in?'
          : 'Anyone up for an exhibition this Saturday? Just an art buddy for the afternoon.',
      ),
      backTranslation: scene === 'brand'
        ? '周六计划：一个展，一个看展搭子，不含饭局。有人来吗？'
        : '有人本周六想看展吗？就下午做个看展搭子。',
      kept: ['轻松语气', '一次性活动', '共同兴趣'],
      tradeoff: [
        scene === 'brand' ? '用了清单式的俏皮结构，比原文活跃' : '把范围具体成「下午」，原文没写时段',
        '「各回各家」改成隐含表达，强度略低于原文',
      ],
      note: '更像真人发帖。注意边界从明示变成隐含，若你很在意请选 A。',
    },
    {
      id: 'C', key: 'keep-term',
      name: '保留中文词，并加简短英文解释',
      english: fitMain('Looking for a 搭子 for an exhibition this Saturday — then we each head home.'),
      backTranslation: '本周六想找个看展搭子——结束后各回各家。',
      kept: ['中文原词', '活动限定', '各回各家'],
      tradeoff: ['读者需要看解释才能理解 搭子', '句子里混了中文，品牌场景需评估'],
      note: '适合愿意学新词的读者；解释里会写明不含恋爱含义。',
      glossary: {
        term: '搭子',
        pinyin: 'dā zi',
        gloss: 'A partner for one specific activity only — an exhibition, a meal, a gym session. Not a date, not a close friend. The bond ends when the activity does.',
      },
    },
  ];
};

dazi.buildReading = function (input) {
  const strategy = input.strategyKey || 'context';
  const fam = input.familiarity;
  if (strategy === 'keep-term') {
    return {
      understood: 'They want company for an exhibition on Saturday. 搭子 is a word I do not know.',
      tone: fam === 'high' ? 'Casual and clear about keeping it light.' : 'Casual, but I am unsure how close this person wants to get.',
      questions: ['What is a 搭子 exactly?', fam === 'high' ? null : 'Is this a date?'].filter(Boolean),
      checks: [
        { intentId: 'one-off', label: '只约一次活动', status: 'delivered', note: '「各回各家」保留后，一次性很清楚。' },
        { intentId: 'no-romance', label: '不暗示恋爱关系', status: fam === 'high' ? 'delivered' : 'partial', note: fam === 'high' ? '读者认得这个词，边界成立。' : '读者仍在问是不是约会，需要配解释发出。' },
      ],
    };
  }
  if (strategy === 'scenario') {
    return {
      understood: 'They are inviting people to join them at an exhibition on Saturday afternoon, casually.',
      tone: 'Friendly and low-pressure.',
      questions: ['Would we get dinner after?', 'How many people are they looking for?'],
      checks: [
        { intentId: 'one-off', label: '只约一次活动', status: 'partial', note: '读者还在问要不要吃饭，说明「各回各家」被弱化了。' },
        { intentId: 'no-romance', label: '不暗示恋爱关系', status: 'delivered', note: '没有被读成约会。' },
        { intentId: 'casual', label: '语气轻松不正式', status: 'delivered', note: '语气传达到了。' },
      ],
    };
  }
  return {
    understood: 'They want one person to join them at an exhibition this Saturday, and the plan ends when the exhibition ends.',
    tone: 'Polite, relaxed, deliberately low-commitment.',
    questions: ['Which exhibition?', 'Where should we meet?'],
    checks: [
      { intentId: 'one-off', label: '只约一次活动', status: 'delivered', note: '读者明确知道活动结束关系就结束。' },
      { intentId: 'no-romance', label: '不暗示恋爱关系', status: 'delivered', note: '读者没有做任何恋爱推断。' },
      { intentId: 'casual', label: '语气轻松不正式', status: fam === 'none' ? 'partial' : 'delivered', note: fam === 'none' ? '补的 No strings attached 略显正式。' : '语气自然。' },
    ],
  };
};

/* ============================================================
 * 关卡三「打工人」：语境缺口 = 群体自称带来的共同体自嘲
 * ============================================================ */
const dagongren = {
  id: 'dagongren',
  title: '打工人',
  badge: '关卡三',
  sourceText: '早八打工人，靠一杯奶茶续命。',
  variantTexts: [],
  gapType: '群体自称与夸张修辞',
  teaser: '自然的英文版本很好写，难点在群体自嘲的味道会悄悄流失。',
  literalPathNote: null,
  inspectorLines: {
    inspect: '「打工人」是你把自己归进了一群人里，不只是「我上班」。这点最容易在英文里掉。',
    strategy: '自然和有味道，这轮你只能偏一个，我把差别摆给你看。',
    reading: '读起来顺了，但那点集体自嘲淡了一些，你自己定值不值。',
  },

  buildIntentOptions() {
    return [
      { id: 'self-mock', label: '轻松自嘲，不是真抱怨', editable: true, preset: true },
      { id: 'group-identity', label: '把自己归入上班族群体', editable: true, preset: true },
      { id: 'small-comfort', label: '奶茶带来的小安慰', editable: true },
      { id: 'early-pain', label: '早起确实难受', editable: true },
    ];
  },

  buildFindings(input) {
    const fam = input.familiarity;
    const findings = [
      {
        id: 'g1',
        span: '打工人',
        severity: 'high',
        kind: 'finding',
        readings: [
          '直译 worker / laborer 会指向体力劳动或劳资议题，与原意不符。',
          '原意是上班族对自己的一种集体自称，自嘲中带着「大家都这样」的认同。',
        ],
        missing: '缺少「这是一群人共同的处境」这层归属感；英文第一人称单数会把它变成个人抱怨。',
        suggestion: '不直译身份名词。要保留群体感时，用 we / all of us 这类集体主语承载。',
        why: {
          basis: [
            '「打工人」是自称而非他称，核心功能是把自己放进共同处境。',
            '英文 worker 的默认语域偏劳动关系，缺少自嘲色彩。',
          ],
          notice: '原创演示样例，尚未连接资料检索',
        },
      },
      {
        id: 'g2',
        span: '续命',
        severity: 'medium',
        kind: 'finding',
        readings: [
          '字面是「延长生命」，直译成 keeps me alive 会显得夸张到像真的在求生。',
          '原意是夸张修辞：没有这杯就撑不过上午，带玩笑成分。',
        ],
        missing: '缺少「这是夸张玩笑」的信号；英文读者对夸张的容忍度与中文不同。',
        suggestion: 'keeps me going 更自然但削弱夸张；keeps me alive 保留夸张但需要语境托住。',
        why: {
          basis: [
            '「续命」在日常语里是高频夸张用法，不表达真实健康状况。',
            '是否保留夸张会直接改变语气强度，属于需要你选择的取舍。',
          ],
          notice: '原创演示样例，尚未连接资料检索',
        },
      },
      {
        id: 'g3',
        span: '早八',
        severity: 'medium',
        kind: 'finding',
        readings: [
          '「早八」是简称，既指八点开始，也带着「这个时间不合理」的怨气。',
          '只译 at eight 会变成中性的时间陈述。',
        ],
        missing: '缺少「八点对我来说太早了」这层态度。',
        suggestion: '保留时间点，并让句子结构本身透出负担感，不要只陈述时间。',
        why: {
          basis: ['「早八」的「早」已经是评价，不是单纯时间限定。'],
          notice: '原创演示样例，尚未连接资料检索',
        },
      },
    ];
    if (fam === 'none') {
      findings.push({
        id: 'g4',
        span: '奶茶',
        severity: 'low',
        kind: 'question',
        readings: ['奶茶在不同市场指向不同饮品（珍珠奶茶 / 港式奶茶 / 普通奶茶）。'],
        missing: '原文没有写具体类型。',
        suggestion: '按你实际喝的来定；系统不会替你指定品类。',
        question: '这里的奶茶需要写成 bubble tea，还是保持 milk tea？',
        why: {
          basis: ['原文只写「奶茶」，无法推断具体品类。'],
          notice: '原创演示样例，尚未连接资料检索',
        },
      });
    }
    return findings;
  },
};

dagongren.buildStrategies = function (input) {
  const scene = input.scene;
  const fam = input.familiarity;
  return [
    {
      id: 'A', key: 'context',
      name: '补一句背景，让读者跟上',
      english: fitMain(
        fam === 'none'
          ? 'Work starts at eight. Bubble tea keeps me going. Same story for everyone on the morning shift.'
          : 'Work starts at eight. Bubble tea keeps me going.',
      ),
      backTranslation: fam === 'none'
        ? '八点上班。奶茶让我撑住。早班的人都一样。'
        : '八点上班。奶茶让我撑住。',
      kept: ['早起的负担', '奶茶的安慰', fam === 'none' ? '群体共同处境' : null].filter(Boolean),
      tradeoff: [
        '这个版本读起来最自然，但群体自嘲的味道比原文淡：「打工人」的集体自称没有直接对应物。',
        fam === 'none' ? '补的第三句把群体感说明白了，代价是比原文长一句。' : '没有补群体说明，「打工人」那层基本流失。',
      ],
      note: '自然度优先。如果你更在意那股集体自嘲，请看策略 B 或 C。',
      flavorLoss: fam !== 'none',
    },
    {
      id: 'B', key: 'scenario',
      name: '改用具体情景，保留情绪或反转',
      english: fitMain(
        scene === 'brand'
          ? 'Eight a.m. shift. One cup of bubble tea between me and total collapse. We all run on this.'
          : 'Eight a.m. and I am running on one cup of bubble tea. All of us on the early shift know this feeling.',
      ),
      backTranslation: scene === 'brand'
        ? '早八班。一杯奶茶挡在我和彻底垮掉之间。我们都是靠这个活着。'
        : '早上八点，我全靠一杯奶茶撑着。早班的人都懂这种感觉。',
      kept: ['群体自嘲', '夸张修辞', '早起的负担', '奶茶的安慰'],
      tradeoff: [
        '用 we / all of us 把群体感补回来，比原文多出一个集体指称。',
        '夸张程度接近原文的「续命」，但句子更长。',
      ],
      note: '这一版把「打工人」的集体味道显式还原，代价是句子变长、略微高调。',
      flavorLoss: false,
    },
    {
      id: 'C', key: 'keep-term',
      name: '保留中文词，并加简短英文解释',
      english: fitMain('早八打工人 here. Bubble tea is the only reason I am still upright.'),
      backTranslation: '我就是个早八打工人。全靠奶茶我才还站着。',
      kept: ['中文原词', '群体自称', '夸张修辞', '自嘲'],
      tradeoff: ['读者需要看一行解释', '中英混排，品牌场景需评估是否合适'],
      note: '最大程度保住原词的集体自嘲，解释里说明它不是劳资语境。',
      glossary: {
        term: '打工人',
        pinyin: 'dǎ gōng rén',
        gloss: 'A self-deprecating way office workers describe themselves — "just someone working for a paycheck." It signals shared exhaustion, not a labour dispute.',
      },
      flavorLoss: false,
    },
  ];
};

dagongren.buildReading = function (input) {
  const strategy = input.strategyKey || 'context';
  const fam = input.familiarity;
  if (strategy === 'scenario') {
    return {
      understood: 'They start work at eight in the morning and rely on bubble tea to get through it — and they are saying this is a shared experience among early-shift workers.',
      tone: 'Tired but joking, with a sense of "we are all in this together."',
      questions: ['Is the early shift mandatory?', 'How many cups a day?'],
      checks: [
        { intentId: 'self-mock', label: '轻松自嘲，不是真抱怨', status: 'delivered', note: '读者读成了玩笑，不是投诉。' },
        { intentId: 'group-identity', label: '把自己归入上班族群体', status: 'delivered', note: 'all of us 让群体感成立。' },
        { intentId: 'small-comfort', label: '奶茶带来的小安慰', status: 'delivered', note: '奶茶的作用很清楚。' },
      ],
    };
  }
  if (strategy === 'keep-term') {
    return {
      understood: 'They describe themselves with a Chinese phrase I do not know, and say bubble tea is what keeps them upright at an eight a.m. job.',
      tone: 'Humorous and exaggerated on purpose.',
      questions: ['What does 早八打工人 mean?', fam === 'high' ? null : 'Is this a complaint about their employer?'].filter(Boolean),
      checks: [
        { intentId: 'self-mock', label: '轻松自嘲，不是真抱怨', status: fam === 'high' ? 'delivered' : 'partial', note: fam === 'high' ? '读者认得这个词，自嘲成立。' : '读者在问是不是抱怨雇主，需要配解释发出。' },
        { intentId: 'group-identity', label: '把自己归入上班族群体', status: fam === 'high' ? 'delivered' : 'partial', note: fam === 'high' ? '群体自称被识别。' : '群体感压在中文词里，未读出来。' },
      ],
    };
  }
  return {
    understood: 'They have an eight a.m. start and drink bubble tea to get through the morning.',
    tone: 'Mildly tired, matter-of-fact, lightly humorous.',
    questions: ['Do they do this every day?', 'Is eight a.m. unusually early where they live?'],
    checks: [
      { intentId: 'self-mock', label: '轻松自嘲，不是真抱怨', status: 'partial', note: '读成了平静陈述，自嘲的力度比原文弱。' },
      { intentId: 'group-identity', label: '把自己归入上班族群体', status: fam === 'none' ? 'partial' : 'missing', note: fam === 'none' ? '补的那句让读者知道是群体现象，但认同感仍弱。' : '读者只看到「我」，没有读到「我们这群人」。这是本策略的已知损失。' },
      { intentId: 'small-comfort', label: '奶茶带来的小安慰', status: 'delivered', note: '奶茶的安慰作用传达到了。' },
    ],
  };
};

export const fixtures = { zhenxiang, dazi, dagongren };

export const fixtureList = [zhenxiang, dazi, dagongren].map((f) => ({
  id: f.id,
  title: f.title,
  badge: f.badge,
  sourceText: f.sourceText,
  gapType: f.gapType,
  teaser: f.teaser,
  demoNotice: '原创演示样例',
}));

/* ============================================================
 * V3：三个大湾区品牌场景为主关卡，上面三个旧关卡保留为附加案例。
 * 合并后的集合供 demo-pipeline 匹配，旧记录仍可正常打开。
 * ============================================================ */
export const allFixtures = { ...brandFixtures, ...fixtures };

/** 首页主列表：只显示三个品牌场景，避免主界面变成模板列表。 */
export const primaryFixtureList = brandFixtureList;

/** 附加案例：旧关卡，默认折叠显示。 */
export const legacyFixtureList = fixtureList;
