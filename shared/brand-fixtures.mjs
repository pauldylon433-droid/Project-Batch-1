/**
 * V3 品牌演示关卡（原创虚构）
 * ------------------------------------------------------------------
 * 全部为本项目原创编写的虚构品牌场景，用于演示完整查验流程。
 *
 * 诚实边界（务必保持）：
 *   - 品牌、商品数据、读者反馈均为预设演示素材，不是真实客户或真实调研。
 *   - 演示模式不发起任何检索，findings 的依据只区分「作者提供」与「AI 推测」。
 *   - 演示推断只是该案例的一种可能理解，不代表所有英语读者都会这样读。
 *   - 修订后的试读结果由实际英文文本决定，不是写死的「改完一定变好」。
 */

const MAX_MAIN = 280;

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

/** 演示关卡统一的依据标注：没有检索，只有作者申报与模型推测。 */
const DEMO_NOTICE = '原创虚构品牌场景 / 预设演示数据';

/* ============================================================
 * 关卡一：深圳轻户外品牌
 * 文案：周末去野，给打工人放个风。
 * 查验重点：说话者身份、调侃对象、邀请语气
 * ============================================================ */
const shenzhenOutdoor = {
  id: 'sz-outdoor',
  title: '周末去野',
  badge: '关卡一',
  brand: '鹏野 PengYe（虚构品牌）',
  region: '深圳 · 轻户外',
  sourceText: '周末去野，给打工人放个风。',
  variantTexts: [],
  gapType: '说话者身份与调侃对象',
  teaser: '品牌发的一句邀请，难点在「打工人」是和读者站在一起，不是居高临下地指别人。',
  literalPathNote: null,
  demoNotice: DEMO_NOTICE,
  originNotice: '品牌、商品参数与读者反馈均为演示设定，非真实客户。',

  defaultPublisher: 'brand',
  defaultBackground: '深圳本地的轻户外装备品牌，主要客户是周末想出城透气的上班族。这条是品牌官方账号发的英文短帖。',

  /** 演示设定的商品事实：前后版本保持一致，仅用于演示事实核对 */
  demoFacts: [
    { id: 'sz-f1', text: '单人帐篷净重 1.8 kg', kind: 'number', demoPreset: true },
    { id: 'sz-f2', text: '说话的是品牌，不是某个员工个人', kind: 'relation', demoPreset: true },
  ],

  inspectorLines: {
    inspect: '「打工人」这三个字，是你把自己也算进去了。英文里一不小心就会变成在说别人。',
    strategy: '邀请的语气要留住，但别让品牌听起来像在替读者决定周末干什么。',
    reading: '读者接住了邀请，就看自嘲那层还在不在。',
    revision: '差的不是句子好坏，是读者不知道说这话的人站在哪一边。',
  },

  buildIntentOptions() {
    return [
      { id: 'sz-relax', label: '工作之余放松一下', editable: true, preset: true },
      { id: 'sz-selfmock', label: '轻松自嘲，和读者站一起', editable: true, preset: true },
      { id: 'sz-invite', label: '邀请一起去户外', editable: true },
      { id: 'sz-easy', label: '门槛很低，不用专业装备', editable: true },
    ];
  },

  buildAdjustable() {
    return [
      { id: 'sz-a1', label: '「去野」这个中文说法可以换成英文表达', allowed: true },
      { id: 'sz-a2', label: '句子顺序可以调整', allowed: true },
      { id: 'sz-a3', label: '可以补一句说明是谁在说话', allowed: true },
    ];
  },

  buildFindings(input) {
    const fam = input.familiarity;
    const findings = [
      {
        id: 'sz1',
        span: '打工人',
        severity: 'high',
        kind: 'finding',
        readings: [
          '直译成 workers / laborers 时，读者会以为品牌在谈论体力劳动者这一人群。',
          '原意是办公室上班族的群体自称，说话人把自己也算在里面，带自嘲。',
        ],
        missing: '缺少「我们也是其中一员」这层归属感，英文里容易变成品牌在指点别人。',
        suggestion: '用 we / us 之类的第一人称把品牌放进这群人里，不要用第三人称称呼读者。',
        why: {
          basis: [
            '「打工人」是群体自称，前面没有出现任何第三方对象。',
            '品牌账号发声时，人称选择直接决定读者感到被邀请还是被评价。',
          ],
          notice: DEMO_NOTICE,
        },
        basis: [
          { kind: 'author', text: '作者申报：说话的是品牌官方账号，面向周末想出城的上班族。' },
          { kind: 'model', text: 'AI 推测：第三人称翻译会把自嘲变成对读者的评价。' },
        ],
      },
      {
        id: 'sz2',
        span: '放个风',
        severity: 'medium',
        kind: 'finding',
        readings: [
          '字面是「放风」，英文直译会带监狱放风的联想。',
          '原意是从紧绷的工作里短暂抽身，轻松透口气。',
        ],
        missing: '缺少「短暂、轻松、不费劲」这层分寸，译重了会显得苦大仇深。',
        suggestion: '用 get some air / step out 一类轻量表达，不要用 escape from prison 式的强烈措辞。',
        why: {
          basis: [
            '「放个风」在口语里是轻量表达，「个」字进一步弱化了程度。',
            '品牌语境下过度强调「逃离」会把工作描述成压迫，超出原文分寸。',
          ],
          notice: DEMO_NOTICE,
        },
        basis: [
          { kind: 'model', text: 'AI 推测：direct translation of 放风 carries an unintended prison connotation.' },
        ],
      },
      {
        id: 'sz3',
        span: '周末去野',
        severity: 'low',
        kind: 'finding',
        readings: ['「去野」指去野外，不是「变野」；英文需要明确是户外活动。'],
        missing: '没有说明去哪里、做什么，读者不知道门槛高不高。',
        suggestion: '可以保留悬空，也可以补一个轻量场景；系统不会替你编造具体地点或商品。',
        why: {
          basis: ['原文未出现地点、时长或装备信息，不可推断。'],
          notice: DEMO_NOTICE,
        },
        basis: [
          { kind: 'author', text: '作者申报：主要客户是周末想出城透气的上班族。' },
        ],
      },
    ];
    if (fam === 'none') {
      findings.push({
        id: 'sz4',
        span: '整句语气',
        severity: 'medium',
        kind: 'finding',
        readings: ['几乎不了解中文语境的读者，可能把这句读成一句普通广告语，感觉不到自嘲。'],
        missing: '缺少让自嘲被识别的语气信号。',
        suggestion: '补一个轻量的共情信号，让读者知道品牌也在同一条船上。',
        why: {
          basis: ['已选读者熟悉程度为「几乎不了解中文文化」，群体自称需要显式信号。'],
          notice: DEMO_NOTICE,
        },
        basis: [
          { kind: 'model', text: 'AI 推测：读者熟悉度低时，群体自称的自嘲需要显式标记。' },
        ],
      });
    }
    return findings;
  },
};

