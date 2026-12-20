// Checks firestore.rules against the local emulator (see local.mjs, steps 1 and 2).
// Run: node admin-service/rules.test.mjs
import assert from 'node:assert/strict';
import { LOGINS } from './logins.mjs';

const DOCS = 'http://localhost:8085/v1/projects/dps-yearly-planner/databases/(default)/documents';
const login = async ({ email, password }) => (await fetch('http://localhost:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) })).json();
const ask = async (path, token, method = 'GET') => (await fetch(`${DOCS}/${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: method === 'GET' ? undefined : '{"fields":{"title":{"stringValue":"x"}}}' })).status;

const [editor, planner] = await Promise.all(LOGINS.map(login));
const stranger = await (await fetch('http://localhost:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' })).json();

assert.equal(await ask(`staff/${editor.localId}`, editor.idToken), 200, 'own staff document');
assert.equal(await ask(`staff/${planner.localId}`, editor.idToken), 403, 'another person');
assert.equal(await ask('staff', editor.idToken), 403, 'list of staff');
assert.equal(await ask(`staff/${editor.localId}`), 403, 'not logged in');
assert.equal(await ask(`staff/${editor.localId}`, editor.idToken, 'PATCH'), 403, 'cannot approve yourself');
assert.equal(await ask(`staff/${stranger.localId}`, stranger.idToken, 'PATCH'), 403, 'cannot add yourself');
// The yearly planner works as before.
assert.equal(await ask('school_events'), 200, 'anyone can read the calendar');
assert.equal(await ask('school_events/t', planner.idToken, 'PATCH'), 200, 'staff can write the calendar');
assert.equal(await ask('school_events/t', stranger.idToken, 'PATCH'), 403, 'others cannot write the calendar');
console.log('Firestore rules: all 9 checks passed');
