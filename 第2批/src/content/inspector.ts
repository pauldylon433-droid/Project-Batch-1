/**
 * 刘看山台词与形象
 * ------------------------------------------------------------------
 * 台词完全由当前界面状态推导，不额外调用模型、不消耗额度。
 * 要求：与当前操作一致；加载中不显示成功结论；不出现虚构百分比。
 */

export type InspectorMood =
  | 'welcome'      // 申报前
  | 'inspecting'   // 查验进行中
  | 'inspected'    // 查验完成
  | 'strategy'     // 选择表达
  | 'reading'      // 模拟试读中
  | 'readDone'     // 试读完成
  | 'error'        // 出错
  | 'passport';    // 完成，领取通行证

const LINES: Record<InspectorMood, string> = {
  welcome: '这句话有什么来头？把读者可能不知道的背景也告诉我。',
  inspecting: '我先读一遍，看看哪里需要多解释一句。',
  inspected: '一起看看，读者可能会怎么理解这句话。',
  strategy: '你最想带走的，是笑点、态度，还是那点人情味？',
  reading: '这次只看英文，看看意思有没有顺利到达。',
  readDone: '把读者的理解和你的原意放在一起看看。',
  error: '这次没办完，材料还在。可以重试。',
  passport: '材料已整理好，带上你的文化通行证。',
};

export function inspectorLine(mood: InspectorMood): string {
  return LINES[mood];
}

/* ------------------------------------------------------------------
 * 官方形象素材
 * 来源：https://hackathon-s3.event.zhihu.com/assets/liu-kanshan.png
 * 赛事官网技术支持区提供官方 IP 素材，供参赛作品使用。
 * 图片原样保存，未重绘角色；来源与用途见 ASSET-SOURCES.md。
 * ------------------------------------------------------------------ */
export const KANSHAN = {
  aspect: 403 / 560,
  src: {
    full: '/images/liu-kanshan.png',
  },
  alt: '刘看山 · 语境查验员',
} as const;