shenzhenOutdoor.buildStrategies = function (input) {
  const fam = input.familiarity;
  const aBase = fam === 'none'
    ? 'Weekend plan: get out of the city for a bit. We work desk jobs too, and sometimes you just need air.'
    : 'Weekend plan: get out of the city for a bit. We all need to come up for air sometimes.';
  return [
    {
      id: 'A', key: 'context',
      name: '补一句背景，让读者跟上',
      english: fitMain(aBase),
      backTranslation: fam === 'none'
        ? '周末计划：出城待一会儿。我们也坐办公室，有时候就是需要透口气。'
        : '周末计划：出城待一会儿。我们都需要偶尔透口气。',
      kept: ['工作之余放松', '和读者站在一起', '邀请的语气'],
      tradeoff: [
        fam === 'none' ? '补了一句说明品牌也是上班族，比原文长' : '保持简短，自嘲靠 we 承载',
        '没有点明去哪里，和原文一致',
      ],
      note: '用第一人称把品牌放进「打工人」里，自嘲和邀请都不丢。',
    },
    {
      id: 'B', key: 'scenario',
      name: '改用具体情景，保留情绪',
      english: fitMain('Close the laptop on Friday. Open a tent on Saturday. That is the whole plan.'),
      backTranslation: '周五合上电脑。周六支起帐篷。计划就这么多。',
      kept: ['放松', '门槛低', '轻松语气'],
      tradeoff: [
        '把「打工人」换成了「合上电脑」这个动作，群体自称的味道变淡',
        '引入了帐篷这一具体物品，原文没有提到',
      ],
      note: '画面感更强，但自嘲从身份变成了动作，需要你确认是否接受。',
    },
    {
      id: 'C', key: 'keep-term',
      name: '保留中文词，并加简短英文解释',
      english: fitMain('打工人 weekend protocol: leave the city, find some air, go back Monday.'),
      backTranslation: '打工人的周末流程：离开城市，找点新鲜空气，周一再回去。',
      kept: ['中文原词', '群体自称', '轻松语气'],
      tradeoff: ['读者需要多读一行解释', '中文词对不熟悉的读者会造成停顿'],
      note: '适合长期接触中文社区的读者；对完全不了解的读者建议搭配解释一起发。',
      glossary: {
        term: '打工人',
        pinyin: 'dǎ gōng rén',
        gloss: 'A self-deprecating way office workers in China refer to themselves — "someone who works for a living." Saying it about yourself signals you are in the same boat, not above it.',
      },
    },
  ];
};

/**
 * 演示试读：根据实际英文文本判断读者会读到什么。
 * 不写死「修订后一定更好」——而是看文本里是否出现了承载自嘲的第一人称信号。
 */
