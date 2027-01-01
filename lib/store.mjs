import { createInitialState } from "./finance.mjs";

const sessions = new Map();
const MAX_SESSIONS = 200;

export function getSession(id) {
  const key = String(id || "default").slice(0, 80);
  if (!sessions.has(key)) {
    sessions.set(key, createInitialState());
    prune();
  }
  return sessions.get(key);
}

export function saveSession(id, state) {
  const key = String(id || "default").slice(0, 80);
  sessions.set(key, state);
  prune();
  return state;
}

export function resetSession(id) {
  return saveSession(id, createInitialState());
}

function prune() {
  if (sessions.size <= MAX_SESSIONS) return;
  const oldest = sessions.keys().next().value;
  sessions.delete(oldest);
}
