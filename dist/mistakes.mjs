export const MISTAKES_KEY = 'riverread-mistakes-v1';
const percent = n => Number.isFinite(n) && n >= 0 && n <= 100;
export function validMistake(h) {
  if (!h || !Array.isArray(h.hero) || h.hero.length !== 2 || !Array.isArray(h.board) || h.board.length < 3 || h.board.length > 5) return false;
  const cards = [...h.hero, ...h.board];
  if (cards.some(c => !Number.isInteger(c) || c < 0 || c > 51) || new Set(cards).size !== cards.length) return false;
  const r = h.result;
  return Number.isInteger(h.opponents) && h.opponents >= 1 && h.opponents <= 5 && percent(h.guess) && r &&
    ['equity', 'win', 'tie', 'loss'].every(k => percent(r[k])) && Number.isInteger(r.iterations) && r.iterations > 0 &&
    Math.abs(r.win + r.tie + r.loss - 100) < 0.001 && r.equity >= r.win - 0.001 && r.equity <= r.win + r.tie + 0.001 &&
    Math.abs(h.guess - r.equity) > 5;
}
export function parseMistakes(raw) {
  try {
    const data = JSON.parse(raw);
    if (data?.version !== 1 || !Array.isArray(data.hands)) return [];
    return data.hands.filter(validMistake).slice(-20);
  } catch { return []; }
}
export function addMistake(hands, hand) {
  return validMistake(hand) ? [...hands, structuredClone(hand)].slice(-20) : hands;
}
export function compareAttempt(hand, guess) {
  return { originalError: Math.abs(hand.guess - hand.result.equity), newError: Math.abs(guess - hand.result.equity) };
}
