// Shared timeline assumptions: the Q-Day clock in Act 2 drives Scout's ranking in Act 3.
export const NOW = 2026;
export const state = { qday: 2033, migration: 5, shelf: 10 };
const subs = [];
export const onState = (fn) => subs.push(fn);
export const setState = (patch) => { Object.assign(state, patch); subs.forEach((f) => f(state)); };
