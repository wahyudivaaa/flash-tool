(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FlashToolConverter = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DEFAULT_CLIENT_ID = 'app_EMoamEEZ73f0CkXaXp7hrann';
  const DEFAULT_PLAN_TYPE = 'free';

  function firstText(...values) {
    for (const value of values) {
      if (typeof value === 'string' && value.trim()) return value.trim();
      if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    }
    return '';
  }

  function readObject(value) {
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }

  function parseJsonObject(text) {
    let parsed;
    try {
      parsed = typeof text === 'string' ? JSON.parse(text) : text;
    } catch {
      throw new Error('Input is not valid JSON.');
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Input must be a JSON object.');
    }

    return parsed;
  }

  function base64UrlDecode(value) {
    const source = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
    const padded = source + '='.repeat((4 - (source.length % 4)) % 4);
    if (typeof atob === 'function') return atob(padded);
    return Buffer.from(padded, 'base64').toString('binary');
  }

  function base64UrlEncodeJson(value) {
    const json = JSON.stringify(value);
    if (typeof btoa === 'function') {
      let bytes = '';
      for (const char of new TextEncoder().encode(json)) bytes += String.fromCharCode(char);
      return btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    }
    return Buffer.from(json, 'utf8').toString('base64url');
  }

  function decodeJwtPayload(token) {
    try {
      const parts = String(token || '').split('.');
      if (parts.length < 2) return {};
      const binary = base64UrlDecode(parts[1]);
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      const json = typeof TextDecoder !== 'undefined'
        ? new TextDecoder().decode(bytes)
        : Buffer.from(bytes).toString('utf8');
      const parsed = JSON.parse(json);
      return readObject(parsed);
    } catch {
      return {};
    }
  }

  function extractAuth(payload) {
    return readObject(payload['https://api.openai.com/auth']);
  }

  function extractProfile(payload) {
    return readObject(payload['https://api.openai.com/profile']);
  }

  function extractAccountId(auth) {
    const direct = firstText(auth.chatgpt_account_id, auth.account_id);
    if (direct) return direct;
    const accountUserId = firstText(auth.chatgpt_account_user_id);
    return accountUserId.includes('__') ? firstText(accountUserId.split('__').pop()) : '';
  }

  function timestampFrom(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.trunc(value));
    const text = String(value || '').trim();
    if (!text) return 0;
    if (/^\d+$/.test(text)) return Number.parseInt(text, 10);
    const parsed = Date.parse(text);
    return Number.isNaN(parsed) ? 0 : Math.trunc(parsed / 1000);
  }

  function formatUtc8(timestampOrDate) {
    const date = timestampOrDate instanceof Date ? timestampOrDate : new Date(timestampOrDate * 1000);
    if (Number.isNaN(date.getTime())) return '';
    const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
    return shifted.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' +0800');
  }

  function buildCompatibilityIdToken({ accessToken, email, accountId, userId, planType, clientId }) {
    const accessPayload = decodeJwtPayload(accessToken);
    const now = Math.trunc(Date.now() / 1000);
    const header = { alg: 'RS256', typ: 'JWT', kid: 'flash-tool-local-compat' };
    const payload = {
      aud: [firstText(clientId, DEFAULT_CLIENT_ID)],
      email,
      exp: timestampFrom(accessPayload.exp) || now + 3600,
      iat: timestampFrom(accessPayload.iat) || now,
      iss: 'https://auth.openai.com',
      sub: firstText(userId, accessPayload.sub),
      'https://api.openai.com/auth': {
        account_id: accountId,
        chatgpt_account_id: accountId,
        chatgpt_user_id: userId,
        user_id: userId,
        chatgpt_plan_type: firstText(planType, DEFAULT_PLAN_TYPE)
      },
      'https://api.openai.com/profile': {
        email
      }
    };
    return `${base64UrlEncodeJson(header)}.${base64UrlEncodeJson(payload)}.local_compat_signature`;
  }

  function normalizeSession(input) {
    const item = parseJsonObject(input);
    const tokens = readObject(item.tokens);
    const credentials = readObject(item.credentials);
    const user = readObject(item.user);
    const account = readObject(item.account);
    const providerSpecificData = readObject(item.providerSpecificData);
    const extra = readObject(item.extra);

    const accessToken = firstText(item.access_token, item.accessToken, item.accessToken, credentials.access_token, credentials.accessToken, tokens.access_token, tokens.accessToken);
    if (!accessToken) throw new Error('Session JSON must include accessToken or access_token.');

    const idToken = firstText(item.id_token, item.idToken, credentials.id_token, credentials.idToken, tokens.id_token, tokens.idToken);
    const accessPayload = decodeJwtPayload(accessToken);
    const idPayload = decodeJwtPayload(idToken);
    const accessAuth = extractAuth(accessPayload);
    const idAuth = extractAuth(idPayload);
    const profile = extractProfile(accessPayload);

    const email = firstText(item.email, user.email, account.email, providerSpecificData.email, credentials.email, extra.email, idPayload.email, profile.email, accessPayload.email);
    const userId = firstText(item.chatgpt_user_id, item.chatgptUserId, user.id, user.sub, credentials.chatgpt_user_id, idAuth.chatgpt_user_id, idAuth.user_id, accessAuth.chatgpt_user_id, accessAuth.user_id, accessPayload.sub);
    const accountId = firstText(item.chatgpt_account_id, item.chatgptAccountId, item.account_id, item.accountId, account.id, providerSpecificData.chatgptAccountId, providerSpecificData.chatgpt_account_id, credentials.chatgpt_account_id, credentials.account_id, extractAccountId(idAuth), extractAccountId(accessAuth));
    const planType = firstText(item.plan_type, item.planType, account.plan_type, account.planType, providerSpecificData.chatgpt_plan_type, providerSpecificData.chatgptPlanType, credentials.plan_type, idAuth.chatgpt_plan_type, accessAuth.chatgpt_plan_type, DEFAULT_PLAN_TYPE);
    const expiresAt = timestampFrom(firstText(accessPayload.exp, item.expires, item.expiresAt, item.expires_at, item.expired));

    return {
      email,
      access_token: accessToken,
      refresh_token: firstText(item.refresh_token, item.refreshToken, credentials.refresh_token, credentials.refreshToken, tokens.refresh_token, tokens.refreshToken),
      id_token: idToken,
      session_token: firstText(item.session_token, item.sessionToken, item.sessionToken, credentials.session_token, credentials.sessionToken, tokens.session_token, tokens.sessionToken),
      account_id: accountId,
      chatgpt_user_id: userId,
      plan_type: planType,
      client_id: firstText(item.client_id, credentials.client_id, DEFAULT_CLIENT_ID),
      expired: expiresAt,
      disabled: Boolean(item.disabled)
    };
  }

  function convertSessionToCpa(input, now = new Date()) {
    const session = normalizeSession(input);
    const idToken = session.id_token || buildCompatibilityIdToken({
      accessToken: session.access_token,
      email: session.email,
      accountId: session.account_id,
      userId: session.chatgpt_user_id,
      planType: session.plan_type,
      clientId: session.client_id
    });

    return {
      type: 'codex',
      email: session.email,
      expired: session.expired ? formatUtc8(session.expired) : '',
      id_token: idToken,
      account_id: session.account_id,
      disabled: session.disabled,
      access_token: session.access_token,
      session_token: session.session_token,
      last_refresh: formatUtc8(now),
      refresh_token: session.refresh_token
    };
  }

  function detectInputJson(input) {
    const text = typeof input === 'string' ? input.trim() : input;
    if (typeof text === 'string' && !text) {
      return { ok: false, kind: 'empty', label: 'Waiting for JSON', message: 'Paste a ChatGPT session JSON to detect it.' };
    }

    let item;
    try {
      item = parseJsonObject(input);
    } catch (error) {
      return { ok: false, kind: 'invalid', label: 'Invalid JSON', message: error instanceof Error ? error.message : 'Input is not valid JSON.' };
    }

    if (item.type === 'codex' && firstText(item.access_token)) {
      return {
        ok: true,
        convertible: false,
        kind: 'cpa',
        label: 'CPA JSON detected',
        message: 'This already looks like CPA codex JSON. Paste a ChatGPT session JSON if you need conversion.',
        email: firstText(item.email),
        accountId: firstText(item.account_id)
      };
    }

    if (Array.isArray(item.accounts)) {
      return {
        ok: true,
        convertible: false,
        kind: 'sub2api',
        label: 'sub2api bundle detected',
        message: `Detected sub2api bundle with ${item.accounts.length} account${item.accounts.length === 1 ? '' : 's'}. Paste a single ChatGPT session JSON for CPA conversion.`
      };
    }

    try {
      const session = normalizeSession(item);
      return {
        ok: true,
        convertible: true,
        kind: 'chatgpt-session',
        label: 'ChatGPT session detected',
        message: `Ready to convert${session.email ? ` for ${session.email}` : ''}${session.account_id ? ` (${session.account_id})` : ''}.`,
        email: session.email,
        accountId: session.account_id,
        hasRefreshToken: Boolean(session.refresh_token),
        hasIdToken: Boolean(session.id_token),
        expiresAt: session.expired
      };
    } catch (error) {
      return {
        ok: true,
        convertible: false,
        kind: 'json-object',
        label: 'JSON detected',
        message: error instanceof Error ? error.message : 'JSON object detected, but it is not a convertible ChatGPT session.'
      };
    }
  }

  function stringifyCpa(input, now = new Date()) {
    return JSON.stringify(convertSessionToCpa(input, now), null, 2);
  }

  function splitEmail(email) {
    const text = String(email || '').trim().toLowerCase();
    const at = text.lastIndexOf('@');
    if (at <= 0 || at === text.length - 1) throw new Error('Enter a valid email address.');
    return { local: text.slice(0, at), domain: text.slice(at + 1) };
  }

  function generateGmailDotAliases(email, limit = 64) {
    const { local, domain } = splitEmail(email);
    if (!['gmail.com', 'googlemail.com'].includes(domain)) {
      throw new Error('Gmail dot trick only applies to gmail.com or googlemail.com addresses.');
    }
    const compact = local.replace(/\./g, '');
    if (compact.length < 2) return [`${compact}@${domain}`];
    const max = Math.max(1, Math.min(Number.parseInt(limit, 10) || 64, 256));
    const aliases = [];
    const slots = compact.length - 1;
    const total = Math.min(2 ** slots, max);
    for (let mask = 0; mask < total; mask += 1) {
      let name = compact[0];
      for (let index = 0; index < slots; index += 1) {
        if ((mask >> index) & 1) name += '.';
        name += compact[index + 1];
      }
      aliases.push(`${name}@${domain}`);
    }
    return aliases;
  }

  function normalizeTags(tags, fallbackCount = 5) {
    const parsed = String(tags || '')
      .split(/[\s,]+/)
      .map((tag) => tag.trim().replace(/^\+/, '').replace(/[^a-z0-9._-]/gi, ''))
      .filter(Boolean);
    if (parsed.length) return [...new Set(parsed)];
    return Array.from({ length: Math.max(1, fallbackCount) }, (_, index) => `chatgpt${index + 1}`);
  }

  function generatePlusAliases(email, tags, fallbackCount = 5) {
    const { local, domain } = splitEmail(email);
    return normalizeTags(tags, fallbackCount).map((tag) => `${local}+${tag}@${domain}`);
  }

  function generateEmailAliases({ email, provider = 'gmail-dot', tags = '', count = 16 }) {
    if (provider === 'gmail-dot') return generateGmailDotAliases(email, count);
    if (provider === 'gmail-plus' || provider === 'outlook-plus') return generatePlusAliases(email, tags, count);
    throw new Error('Unsupported alias provider.');
  }

  return {
    convertSessionToCpa,
    detectInputJson,
    decodeJwtPayload,
    formatUtc8,
    generateEmailAliases,
    generateGmailDotAliases,
    generatePlusAliases,
    normalizeSession,
    stringifyCpa
  };
});