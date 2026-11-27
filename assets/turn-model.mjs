export const MAX_TURNS = 8;

export function minutes(value) {
  const chosen = Number(value);
  return Number.isFinite(chosen) && chosen >= 1 ? Math.min(20, Math.round(chosen)) : 3;
}

export function move(turns, from, to) {
  if (from === to || from < 0 || from >= turns.length || to < 0 || to >= turns.length) return turns;
  const updated = [...turns];
  const [turn] = updated.splice(from, 1);
  updated.splice(to, 0, turn);
  return updated;
}

export function remaining(timer, now) {
  return timer.deadline === null ? timer.left : Math.max(0, timer.deadline - now);
}

export function toggleTimer(timer, now) {
  const left = remaining(timer, now);
  return { left, deadline: timer.deadline === null && left > 0 ? now + left : null };
}

export function clockText(milliseconds) {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