shenzhenOutdoor.buildReading = function (input) {
  const english = String(input.finalEnglish ?? '');
  const lower = english.toLowerCase();
  // 是否出现把说话者纳入同一群体的信号
  const hasWeSignal = /\b(we|us|our)\b/.test(lower);
  const hasDeskSignal = /desk job|we work|same boat|office/.test(lower);
  const keptChinese = english.includes('打工人');

  if (keptChinese) {
    return {
      understood: 'A brand is describing a weekend routine for office workers: leave the city, get some air, return on Monday.',
      tone: 'Casual and friendly, though the Chinese phrase at the start is unclear to me.',
      questions: ['What does 打工人 mean?', 'Is this aimed at a specific group of people?'],
      checks: [
        { intentId: 'sz-relax', label: '工作之余放松一下', status: 'reflected', evidence: 'leave the city, find some air', note: '放松这层读者直接读到了。' },
        { intentId: 'sz-selfmock', label: '轻松自嘲，和读者站一起', status: 'uncertain', evidence: '', note: '自嘲由中文词承载，读者停在这里，无法判断语气。' },
      ],
    };
  }

  if (hasWeSignal && hasDeskSignal) {
    return {
      understood: 'An outdoor brand is suggesting a short trip out of the city, and saying that they are office workers too who need a break.',
      tone: 'Warm and self-aware — they are including themselves, not lecturing me.',
      questions: ['Where exactly would we go?'],
      checks: [
        { intentId: 'sz-relax', label: '工作之余放松一下', status: 'reflected', evidence: 'sometimes you just need air', note: '放松的意思清楚传达。' },
        { intentId: 'sz-selfmock', label: '轻松自嘲，和读者站一起', status: 'reflected', evidence: 'We work desk jobs too', note: '读者明确读到品牌把自己算了进去。' },
      ],
    };
  }

  if (hasWeSignal) {
    return {
      understood: 'An outdoor brand is suggesting people get out of the city on the weekend.',
      tone: 'Friendly and inclusive, though I am not sure who "we" refers to.',
      questions: ['Who is "we" here — the brand, or the customers?'],
      checks: [
        { intentId: 'sz-relax', label: '工作之余放松一下', status: 'reflected', evidence: 'come up for air', note: '放松读到了。' },
        { intentId: 'sz-selfmock', label: '轻松自嘲，和读者站一起', status: 'uncertain', evidence: 'We all need', note: '用了 we，但读者看不出品牌是否也是上班族。' },
      ],
    };
  }

  // 没有任何第一人称信号：自嘲最容易丢失的情况
  return {
    understood: 'An outdoor brand is telling office workers to go outside on the weekend.',
    tone: 'A bit instructional — like a company telling me what to do with my weekend.',
    questions: ['Is this aimed at me?', 'Who is making this suggestion?'],
    checks: [
      { intentId: 'sz-relax', label: '工作之余放松一下', status: 'reflected', evidence: 'go outside on the weekend', note: '放松的动作读到了。' },
      { intentId: 'sz-selfmock', label: '轻松自嘲，和读者站一起', status: 'not_reflected', evidence: '', note: '读者读成品牌在指导自己，没有感到对方也是同一群人。' },
    ],
  };
};

/** 演示修订建议：针对当前文本定位具体片段，做小范围修改。 */
shenzhenOutdoor.buildRevision = function (input) {
  const english = String(input.finalEnglish ?? '');
  const lower = english.toLowerCase();

  if (/we work desk jobs too/i.test(english)) {
    return {
      noChangeNeeded: true,
      note: '这一版已经把品牌放进了「打工人」里，演示数据中没有需要进一步修订的点。',
      proposals: [],
    };
  }

  // B 版：把动作化表达补回群体归属
  if (english.includes('Close the laptop on Friday')) {
    return {
      noChangeNeeded: false,
      note: '读者读到了放松，但没读到说话的人也是上班族。',
      proposals: [
        {
          id: 'sz-r1',
          targetSpan: 'That is the whole plan.',
          replacement: 'That is the whole plan. We need it as much as you do.',
          addressesIntentId: 'sz-selfmock',
          addressesLabel: '轻松自嘲，和读者站一起',
          reason: '补一句把品牌放进同一群人里，让自嘲有落点。这句只加在结尾，不改动前面的事实描述。',
        },
      ],
    };
  }

  if (/we all need to come up for air/i.test(english)) {
    return {
      noChangeNeeded: false,
      note: '用了 we，但读者看不出品牌是否也是上班族。',
      proposals: [
        {
          id: 'sz-r2',
          targetSpan: 'We all need to come up for air sometimes.',
          replacement: 'We work desk jobs too, and we all need to come up for air sometimes.',
          addressesIntentId: 'sz-selfmock',
          addressesLabel: '轻松自嘲，和读者站一起',
          reason: '把「我们也是上班族」写明，使 we 指向清楚。不新增商品信息。',
        },
      ],
    };
  }

  if (english.includes('打工人')) {
    return {
      noChangeNeeded: false,
      note: '中文词让读者停住了，自嘲没有传达。',
      proposals: [
        {
          id: 'sz-r3',
          targetSpan: '打工人 weekend protocol:',
          replacement: 'Weekend protocol for everyone with a desk job (us included):',
          addressesIntentId: 'sz-selfmock',
          addressesLabel: '轻松自嘲，和读者站一起',
          reason: '把中文词换成英文表达，并显式写出品牌也包含在内，避免读者卡在生词上。',
        },
      ],
    };
  }

  if (!/\b(we|us|our)\b/.test(lower)) {
    // 没有可靠的定位点时，在结尾补一句，而不是给出无法应用的空改动
    const trimmed = english.trim();
    const tail = trimmed.slice(-Math.min(30, trimmed.length));
    return {
      noChangeNeeded: false,
      note: '当前文本没有第一人称信号，读者会读成品牌在指导自己。',
      proposals: [
        {
          id: 'sz-r4',
          targetSpan: tail,
          replacement: `${tail} We work desk jobs too.`,
          addressesIntentId: 'sz-selfmock',
          addressesLabel: '轻松自嘲，和读者站一起',
          reason: '在结尾补一句，把品牌放进同一群人里，让自嘲有落点。不新增商品信息。',
        },
      ],
    };
  }

  return { noChangeNeeded: true, note: '演示数据中没有针对当前文本的进一步修订建议。', proposals: [] };
};

