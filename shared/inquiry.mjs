/** Only use an orientation when a single side and a single viewpoint are stated. */
export const SAMPLE_INQUIRY = "We’d like the chaise on the left.";
export const EXPLICIT_INQUIRY = "Please put the chaise on my right when I am sitting on the sofa.";
export const GENERIC_INQUIRY = "Could you match the finish to our showroom sample?";

/** @returns {{ kind: 'open'|'ambiguous'|'explicit', diagram: 'A'|'B'|null, view: 'facing'|'seated'|null, side: 'left'|'right'|null }} */
export function readInquiry(text) {
  const s = text.toLowerCase().replace(/[’‘]/g, "'");
  const sofa = /\b(sofas?|chaise|sectional|couch)\b|沙发|贵妃位|贵妃椅/.test(s);
  const left = /\bleft\b|左/.test(s);
  const right = /\bright\b|右/.test(s);
  const directional = /\b(?:my|our|your|its|on (?:the |a )?|to the |at the )\s*(?:left|right)\b|\b(?:left|right)[ -](?:hand|side|corner|chaise|facing|sectional|module|sofa)\b|\b(?:left|right)\s+(?:when|as|while)\b|[左右](?:手|侧|側|邊|边|贵妃)|(?:贵妃位|长座|贵妃椅|扶手)(?:放|设|要)?在[左右]|(?:在|选|要)[左右]边/.test(s);
  if (!sofa || !directional || !(left || right)) return { kind: 'open', diagram: null, view: null, side: null };
  const seated = /\b(?:when|while|as|once)\s+(?:(?:i|we|you|one)(?:'m|'re| are| am)?\s+)?(?:seated|sitting|sit)\b(?!(?:\s+in (?:my|the) office))|\b(?:sitting|seated) on (?:it|the sofa|the couch)\b|(?:坐在(?:这张|这款|这组)?沙发上|坐下(?:来)?(?:时|后)|落座后)/.test(s);
  const facing = /\b(?:facing|looking at|in front of|face)\s+(?:it|the sofa|the couch|the sectional)\b|(?:面对|面向|正对)(?:这张|这款|这组)?沙发/.test(s);
  const uncertain = /\b(not|no|isn't|isn’t|instead|maybe|might|could be|or|unsure|undecided|if|except)\b|\?|？|不是|不要|不确定|或者|如果/.test(s);
  const side = left === right ? null : left ? 'left' : 'right';
  const view = seated === facing ? null : seated ? 'seated' : 'facing';
  const diagram = !uncertain && side && view
    ? ((side === 'left') === (view === 'facing') ? 'A' : 'B') : null;
  return { kind: diagram ? 'explicit' : 'ambiguous', diagram, view: diagram ? view : null, side: diagram ? side : null };
}

export function diagramText(choice, en = false) {
  if (choice === 'A') return en ? 'A · chaise on the left when facing the sofa' : '图 A · 面对沙发，长座在左';
  if (choice === 'B') return en ? 'B · chaise on the right when facing the sofa' : '图 B · 面对沙发，长座在右';
  return en ? 'Pending' : '待确认';
}
