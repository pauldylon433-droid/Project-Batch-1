const idPattern = /^[a-f0-9]{32}$/;
export function validStamp(value) {
  return value && typeof value.id === 'string' && typeof value.key === 'string' && idPattern.test(value.id) && idPattern.test(value.key) &&
    Number.isInteger(value.rev) && value.rev > 0 && value.rev <= 999;
}
export function validReply(value) {
  return Boolean(validStamp(value) && ['A', 'B', 'carry', 'later', 'unsure', 'answer'].includes(value.choice) &&
    ['ok', 'pending', 'na'].includes(value.shade) && typeof value.note === 'string' &&
    value.note.length <= 240 && (value.choice !== 'answer' || value.note.trim()) &&
    typeof value.time === 'string' && Number.isFinite(Date.parse(value.time)) && value.time.length <= 35);
}