/* ============================================================
 * 关卡二：广州广式点心品牌
 * 文案：早茶搭子招募中，点心慢慢吃，话慢慢聊。
 * 查验重点：用餐与社交背景、活动伙伴的关系边界
 * ============================================================ */
const guangzhouDimsum = {
  id: 'gz-dimsum',
  title: '早茶搭子',
  badge: '关卡二',
  brand: '叹茶记 TanChaJi（虚构品牌）',
  region: '广州 · 广式点心',
  sourceText: '早茶搭子招募中，点心慢慢吃，话慢慢聊。',
  variantTexts: [],
  gapType: '关系边界与饮食文化背景',
  teaser: '一句招募，难点在「搭子」划的是边界，而英文读者容易自动升级成交友或约会。',
  literalPathNote: null,
  demoNotice: DEMO_NOTICE,
  originNotice: '品牌与读者反馈均为演示设定，非真实客户。演示推断只是该案例的一种可能理解。',

  defaultPublisher: 'brand',
  defaultBackground: '广州的广式点心品牌，想向英语读者介绍早茶这种「一起慢慢吃、慢慢聊」的体验。这条是品牌官方账号发的英文短帖。',

  demoFacts: [
    { id: 'gz-f1', text: '早茶是上午的餐饮场景，不是下午茶', kind: 'object', demoPreset: true },
    { id: 'gz-f2', text: '「搭子」只是一起吃这一顿的伙伴，不是交友或约会', kind: 'relation', demoPreset: true },
  ],

  inspectorLines: {
    inspect: '「搭子」划的是边界，不是关系。这条边界一松，读者就会自己加戏。',
    strategy: '早茶要解释，但别解释成一篇饮食文化科普。',
    reading: '读者接住了邀请，就看它有没有把这顿饭想成别的。',
    revision: '问题不在句子，在读者把「一起吃一顿」默认升级成了交朋友。',
  },

  buildIntentOptions() {
    return [
      { id: 'gz-slow', label: '慢节奏、不赶时间的体验', editable: true, preset: true },
      { id: 'gz-boundary', label: '只是这一顿的伙伴，关系边界清楚', editable: true, preset: true },
      { id: 'gz-invite', label: '欢迎陌生人来', editable: true },
      { id: 'gz-culture', label: '介绍早茶这种吃法', editable: true },
    ];
  },

  buildAdjustable() {
    return [
      { id: 'gz-a1', label: '「搭子」可以换成英文表达', allowed: true },
      { id: 'gz-a2', label: '可以补一句解释早茶是什么', allowed: true },
      { id: 'gz-a3', label: '两个「慢慢」的重复结构可以调整', allowed: true },
    ];
  },

  buildFindings(input) {
    const findings = [
      {
        id: 'gz1',
        span: '搭子',
        severity: 'high',
        kind: 'finding',
        readings: [
          '译成 buddy / partner / companion 时，读者可能理解为长期朋友，甚至约会对象。',
          '原意是「只一起做这一件事」的临时伙伴，做完就各自回去，关系不延伸。',
        ],
        missing: '缺少「范围仅限这一顿」的边界说明。',
        suggestion: '明确写出这是一次性的同桌，不承诺后续关系；不要用 date 或 new friends 这类表达。',
        why: {
          basis: [
            '「搭子」的核心是限定共同活动范围，不建立长期关系。',
            '品牌招募语境下，边界不写清楚会让读者误判社交压力。',
          ],
          notice: DEMO_NOTICE,
        },
        basis: [
          { kind: 'author', text: '作者申报：「搭子」只是一起吃这一顿的伙伴，不是交友或约会。' },
          { kind: 'model', text: 'AI 推测：英文缺少对应概念，读者会按最接近的社交词去理解。' },
        ],
      },
      {
        id: 'gz2',
        span: '早茶',
        severity: 'medium',
        kind: 'finding',
        readings: [
          '直译 morning tea 时，读者可能以为只是喝茶，不知道有点心。',
          '也可能被读成英式下午茶，时间和内容都对不上。',
        ],
        missing: '缺少「上午的一餐，有茶也有点心，可以坐很久」这层说明。',
        suggestion: '补一句极简说明，或保留 yum cha 并加解释；不要写成饮食文化长文。',
        why: {
          basis: [
            '早茶同时包含时间（上午）、内容（茶与点心）和时长（久坐）三层信息。',
            '英文的 morning tea 不覆盖点心与久坐这两层。',
          ],
          notice: DEMO_NOTICE,
        },
        basis: [
          { kind: 'author', text: '作者申报：早茶是上午的餐饮场景，不是下午茶。' },
          { kind: 'model', text: 'AI 推测：morning tea 的英文默认含义不包含点心与久坐。' },
        ],
      },
      {
        id: 'gz3',
        span: '点心慢慢吃，话慢慢聊',
        severity: 'low',
        kind: 'finding',
        readings: ['两个「慢慢」构成对仗，英文直接重复 slowly 会显得啰嗦。'],
        missing: '节奏感是这句的重点，直译会丢掉对仗带来的松弛感。',
        suggestion: '用英文自己的节奏表达从容，不必逐字对应两个「慢慢」。',
        why: {
          basis: ['中文对仗依赖字数与重复，英文更依赖句式与停顿。'],
          notice: DEMO_NOTICE,
        },
        basis: [
          { kind: 'model', text: 'AI 推测：逐字重复 slowly 在英文中会降低可读性。' },
        ],
      },
    ];
    if (input.familiarity === 'none') {
      findings.push({
        id: 'gz4',
        span: '招募中',
        severity: 'medium',
        kind: 'finding',
        readings: ['不了解中文语境的读者，可能把「招募」读成正式报名或付费活动。'],
        missing: '缺少「轻松、开放、随时可以来」这层语气。',
        suggestion: '用轻量的邀请语气，不要用 recruitment / registration 这类正式词。',
        why: {
          basis: ['「招募中」在中文社交语境里是轻量说法，不等同于正式招聘流程。'],
          notice: DEMO_NOTICE,
        },
        basis: [
          { kind: 'model', text: 'AI 推测：recruitment 在英文中偏正式，会提高读者的心理门槛。' },
        ],
      });
    }
    return findings;
  },
};

