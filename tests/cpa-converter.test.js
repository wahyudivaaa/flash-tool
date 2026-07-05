const assert = require('node:assert/strict');
const test = require('node:test');
const converter = require('../shared/cpa-converter.js');

function jwt(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.sig`;
}

test('converts ChatGPT web session to CPA JSON shape', () => {
  const accessToken = jwt({
    exp: 1780000000,
    sub: 'user-123',
    'https://api.openai.com/auth': {
      chatgpt_account_id: 'acc_123',
      chatgpt_user_id: 'user-123',
      chatgpt_plan_type: 'plus'
    },
    'https://api.openai.com/profile': {
      email: 'flash@example.com'
    }
  });
  const cpa = converter.convertSessionToCpa({ accessToken, user: { email: 'flash@example.com' }, sessionToken: 'sess' }, new Date('2026-01-01T00:00:00Z'));
  assert.equal(cpa.type, 'codex');
  assert.equal(cpa.email, 'flash@example.com');
  assert.equal(cpa.account_id, 'acc_123');
  assert.equal(cpa.access_token, accessToken);
  assert.equal(cpa.session_token, 'sess');
  assert.equal(cpa.disabled, false);
  assert.equal(cpa.refresh_token, '');
  assert.match(cpa.expired, /\+0800$/);
  assert.ok(cpa.id_token.split('.').length >= 3);
});

test('rejects session without access token', () => {
  assert.throws(() => converter.convertSessionToCpa({ user: { email: 'a@example.com' } }), /accessToken|access_token/);
});

test('generates Gmail dot aliases with limit', () => {
  const aliases = converter.generateGmailDotAliases('abc@gmail.com', 4);
  assert.deepEqual(aliases, ['abc@gmail.com', 'a.bc@gmail.com', 'ab.c@gmail.com', 'a.b.c@gmail.com']);
});

test('rejects Gmail dot aliases for non Gmail domains', () => {
  assert.throws(() => converter.generateGmailDotAliases('abc@outlook.com', 4), /Gmail dot trick/);
});

test('generates plus aliases for outlook and gmail', () => {
  assert.deepEqual(converter.generatePlusAliases('flashdev@outlook.com', 'chatgpt k12,codex'), [
    'flashdev+chatgpt@outlook.com',
    'flashdev+k12@outlook.com',
    'flashdev+codex@outlook.com'
  ]);
});