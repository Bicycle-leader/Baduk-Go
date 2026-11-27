const ARCHIVE_KEY = 'dolmaru.games.training.v1';
export const ARCHIVE_LIMIT = 32;
const memoryRecords = new Map();

export function trainingRecords() {
  const records = new Map();
  try {
    const stored = JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '[]');
    if (Array.isArray(stored)) {
      for (const record of stored) {
        if (record && typeof record.id === 'string' && [9, 13, 19].includes(record.size) &&
            Array.isArray(record.moves) && [0, 1, 2].includes(record.winner)) records.set(record.id, record);
      }
    }
  } catch { /* The current tab can still train with games completed here. */ }
  for (const [id, record] of memoryRecords) records.set(id, record);
  return [...records.values()].slice(-ARCHIVE_LIMIT);
}

export function archiveGame({ id, state, endReason, finalized }, winner) {
  const record = { id, size: state.size, komi: state.komi, moves: state.moves.map(move => move.index), winner };
  if (finalized && (endReason === 'manual' || endReason === 'settled')) record.endReason = endReason;
  memoryRecords.set(id, record);
  if (memoryRecords.size > ARCHIVE_LIMIT) memoryRecords.delete(memoryRecords.keys().next().value);
  try {
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(trainingRecords()));
    memoryRecords.clear();
    return true;
  } catch {
    return false;
  }
}