guangzhouDimsum.buildStrategies = function (input) {
  const fam = input.familiarity;
  // A 版刻意写成一个自然但丢了边界的初稿：读者会把「搭子」升级成交友，
  // 由此进入「首次试读 → 修订 → 重新试读」的完整对照流程。
  const aBase = fam === 'none'
    ? 'Looking for someone to join us for yum cha — a long, slow morning meal of tea and dim sum.'
    : 'Looking for someone to join us for yum cha. Tea, dim sum, and no rush.';
  return [
    {
      id: 'A', key: 'context',
      name: '补一句背景，让读者跟上',
      english: fitMain(aBase),
      backTranslation: fam === 'none'
        ? '找人一起叹早茶——一顿漫长缓慢的早晨，有茶也有点心。'
        : '找人一起叹早茶。茶、点心，不赶时间。',
      kept: ['慢节奏', '欢迎陌生人', '早茶的内容'],
      tradeoff: [
        fam === 'none' ? '补了早茶的说明，比原文长' : '保持简短，早茶只用 yum cha 带过',
        '「搭子」换成了描述性表达，关系边界没有写进英文',
      ],
      note: '节奏和内容都在，但没有点明关系只限这一顿，边界有被读者升级的风险。',
    },
    {
      id: 'B', key: 'scenario',
      name: '改用具体情景，保留情绪',
      english: fitMain('Two hours, one pot of tea, as many baskets as you want. You go home after. That is the whole arrangement.'),
      backTranslation: '两个小时，一壶茶，想点多少笼都行。吃完各回各家。安排就这些。',
      kept: ['慢节奏', '关系边界清楚', '没有后续压力'],
      tradeoff: [
        '引入了「两个小时」这一具体时长，原文没有提到',
        '没有出现早茶这个名称，文化信息变弱',
      ],
      note: '边界最清楚的一版，但加入了原文没有的时长，需要你确认是否接受。',
    },
    {
      id: 'C', key: 'keep-term',
      name: '保留中文词，并加简短英文解释',
      english: fitMain('早茶搭子 wanted. Tea, dim sum, slow conversation. Just this one meal.'),
      backTranslation: '招早茶搭子。茶、点心、慢慢聊。就这一顿。',
      kept: ['中文原词', '慢节奏', '边界'],
      tradeoff: ['读者需要多读一行解释', '中文词会让不熟悉的读者停顿'],
      note: '适合长期接触中文社区的读者；对完全不了解的读者建议搭配解释一起发。',
      glossary: {
        term: '搭子',
        pinyin: 'dā zi',
        gloss: 'Someone you do one specific activity with — a meal, a show, a gym session — and nothing more. The word itself marks the boundary: it is not a friendship or a date.',
      },
    },
  ];
};

guangzhouDimsum.buildReading = function (input) {
  const english = String(input.finalEnglish ?? '');
  const lower = english.toLowerCase();
  const hasBoundary = /just this one meal|you go home after|no plans after|that is the whole arrangement/i.test(english);
  const keptChinese = english.includes('搭子');
  const glossShown = Boolean(input.includeGlossForReader && input.visibleGloss);

  if (keptChinese && !glossShown) {
    return {
      understood: 'A place is inviting people to join them for tea and dim sum. The Chinese words at the start are unclear to me.',
      tone: 'Relaxed and welcoming, but I am not sure what kind of invitation this is.',
      questions: ['What does 早茶搭子 mean?', 'Is this a group event or a one-on-one thing?'],
      checks: [
        { intentId: 'gz-slow', label: '慢节奏、不赶时间的体验', status: 'reflected', evidence: 'slow conversation', note: '慢节奏传达到了。' },
        { intentId: 'gz-boundary', label: '只是这一顿的伙伴，关系边界清楚', status: 'uncertain', evidence: 'Just this one meal', note: '有边界提示，但读者仍不确定这是什么性质的邀请。' },
      ],
    };
  }

  if (hasBoundary) {
    return {
      understood: 'A restaurant is inviting someone to share one long, unhurried morning meal of tea and dim sum, with no expectation of meeting again.',
      tone: 'Calm and low-pressure — it is clearly just about the meal itself.',
      questions: ['Do I need to book in advance?'],
      checks: [
        { intentId: 'gz-slow', label: '慢节奏、不赶时间的体验', status: 'reflected', evidence: 'long, unhurried morning meal', note: '慢节奏清楚传达。' },
        { intentId: 'gz-boundary', label: '只是这一顿的伙伴，关系边界清楚', status: 'reflected', evidence: 'no expectation of meeting again', note: '读者明确读到关系只限这一顿。' },
      ],
    };
  }

  // 没有边界信号：读者容易把它升级成交友邀请
  return {
    understood: 'A restaurant is looking for people to become regular tea companions and make new friends over dim sum.',
    tone: 'Friendly and social — it sounds like they want to build a community of regulars.',
    questions: ['Is this a recurring meetup?', 'Am I expected to keep in touch afterwards?'],
    checks: [
      { intentId: 'gz-slow', label: '慢节奏、不赶时间的体验', status: 'reflected', evidence: 'over dim sum', note: '慢节奏读到了。' },
      { intentId: 'gz-boundary', label: '只是这一顿的伙伴，关系边界清楚', status: 'shifted', evidence: 'become regular tea companions and make new friends', note: '读者把一次性的同桌理解成了持续的朋友关系，边界被升级了。' },
    ],
  };
};

