/** shared/fixtures.mjs 的类型声明（供前端 TS 使用） */
export declare const FAMILIARITY: Record<string, { id: string; label: string; short: string }>;
export declare const SCENE: Record<string, { id: string; label: string; short: string }>;
export declare const fixtures: Record<string, unknown>;
export declare const allFixtures: Record<string, unknown>;

export interface FixtureListItem {
  id: string; title: string; badge: string;
  sourceText: string; gapType: string; teaser: string; demoNotice: string;
  brand?: string; region?: string; originNotice?: string;
}

export declare const fixtureList: FixtureListItem[];
/** V3 主关卡：三个大湾区品牌场景 */
export declare const primaryFixtureList: FixtureListItem[];
/** 附加案例：V2 的三个旧关卡 */
export declare const legacyFixtureList: FixtureListItem[];