guangzhouDimsum.buildRevision = function (input) {
  const english = String(input.finalEnglish ?? '');
  const hasBoundary = /just this one meal|you go home after|no plans after|that is the whole arrangement/i.test(english);
  const glossShown = Boolean(input.includeGlossForReader && input.visibleGloss);

  // 中文词优先判断：读者卡在生词上时，即使文本里已有边界句，
  // 边界也没有被真正接住，仍需要修订。
  if (english.includes('搭子') && !glossShown) {
    return {
      noChangeNeeded: false,
      note: '读者卡在中文词上，边界没有被稳稳接住。',
      proposals: [
        {
          id: 'gz-r1',
          targetSpan: '早茶搭子 wanted.',
          replacement: 'Looking for one person to share a yum cha table.',
          addressesIntentId: 'gz-boundary',
          addressesLabel: '只是这一顿的伙伴，关系边界清楚',
          reason: '把中文词换成描述性表达，让读者不依赖生词也能理解范围。后面的边界句保持不变。',
        },
      ],
    };
  }

  if (hasBoundary) {
    return {
      noChangeNeeded: true,
      note: '这一版已经写清了「只限这一顿」，演示数据中没有需要进一步修订的点。',
      proposals: [],
    };
  }

  // 没有边界句时，在结尾补一句明确范围的话。
  // targetSpan 取末尾的实际片段，保证能在当前文本中逐字定位。
  const trimmed = english.trim();
  const tail = trimmed.slice(-Math.min(30, trimmed.length));
  return {
    noChangeNeeded: false,
    note: '读者把一次性的同桌理解成了长期朋友关系。',
    proposals: [
      {
        id: 'gz-r2',
        targetSpan: tail,
        replacement: `${tail} Just this one meal — no plans after.`,
        addressesIntentId: 'gz-boundary',
        addressesLabel: '只是这一顿的伙伴，关系边界清楚',
        reason: '在结尾补一句明确范围的话，把关系限定在这一顿。不新增商品或活动信息。',
      },
    ],
  };
};

/* ============================================================
 * 关卡三：佛山家居品牌
 * 文案：小户型，也要住得有排面。
 * 查验重点：态度与商品信息的区分，避免改写新增尺寸、材质、功能或效果
 * ============================================================ */
const foshanHome = {
  id: 'fs-home',
  title: '住得有排面',
  badge: '关卡三',
  brand: '阔屋 KuoWu（虚构品牌）',
  region: '佛山 · 家居',
  sourceText: '小户型，也要住得有排面。',
  variantTexts: [],
  gapType: '态度表达与商品信息的边界',
  teaser: '一句态度宣言，难点在英文很容易顺手添上原文没有的尺寸、材质或效果承诺。',
  literalPathNote: null,
  demoNotice: DEMO_NOTICE,
  originNotice: '品牌与读者反馈均为演示设定，非真实客户。',

  defaultPublisher: 'brand',
  defaultBackground: '佛山的家居品牌，主要客户住在面积不大的城市公寓里。这条是品牌官方账号发的英文短帖，只表达态度，不介绍具体商品。',

  demoFacts: [
    { id: 'fs-f1', text: '这条不提任何具体尺寸、材质或价格', kind: 'object', demoPreset: true },
    { id: 'fs-f2', text: '「有排面」是生活氛围，不是商品功能承诺', kind: 'relation', demoPreset: true },
  ],

  inspectorLines: {
    inspect: '「有排面」是态度，不是参数。英文一顺手就会写成某种具体承诺。',
    strategy: '三版都要守住一条线：原文没说的东西，英文里不能冒出来。',
    reading: '读者读到了态度，就看有没有顺带读出你没承诺过的东西。',
    revision: '要改的不是语气，是别让读者以为你保证了什么。',
  },

  buildIntentOptions() {
    return [
      { id: 'fs-dignity', label: '空间小也能有自己喜欢的氛围', editable: true, preset: true },
      { id: 'fs-attitude', label: '是一种态度，不是炫耀', editable: true, preset: true },
      { id: 'fs-relate', label: '理解小户型住户的处境', editable: true },
      { id: 'fs-nopromise', label: '不承诺具体效果', editable: true },
    ];
  },

  buildAdjustable() {
    return [
      { id: 'fs-a1', label: '「排面」可以换成英文表达', allowed: true },
      { id: 'fs-a2', label: '句子结构可以调整', allowed: true },
      { id: 'fs-a3', label: '不可以新增尺寸、材质、功能或效果', allowed: false },
    ];
  },

  buildFindings(input) {
    const findings = [
      {
        id: 'fs1',
        span: '有排面',
        severity: 'high',
        kind: 'finding',
        readings: [
          '译成 luxury / premium / high-end 时，读者会当成对材质或价位的承诺。',
          '原意是「住得体面、有自己的氛围」，是态度而非商品等级。',
        ],
        missing: '缺少「这是生活感受，不是产品规格」这层区分。',
        suggestion: '用描述生活状态的词，不要用暗示价位或等级的形容词。',
        why: {
          basis: [
            '「排面」在中文里指场面上的体面，与价格无必然关系。',
            '家居品牌语境下，等级形容词容易被读成质量或价位承诺。',
          ],
          notice: DEMO_NOTICE,
        },
        basis: [
          { kind: 'author', text: '作者申报：「有排面」是生活氛围，不是商品功能承诺。' },
          { kind: 'model', text: 'AI 推测：luxury 一类词会把态度表达转成等级承诺。' },
        ],
      },
      {
        id: 'fs2',
        span: '小户型',
        severity: 'medium',
        kind: 'finding',
        readings: [
          '英文容易补上具体平方数，但原文没有给出任何面积。',
          '也可能被译成 tiny / cramped，带上负面评价。',
        ],
        missing: '缺少中性的表述方式：空间有限，但不贬低。',
        suggestion: '用 small space 一类中性说法，不要补面积数字，也不要用贬义词。',
        why: {
          basis: [
            '原文未出现任何面积、房型或价格数据，不可推断。',
            'tiny / cramped 带评价色彩，与品牌对客户的态度不符。',
          ],
          notice: DEMO_NOTICE,
        },
        basis: [
          { kind: 'author', text: '作者申报：这条不提任何具体尺寸、材质或价格。' },
          { kind: 'model', text: 'AI 推测：英文改写倾向于补充具体化信息，需要显式约束。' },
        ],
      },
      {
        id: 'fs3',
        span: '也要',
        severity: 'low',
        kind: 'finding',
        readings: ['「也要」暗含和别人比较的语气，英文直译可能变成对抗或不服气。'],
        missing: '缺少「这是给自己的，不是比给别人看的」这层分寸。',
        suggestion: '保留坚持的语气，但不要译成与他人较劲。',
        why: {
          basis: ['「也要」强调的是不因条件受限而放弃，不是针对他人。'],
          notice: DEMO_NOTICE,
        },
        basis: [
          { kind: 'model', text: 'AI 推测：直译对比结构可能引入原文没有的对抗语气。' },
        ],
      },
    ];
    if (input.familiarity === 'none') {
      findings.push({
        id: 'fs4',
        span: '整句语气',
        severity: 'medium',
        kind: 'finding',
        readings: ['不了解中文语境的读者，可能把这句读成单纯的促销口号。'],
        missing: '缺少「理解你的处境」这层共情。',
        suggestion: '让句子先承认空间限制，再给出态度，不要只喊口号。',
        why: {
          basis: ['已选读者熟悉程度为「几乎不了解中文文化」，态度表达需要更明确的铺垫。'],
          notice: DEMO_NOTICE,
        },
        basis: [
          { kind: 'model', text: 'AI 推测：缺少共情铺垫时，态度句会被读成广告语。' },
        ],
      });
    }
    return findings;
  },
};

foshanHome.buildStrategies = function (input) {
  const fam = input.familiarity;
  // A 版刻意保留一个常见的改写漂移：把态度写成了档次承诺（premium），
  // 读者会据此产生价位预期，由此进入修订对照流程。
  const aBase = fam === 'none'
    ? 'A small place is still your place. Make it feel premium, however many square metres you have.'
    : 'Small place, still your place. Make it feel premium.';
  return [
    {
      id: 'A', key: 'context',
      name: '补一句背景，让读者跟上',
      english: fitMain(aBase),
      backTranslation: fam === 'none'
        ? '小地方也是你的地方。不管你有多少平方米，都让它显得高档。'
        : '地方小，也依然是你的地方。让它显得高档。',
      kept: ['空间小也能有氛围', '不因面积放弃'],
      tradeoff: [
        'premium 把「排面」说成了档次，这超出了原文的态度表达',
        fam === 'none' ? '提到了平方米，而原文没有给出任何面积' : '没有提到具体商品，和原文一致',
      ],
      note: '读起来顺，但 premium 容易被读成价位承诺，试读时请重点看这一点。',
    },
    {
      id: 'B', key: 'scenario',
      name: '改用具体情景，保留情绪',
      english: fitMain('You should not have to apologise for the size of your home when someone comes over.'),
      backTranslation: '有人来做客时，你不该为自己家的大小道歉。',
      kept: ['体面', '理解住户处境', '态度'],
      tradeoff: [
        '引入了「有人来做客」这一情景，原文没有明说',
        '从正面宣告变成了否定式表达，语气更柔和',
      ],
      note: '共情更强，但加入了原文没有的来客场景，需要你确认是否接受。',
    },
    {
      id: 'C', key: 'keep-term',
      name: '保留中文词，并加简短英文解释',
      english: fitMain('小户型 also deserves 排面. Small footprint, still a home you are glad to show.'),
      backTranslation: '小户型也配有排面。面积小，依然是你乐意展示的家。',
      kept: ['中文原词', '态度', '不承诺效果'],
      tradeoff: ['读者需要多读一行解释', '两个中文词会让不熟悉的读者停顿两次'],
      note: '适合长期接触中文社区的读者；对完全不了解的读者建议搭配解释一起发。',
      glossary: {
        term: '排面',
        pinyin: 'pái miàn',
        gloss: 'The sense of dignity and presence a space gives you — looking put-together and worth showing. It describes a feeling, not a price tag or a product grade.',
      },
    },
  ];
};

foshanHome.buildReading = function (input) {
  const english = String(input.finalEnglish ?? '');
  const lower = english.toLowerCase();
  // 是否出现了原文没有承诺的等级/规格词
  const hasPromise = /\b(luxury|luxurious|premium|high-end|upscale|designer)\b/.test(lower);
  const hasNumbers = /\d+\s*(sq|square|m2|㎡|feet|ft)/.test(lower);
  const keptChinese = english.includes('排面') || english.includes('小户型');

  if (hasPromise || hasNumbers) {
    return {
      understood: 'A furniture brand is saying that even small apartments can be made to look high-end.',
      tone: 'Aspirational, a bit like a premium product pitch.',
      questions: ['How much does this cost?', 'What products make it look high-end?'],
      checks: [
        { intentId: 'fs-dignity', label: '空间小也能有自己喜欢的氛围', status: 'reflected', evidence: 'even small apartments', note: '空间小这层读到了。' },
        { intentId: 'fs-attitude', label: '是一种态度，不是炫耀', status: 'shifted', evidence: 'look high-end', note: '读者把态度读成了对价位和档次的承诺，超出了原文。' },
      ],
    };
  }

  if (keptChinese) {
    return {
      understood: 'A brand is saying something about small homes, but the Chinese words are unclear to me.',
      tone: 'Positive and encouraging, though I am missing part of the meaning.',
      questions: ['What does 排面 mean?', 'Is 小户型 a product line or a type of apartment?'],
      checks: [
        { intentId: 'fs-dignity', label: '空间小也能有自己喜欢的氛围', status: 'uncertain', evidence: '', note: '关键词是中文，读者无法确认具体含义。' },
        { intentId: 'fs-attitude', label: '是一种态度，不是炫耀', status: 'uncertain', evidence: 'still a home you are glad to show', note: '后半句读到了态度，但前半句卡住。' },
      ],
    };
  }

  return {
    understood: 'Someone is saying that living in a small home is nothing to be embarrassed about, and it can still feel good to come back to.',
    tone: 'Warm and reassuring — it feels like it is on my side.',
    questions: ['Is this an ad for something?'],
    checks: [
      { intentId: 'fs-dignity', label: '空间小也能有自己喜欢的氛围', status: 'reflected', evidence: 'can still feel good to come back to', note: '氛围这层清楚传达。' },
      { intentId: 'fs-attitude', label: '是一种态度，不是炫耀', status: 'reflected', evidence: 'nothing to be embarrassed about', note: '读者读到的是态度，没有读成商品承诺。' },
    ],
  };
};

foshanHome.buildRevision = function (input) {
  const english = String(input.finalEnglish ?? '');
  const lower = english.toLowerCase();
  const hasPromise = /\b(luxury|luxurious|premium|high-end|upscale|designer)\b/.test(lower);

  if (hasPromise) {
    const match = english.match(/\b(luxury|luxurious|premium|high-end|upscale|designer)\b/i);
    const word = match ? match[0] : 'high-end';
    return {
      noChangeNeeded: false,
      note: '当前文本出现了原文没有承诺的档次词，读者据此产生了价位预期。',
      proposals: [
        {
          id: 'fs-r1',
          targetSpan: word,
          replacement: 'like yours',
          addressesIntentId: 'fs-attitude',
          addressesLabel: '是一种态度，不是炫耀',
          reason: `把「${word}」换掉，回到态度表达。原文没有提到档次或价位，英文也不应承诺。`,
        },
      ],
    };
  }

  if (english.includes('排面') || english.includes('小户型')) {
    return {
      noChangeNeeded: false,
      note: '中文词让读者卡住，态度没有完整传达。',
      proposals: [
        {
          id: 'fs-r2',
          targetSpan: '小户型 also deserves 排面.',
          replacement: 'A small home deserves to feel put-together too.',
          addressesIntentId: 'fs-dignity',
          addressesLabel: '空间小也能有自己喜欢的氛围',
          reason: '换成英文表达，保持态度不变，且不引入尺寸、材质或价位信息。',
        },
      ],
    };
  }

  return {
    noChangeNeeded: true,
    note: '这一版守住了态度表达，没有新增商品承诺，演示数据中没有需要修订的点。',
    proposals: [],
  };
};

export const brandFixtures = { 'sz-outdoor': shenzhenOutdoor, 'gz-dimsum': guangzhouDimsum, 'fs-home': foshanHome };

export const brandFixtureList = [shenzhenOutdoor, guangzhouDimsum, foshanHome].map((f) => ({
  id: f.id,
  title: f.title,
  badge: f.badge,
  brand: f.brand,
  region: f.region,
  sourceText: f.sourceText,
  gapType: f.gapType,
  teaser: f.teaser,
  demoNotice: f.demoNotice,
  originNotice: f.originNotice,
}));
