(() => {
if (globalThis.__flashToolContentLoaded) {
  return;
}

globalThis.__flashToolContentLoaded = true;

const FLASH_WORKSPACE_ID_PATTERN = /^[0-9a-f-]{20,}$/i;
const VERIFY_DELAYS_MS = [0, 1200, 2500, 5000, 9000];
const INVITE_MAX_RETRIES = 3;
const INVITE_RETRY_BACKOFF_MS = 5000;
const ACCOUNT_SWITCH_KEY = 'oai/apps/accountSwitchSessions';
const PENDING_EFFECTIVE_CHECK_KEY = 'flash_tool_pending_effective_check_v1';
const EFFECTIVE_WORKSPACE_KEY = 'flash_tool_effective_workspace_ids_v1';
const DEVICE_ID = crypto.randomUUID();

const jobState = {
  currentJobId: null,
  running: false,
  queue: [],
  results: [],
  startedAt: null,
  finishedAt: null,
  activeWorkspaceId: null,
  cancelRequested: false,
  error: ''
};

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function containsValue(value, target) {
  if (value == null) return false;
  if (typeof value === 'string') return value === target;
  if (Array.isArray(value)) return value.some((item) => containsValue(item, target));
  if (typeof value === 'object') return Object.values(value).some((item) => containsValue(item, target));
  return false;
}

function parseJson(value, fallback) {
  try {
    return JSON.parse(value || '');
  } catch {
    return fallback;
  }
}

async function readJsonOrNull(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function buildHeaders(accessToken, workspaceId, extra = {}) {
  return {
    accept: 'application/json',
    authorization: `Bearer ${accessToken}`,
    'chatgpt-account-id': workspaceId,
    'cache-control': 'no-cache',
    'oai-device-id': DEVICE_ID,
    'oai-language': navigator.language || 'en-US',
    pragma: 'no-cache',
    ...extra
  };
}

function readAccountSwitchWorkspaces() {
  const sessions = parseJson(localStorage.getItem(ACCOUNT_SWITCH_KEY), []);
  const workspaces = [];
  for (const session of Array.isArray(sessions) ? sessions : []) {
    for (const workspace of Array.isArray(session.workspaces) ? session.workspaces : []) {
      if (workspace && typeof workspace === 'object') workspaces.push(workspace);
    }
  }
  return workspaces;
}

function getAccountSwitchWorkspace(workspaceId) {
  const workspaces = readAccountSwitchWorkspaces();
  return workspaces.find((workspace) => {
    const ids = [
      workspace.workspaceAccountId,
      workspace.workspace_account_id,
      workspace.accountId,
      workspace.account_id,
      workspace.id
    ].filter((value) => typeof value === 'string');
    return ids.includes(workspaceId);
  }) || null;
}

function valueOf(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function parseAccountsCheckWorkspaces(data) {
  const accounts = data && typeof data === 'object' ? data.accounts : null;
  if (!accounts || typeof accounts !== 'object') return [];
  const ordering = Array.isArray(data.account_ordering) ? data.account_ordering : Object.keys(accounts);
  const seen = new Set();
  const rows = [];

  for (const key of ordering) {
    const accountKey = String(key || '').trim();
    if (!accountKey || seen.has(accountKey)) continue;
    seen.add(accountKey);
    const node = accounts[accountKey];
    if (!node || typeof node !== 'object') continue;
    const account = node.account && typeof node.account === 'object' ? node.account : {};
    const entitlement = node.entitlement && typeof node.entitlement === 'object' ? node.entitlement : {};
    const accountId = valueOf(account.account_id) || accountKey;

    rows.push({
      source: 'accounts_check',
      accountKey,
      accountId,
      name: valueOf(account.name),
      role: valueOf(account.account_user_role),
      planType: valueOf(account.plan_type),
      structure: valueOf(account.structure),
      workspaceIsDeactivated: Boolean(account.is_deactivated),
      canAccessWithSession: node.can_access_with_session !== false,
      isDelinquent: typeof entitlement.is_delinquent === 'boolean' ? entitlement.is_delinquent : null,
      subscriptionPlan: valueOf(entitlement.subscription_plan),
      expiresAt: valueOf(entitlement.expires_at),
      renewsAt: valueOf(entitlement.renews_at),
      cancelsAt: valueOf(entitlement.cancels_at),
      status: 'unknown',
      statusMessage: ''
    });
  }

  return rows;
}

function mergeDetectedWorkspaces(primary, localSwitch) {
  const byId = new Map();
  for (const item of localSwitch) {
    if (!item.accountId) continue;
    byId.set(item.accountId, item);
  }
  for (const item of primary) {
    if (!item.accountId) continue;
    byId.set(item.accountId, { ...(byId.get(item.accountId) || {}), ...item });
  }
  return Array.from(byId.values()).sort((a, b) => String(a.name || a.accountId).localeCompare(String(b.name || b.accountId)));
}

function parseAccountSwitchDetectedWorkspaces() {
  return readAccountSwitchWorkspaces().map((workspace) => {
    const accountId = valueOf(workspace.workspaceAccountId) || valueOf(workspace.workspace_account_id) || valueOf(workspace.accountId) || valueOf(workspace.account_id) || valueOf(workspace.id);
    return {
      source: 'account_switch_sessions',
      accountKey: accountId,
      accountId,
      name: valueOf(workspace.workspaceName) || valueOf(workspace.name),
      role: valueOf(workspace.role),
      planType: valueOf(workspace.planType) || valueOf(workspace.plan_type),
      structure: valueOf(workspace.structure),
      workspaceIsDeactivated: Boolean(workspace.is_deactivated || workspace.isDeactivated),
      canAccessWithSession: true,
      isDelinquent: typeof workspace.isDelinquent === 'boolean' ? workspace.isDelinquent : null,
      subscriptionPlan: valueOf(workspace.subscriptionPlan) || valueOf(workspace.subscription_plan),
      expiresAt: valueOf(workspace.expiresAt) || valueOf(workspace.expires_at),
      renewsAt: valueOf(workspace.renewsAt) || valueOf(workspace.renews_at),
      cancelsAt: valueOf(workspace.cancelsAt) || valueOf(workspace.cancels_at),
      status: 'local',
      statusMessage: 'Visible in ChatGPT account switcher'
    };
  }).filter((item) => item.accountId);
}

function hasDeactivatedSignal(data) {
  return containsValue(data, 'deactivated_workspace');
}

function getSessionUserId(session) {
  const user = session?.user && typeof session.user === 'object' ? session.user : null;
  return valueOf(user?.id) || valueOf(user?.sub) || valueOf(session?.userId) || valueOf(session?.user_id) || valueOf(session?.id) || valueOf(session?.sub);
}

function normalizeUserId(value) {
  const id = valueOf(value);
  return id ? id.replace(/^user-/, '').toLowerCase() : null;
}

function memberEmailValues(member) {
  if (!member || typeof member !== 'object') return [];
  const user = member.user && typeof member.user === 'object' ? member.user : {};
  return [member.email, member.verified_email, member.email_address, user.email, user.verified_email]
    .map(valueOf)
    .filter(Boolean)
    .map((email) => email.toLowerCase());
}

function memberIdValues(member) {
  if (!member || typeof member !== 'object') return [];
  const user = member.user && typeof member.user === 'object' ? member.user : {};
  return [member.id, member.account_user_id, member.user_id, member.userId, user.id, user.sub, user.user_id, user.userId]
    .map(normalizeUserId)
    .filter(Boolean);
}

function memberMatchesSession(member, sessionUserId, sessionEmail) {
  const normalizedEmail = valueOf(sessionEmail)?.toLowerCase();
  if (normalizedEmail && memberEmailValues(member).includes(normalizedEmail)) return true;

  const normalizedSessionId = normalizeUserId(sessionUserId);
  return Boolean(normalizedSessionId && memberIdValues(member).includes(normalizedSessionId));
}

function resolveMemberDeleteId(member) {
  return valueOf(member?.account_user_id) || valueOf(member?.id) || null;
}

function extractAccountUsers(data) {
  if (!data || typeof data !== 'object') return [];
  if (Array.isArray(data.items)) return data.items;
  if (Array.isArray(data.users)) return data.users;
  if (Array.isArray(data.data)) return data.data;
  return [];
}

function workspaceLeaveHttpMessage(status) {
  if (status === 402) return 'ChatGPT returned HTTP 402. Deactivated workspaces often block backend-api calls and may require OpenAI support/manual detach.';
  if (status === 401 || status === 403) return `ChatGPT returned HTTP ${status}. The current session may not be allowed to remove this member; OpenAI support/manual detach may be required.`;
  return `ChatGPT returned HTTP ${status}.`;
}

async function probeWorkspaceStatus(accessToken, sessionUserId, sessionEmail, workspace) {
  if (!workspace.accountId) return { ...workspace, status: 'unknown', statusMessage: 'Missing workspace ID' };
  if (workspace.workspaceIsDeactivated) return { ...workspace, status: 'deactivated', statusMessage: 'accounts/check marks this workspace deactivated' };
  if (workspace.canAccessWithSession === false) return { ...workspace, status: 'unauthorized', statusMessage: 'accounts/check says session cannot access this workspace' };

  const memberQuery = encodeURIComponent(sessionEmail || sessionUserId || '');
  const probes = [
    { name: 'me_scoped', url: '/backend-api/me' },
    { name: 'account_users', url: `/backend-api/accounts/${encodeURIComponent(workspace.accountId)}/users?offset=0&limit=100&query=${memberQuery}&flash_check=${Date.now()}` }
  ];

  for (const probe of probes) {
    try {
      const response = await fetch(probe.url, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: buildHeaders(accessToken, workspace.accountId)
      });
      const data = await readJsonOrNull(response);
      if (response.status === 402 || hasDeactivatedSignal(data)) return { ...workspace, status: 'deactivated', statusMessage: `${probe.name}: deactivated workspace` };
      if (response.ok && probe.name === 'account_users' && extractAccountUsers(data).some((member) => memberMatchesSession(member, sessionUserId, sessionEmail))) return { ...workspace, status: 'accessible', statusMessage: `${probe.name}: current user accessible` };
      if (response.ok && probe.name !== 'account_users' && containsValue(data, workspace.accountId)) return { ...workspace, status: 'accessible', statusMessage: `${probe.name}: accessible` };
      if (response.status === 401 || response.status === 403) return { ...workspace, status: 'unauthorized', statusMessage: `${probe.name}: HTTP ${response.status}` };
    } catch {
      return { ...workspace, status: 'unknown', statusMessage: `${probe.name}: network error` };
    }
  }

  return { ...workspace, status: 'unknown', statusMessage: 'No probe confirmed access' };
}

async function detectWorkspaces(sessionOverride) {
  const session = await getSessionForRequest(sessionOverride);
  const accessToken = typeof session.accessToken === 'string' ? session.accessToken : '';
  if (!accessToken) throw new Error('Session JSON did not include an accessToken. Refresh ChatGPT and try again.');

  const response = await fetch(`/backend-api/accounts/check/v4-2023-04-27?timezone_offset_min=-480&flash_check=${Date.now()}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${accessToken}`,
      'cache-control': 'no-cache',
      pragma: 'no-cache'
    }
  });
  const data = await readJsonOrNull(response);
  if (!response.ok && !data) throw new Error(`accounts/check failed with HTTP ${response.status}.`);

  const merged = mergeDetectedWorkspaces(parseAccountsCheckWorkspaces(data), parseAccountSwitchDetectedWorkspaces());
  const workspaces = [];
  for (const workspace of merged) {
    workspaces.push(await probeWorkspaceStatus(accessToken, getSessionUserId(session), valueOf(session.user?.email), workspace));
  }

  return {
    userEmail: valueOf(session.user?.email),
    total: workspaces.length,
    workspaces
  };
}

async function leaveWorkspace(workspaceId, sessionOverride) {
  const normalizedWorkspaceId = valueOf(workspaceId);
  if (!normalizedWorkspaceId || !FLASH_WORKSPACE_ID_PATTERN.test(normalizedWorkspaceId)) {
    return {
      workspaceId: normalizedWorkspaceId || '',
      status: 'failed',
      message: 'Invalid workspace ID.',
      userLookupStatus: null,
      deleteStatus: null,
      resolvedMemberIdPresent: false
    };
  }

  const session = await getSessionForRequest(sessionOverride);
  const accessToken = typeof session.accessToken === 'string' ? session.accessToken : '';
  const sessionUserId = getSessionUserId(session);
  const sessionEmail = valueOf(session.user?.email);

  if (!accessToken) throw new Error('Session JSON did not include an accessToken. Refresh ChatGPT and try again.');
  if (!sessionUserId && !sessionEmail) {
    return {
      workspaceId: normalizedWorkspaceId,
      status: 'failed',
      message: 'Could not identify the current ChatGPT user from the session email or user id.',
      userLookupStatus: null,
      deleteStatus: null,
      resolvedMemberIdPresent: false
    };
  }

  const query = encodeURIComponent(sessionEmail || sessionUserId || '');
  const lookupResponse = await fetch(`/backend-api/accounts/${encodeURIComponent(normalizedWorkspaceId)}/users?offset=0&limit=100&query=${query}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: buildHeaders(accessToken, normalizedWorkspaceId)
  });
  const lookupData = await readJsonOrNull(lookupResponse);

  if (lookupResponse.status === 402 || hasDeactivatedSignal(lookupData)) {
    return {
      workspaceId: normalizedWorkspaceId,
      status: 'failed',
      message: workspaceLeaveHttpMessage(402),
      userLookupStatus: lookupResponse.status,
      deleteStatus: null,
      resolvedMemberIdPresent: false
    };
  }

  if (!lookupResponse.ok) {
    return {
      workspaceId: normalizedWorkspaceId,
      status: 'failed',
      message: workspaceLeaveHttpMessage(lookupResponse.status),
      userLookupStatus: lookupResponse.status,
      deleteStatus: null,
      resolvedMemberIdPresent: false
    };
  }

  const users = extractAccountUsers(lookupData);
  if (!users.length) {
    return {
      workspaceId: normalizedWorkspaceId,
      status: 'failed',
      message: 'The account-users lookup succeeded but did not return a member list for the current user query.',
      userLookupStatus: lookupResponse.status,
      deleteStatus: null,
      resolvedMemberIdPresent: false
    };
  }

  const member = users.find((item) => memberMatchesSession(item, sessionUserId, sessionEmail));
  const memberDeleteId = resolveMemberDeleteId(member);

  if (!member || !memberDeleteId) {
    return {
      workspaceId: normalizedWorkspaceId,
      status: 'failed',
      message: 'Could not resolve the current ChatGPT user in this workspace member list.',
      userLookupStatus: lookupResponse.status,
      deleteStatus: null,
      resolvedMemberIdPresent: Boolean(memberDeleteId)
    };
  }

  const deleteResponse = await fetch(`/backend-api/accounts/${encodeURIComponent(normalizedWorkspaceId)}/users/${encodeURIComponent(memberDeleteId)}`, {
    method: 'DELETE',
    credentials: 'include',
    cache: 'no-store',
    headers: buildHeaders(accessToken, normalizedWorkspaceId)
  });
  const deleteData = await readJsonOrNull(deleteResponse);

  if (deleteResponse.ok) {
    return {
      workspaceId: normalizedWorkspaceId,
      status: 'left',
      message: `Leave request completed with HTTP ${deleteResponse.status}. If ChatGPT still shows the workspace, refresh or use OpenAI support/manual detach.`,
      userLookupStatus: lookupResponse.status,
      deleteStatus: deleteResponse.status,
      resolvedMemberIdPresent: true
    };
  }

  const blockedStatus = deleteResponse.status === 402 || hasDeactivatedSignal(deleteData) ? 402 : deleteResponse.status;
  return {
    workspaceId: normalizedWorkspaceId,
    status: 'failed',
    message: workspaceLeaveHttpMessage(blockedStatus),
    userLookupStatus: lookupResponse.status,
    deleteStatus: deleteResponse.status,
    resolvedMemberIdPresent: true
  };
}


function savePendingEffectiveCheck(pending) {
  sessionStorage.setItem(PENDING_EFFECTIVE_CHECK_KEY, JSON.stringify(pending));
}

function loadPendingEffectiveCheck() {
  return parseJson(sessionStorage.getItem(PENDING_EFFECTIVE_CHECK_KEY), null);
}

function clearPendingEffectiveCheck() {
  sessionStorage.removeItem(PENDING_EFFECTIVE_CHECK_KEY);
}

function markEffectiveWorkspace(workspaceId, matched) {
  const list = parseJson(sessionStorage.getItem(EFFECTIVE_WORKSPACE_KEY), []);
  if (!Array.isArray(list) || list.some((item) => item?.workspaceId === workspaceId)) return;
  list.push({
    workspaceId,
    matchedWorkspaceName: matched?.workspaceName || matched?.name || '',
    matchedWorkspaceAccountId: matched?.workspaceAccountId || matched?.workspace_account_id || matched?.accountId || matched?.account_id || matched?.id || '',
    at: new Date().toISOString()
  });
  sessionStorage.setItem(EFFECTIVE_WORKSPACE_KEY, JSON.stringify(list));
}

async function waitForEffectiveWorkspace(workspaceId) {
  const end = Date.now() + 12000;
  while (Date.now() < end) {
    const exact = getAccountSwitchWorkspace(workspaceId);
    if (exact) return { matched: exact, source: 'account_switch_sessions' };
    await wait(1000);
  }
  return null;
}

function accountVisibleInAccountsCheck(data, workspaceId) {
  const accounts = data && typeof data === 'object' ? data.accounts : null;
  if (!accounts || typeof accounts !== 'object') return false;

  const direct = accounts[workspaceId];
  if (direct && typeof direct === 'object') return direct.can_access_with_session !== false;

  return Object.entries(accounts).some(([accountKey, node]) => {
    if (!node || typeof node !== 'object') return false;
    const account = node.account && typeof node.account === 'object' ? node.account : {};
    const accountId = typeof account.account_id === 'string' ? account.account_id : accountKey;
    return accountId === workspaceId && node.can_access_with_session !== false;
  });
}

function isWorkspaceVerified(checkName, data, workspaceId, sessionUserId, sessionEmail) {
  if (!data) return false;
  if (checkName === 'accounts_check' && accountVisibleInAccountsCheck(data, workspaceId)) return true;
  if (checkName === 'account_users') {
    return extractAccountUsers(data).some((member) => memberMatchesSession(member, sessionUserId, sessionEmail));
  }
  return containsValue(data, workspaceId);
}

function accountSwitchVerification(workspaceId) {
  const exact = getAccountSwitchWorkspace(workspaceId);
  if (exact) {
    return {
      verified: true,
      source: 'account_switch_sessions',
      matchedName: exact.workspaceName || exact.name || ''
    };
  }

  return { verified: false, source: '', matchedName: '' };
}

async function fetchSession() {
  const response = await fetch('/api/auth/session', {
    method: 'GET',
    credentials: 'include',
    headers: { accept: 'application/json' }
  });

  const session = await readJsonOrNull(response);
  if (!response.ok || !session) {
    throw new Error(`Session fetch failed with HTTP ${response.status}.`);
  }

  return session;
}

function normalizeSessionOverride(session) {
  if (!session || typeof session !== 'object' || Array.isArray(session)) {
    throw new Error('Manual session JSON must be an object.');
  }

  if (typeof session.accessToken !== 'string' || !session.accessToken.trim()) {
    throw new Error('Manual session JSON must include an accessToken.');
  }

  return session;
}

async function getSessionForRequest(sessionOverride) {
  return sessionOverride ? normalizeSessionOverride(sessionOverride) : fetchSession();
}

function summarizeSession(session) {
  const accessToken = typeof session.accessToken === 'string' ? session.accessToken : '';
  const user = session.user && typeof session.user === 'object' ? session.user : {};

  return {
    userName: typeof user.name === 'string' ? user.name : '',
    userEmail: typeof user.email === 'string' ? user.email : '',
    expires: typeof session.expires === 'string' ? session.expires : '',
    hasAccessToken: accessToken.length > 0,
    accessTokenPreview: accessToken ? `${accessToken.slice(0, 8)}...${accessToken.slice(-6)}` : '',
    topLevelKeys: Object.keys(session).sort()
  };
}

async function verifyWorkspaceMembership({ accessToken, workspaceId, sessionUserId, sessionEmail }) {
  const accountSwitch = accountSwitchVerification(workspaceId);
  if (accountSwitch.verified) {
    return {
      verified: true,
      source: accountSwitch.source,
      httpStatus: 'local',
      statuses: [{ source: accountSwitch.source, httpStatus: 'local' }],
      matchedName: accountSwitch.matchedName
    };
  }

  const memberQuery = encodeURIComponent(sessionEmail || sessionUserId || '');
  const checks = [
    {
      name: 'me_scoped',
      url: '/backend-api/me'
    },
    {
      name: 'accounts_check',
      url: `/backend-api/accounts/check/v4-2023-04-27?timezone_offset_min=-480&flash_check=${Date.now()}`
    },
    {
      name: 'account_users',
      url: `/backend-api/accounts/${encodeURIComponent(workspaceId)}/users?offset=0&limit=100&query=${memberQuery}&flash_check=${Date.now()}`
    }
  ];

  const statuses = [];

  for (const check of checks) {
    try {
      const response = await fetch(check.url, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: buildHeaders(accessToken, workspaceId)
      });
      const data = await readJsonOrNull(response);
      statuses.push({ source: check.name, httpStatus: response.status });

      if (response.ok && isWorkspaceVerified(check.name, data, workspaceId, sessionUserId, sessionEmail)) {
        return { verified: true, source: check.name, httpStatus: response.status, statuses };
      }
    } catch {
      statuses.push({ source: check.name, httpStatus: 'network_error' });
    }
  }

  const finalAccountSwitch = accountSwitchVerification(workspaceId);
  if (finalAccountSwitch.verified) {
    statuses.push({ source: finalAccountSwitch.source, httpStatus: 'local' });
    return {
      verified: true,
      source: finalAccountSwitch.source,
      httpStatus: 'local',
      statuses,
      matchedName: finalAccountSwitch.matchedName
    };
  }

  const lastStatus = statuses.length ? statuses[statuses.length - 1].httpStatus : 'not_checked';
  return { verified: false, source: '', httpStatus: lastStatus, statuses };
}

async function verifyWorkspaceMembershipWithRetry(args) {
  let last = { verified: false, source: '', httpStatus: 'not_checked', statuses: [] };

  for (const delay of VERIFY_DELAYS_MS) {
    if (delay > 0) await wait(delay);
    last = await verifyWorkspaceMembership(args);
    if (last.verified) return last;
  }

  return last;
}

function inviteBackoff(attempt) {
  return INVITE_RETRY_BACKOFF_MS * Math.max(1, attempt + 1);
}

async function postInviteRoute(authState, workspaceId, route) {
  for (let attempt = 0; attempt <= INVITE_MAX_RETRIES; attempt += 1) {
    const response = await fetch(`/backend-api/accounts/${encodeURIComponent(workspaceId)}/invites/${route}`, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: buildHeaders(authState.accessToken, workspaceId, {
        accept: '*/*',
        'content-type': 'application/json'
      }),
      body: ''
    });

    await response.arrayBuffer();
    if (response.ok) {
      return { ok: true, httpStatus: response.status, attempts: attempt + 1 };
    }

    if ((response.status === 401 || response.status === 403) && attempt < INVITE_MAX_RETRIES && authState.sessionMode !== 'manual') {
      const session = await fetchSession();
      const refreshedToken = typeof session.accessToken === 'string' ? session.accessToken : '';
      if (refreshedToken) authState.accessToken = refreshedToken;
      await wait(2000);
      continue;
    }

    if (attempt < INVITE_MAX_RETRIES) {
      await wait(inviteBackoff(attempt));
      continue;
    }

    return { ok: false, httpStatus: response.status, attempts: attempt + 1 };
  }

  return { ok: false, httpStatus: 'not_sent', attempts: 0 };
}

async function postInviteRequest(authState, workspaceId) {
  return postInviteRoute(authState, workspaceId, 'request');
}

async function postInviteAccept(authState, workspaceId) {
  return postInviteRoute(authState, workspaceId, 'accept');
}

async function joinWorkspace(authState, workspaceId) {
  if (!FLASH_WORKSPACE_ID_PATTERN.test(workspaceId)) {
    return {
      workspaceId,
      status: 'invalid',
      message: 'Workspace ID did not match the required format.'
    };
  }

  const initialVerification = await verifyWorkspaceMembership({ accessToken: authState.accessToken, workspaceId, sessionUserId: authState.sessionUserId, sessionEmail: authState.sessionEmail });
  if (initialVerification.verified) {
    return {
      workspaceId,
      status: 'alreadyJoined',
      message: initialVerification.matchedName
        ? `Membership was already visible as ${initialVerification.matchedName}.`
        : 'Membership was already visible before requesting an invite.',
      verifyStatus: initialVerification.httpStatus,
      verifySource: initialVerification.source,
      verifyDetails: initialVerification.statuses
    };
  }

  const requestResult = await postInviteRequest(authState, workspaceId);
  if (!requestResult.ok) {
    return {
      workspaceId,
      status: 'failed',
      message: `Invite request failed with HTTP ${requestResult.httpStatus}.`,
      requestStatus: requestResult.httpStatus,
      requestAttempts: requestResult.attempts,
      verifyStatus: initialVerification.httpStatus,
      verifyDetails: initialVerification.statuses
    };
  }

  const acceptResult = await postInviteAccept(authState, workspaceId);
  const finalVerification = await verifyWorkspaceMembershipWithRetry({ accessToken: authState.accessToken, workspaceId, sessionUserId: authState.sessionUserId, sessionEmail: authState.sessionEmail });

  if (finalVerification.verified) {
    return {
      workspaceId,
      status: 'success',
      message: finalVerification.matchedName
        ? `Invite requested, accept posted, and membership verified as ${finalVerification.matchedName}.`
        : 'Invite requested, accept posted, and membership verified.',
      requestStatus: requestResult.httpStatus,
      acceptStatus: acceptResult.httpStatus,
      requestAttempts: requestResult.attempts,
      acceptAttempts: acceptResult.attempts,
      verifyStatus: finalVerification.httpStatus,
      verifySource: finalVerification.source,
      verifyDetails: finalVerification.statuses
    };
  }

  return {
    workspaceId,
    status: 'failed',
    message: acceptResult.ok
      ? 'Accept request completed, but membership was not verified after retries. A page refresh check is queued.'
      : 'Invite flow completed without verified membership.',
    requestStatus: requestResult.httpStatus,
    acceptStatus: acceptResult.httpStatus,
    requestAttempts: requestResult.attempts,
    acceptAttempts: acceptResult.attempts,
    verifyStatus: finalVerification.httpStatus,
    verifyDetails: finalVerification.statuses,
    needsReloadCheck: acceptResult.ok === true
  };
}

function cloneJobState() {
  return {
    currentJobId: jobState.currentJobId,
    running: jobState.running,
    queue: [...jobState.queue],
    results: jobState.results.map((result) => ({ ...result })),
    startedAt: jobState.startedAt,
    finishedAt: jobState.finishedAt,
    activeWorkspaceId: jobState.activeWorkspaceId,
    cancelRequested: jobState.cancelRequested,
    error: jobState.error
  };
}

function normalizeWorkspaceIds(workspaceIds) {
  return [...new Set((Array.isArray(workspaceIds) ? workspaceIds : []).map(String).map((item) => item.trim()).filter(Boolean))];
}

function resetJobState(workspaceIds) {
  jobState.currentJobId = `${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`;
  jobState.running = true;
  jobState.queue = [...workspaceIds];
  jobState.results = [];
  jobState.startedAt = new Date().toISOString();
  jobState.finishedAt = null;
  jobState.activeWorkspaceId = null;
  jobState.cancelRequested = false;
  jobState.error = '';
  return jobState.currentJobId;
}

function finishJob() {
  jobState.running = false;
  jobState.activeWorkspaceId = null;
  jobState.finishedAt = new Date().toISOString();
}

function cancelQueuedWorkspaces() {
  while (jobState.queue.length > 0) {
    const workspaceId = jobState.queue.shift();
    jobState.results.push({
      workspaceId,
      status: 'cancelled',
      message: 'Cancelled before this workspace started.'
    });
  }
}

async function runJoinJob(jobId, sessionOverride) {
  try {
    const session = await getSessionForRequest(sessionOverride);
    const accessToken = typeof session.accessToken === 'string' ? session.accessToken : '';

    if (!accessToken) {
      throw new Error('Session JSON did not include an accessToken. Refresh ChatGPT and try again.');
    }

    const authState = {
      accessToken,
      sessionUserId: getSessionUserId(session),
      sessionEmail: valueOf(session.user?.email),
      sessionMode: sessionOverride ? 'manual' : 'auto'
    };

    while (jobState.currentJobId === jobId && jobState.queue.length > 0) {
      if (jobState.cancelRequested) {
        cancelQueuedWorkspaces();
        break;
      }

      const workspaceId = jobState.queue.shift();
      jobState.activeWorkspaceId = workspaceId;

      try {
        const result = await joinWorkspace(authState, workspaceId);
        jobState.results.push(result);
        if (result.needsReloadCheck && jobState.currentJobId === jobId && !jobState.cancelRequested) {
          savePendingEffectiveCheck({
            candidateId: workspaceId,
            remainingIds: [...jobState.queue],
            previousResults: jobState.results.map((item) => ({ ...item })),
            sessionMode: authState.sessionMode,
            savedAt: new Date().toISOString()
          });
          window.location.reload();
          return;
        }
      } catch (error) {
        jobState.results.push({
          workspaceId,
          status: 'failed',
          message: error instanceof Error ? error.message : 'Unexpected join failure.'
        });
      } finally {
        if (jobState.activeWorkspaceId === workspaceId) {
          jobState.activeWorkspaceId = null;
        }
      }
    }

    if (jobState.currentJobId === jobId && jobState.cancelRequested) {
      cancelQueuedWorkspaces();
    }
  } catch (error) {
    if (jobState.currentJobId !== jobId) {
      return;
    }

    const message = error instanceof Error ? error.message : 'Unable to join workspaces.';
    jobState.error = message;

    if (jobState.activeWorkspaceId) {
      jobState.results.push({
        workspaceId: jobState.activeWorkspaceId,
        status: 'failed',
        message
      });
      jobState.activeWorkspaceId = null;
    }

    while (jobState.queue.length > 0) {
      jobState.results.push({
        workspaceId: jobState.queue.shift(),
        status: 'failed',
        message
      });
    }
  } finally {
    if (jobState.currentJobId === jobId) {
      finishJob();
    }
  }
}

async function continuePendingEffectiveCheck() {
  const pending = loadPendingEffectiveCheck();
  if (!pending || typeof pending.candidateId !== 'string') return;

  clearPendingEffectiveCheck();
  const remainingIds = normalizeWorkspaceIds(pending.remainingIds);
  const jobId = resetJobState(remainingIds);
  jobState.results = Array.isArray(pending.previousResults) ? pending.previousResults.map((item) => ({ ...item })) : [];
  jobState.activeWorkspaceId = pending.candidateId;

  try {
    const effective = await waitForEffectiveWorkspace(pending.candidateId);
    if (effective?.matched) {
      markEffectiveWorkspace(pending.candidateId, effective.matched);
      jobState.results.push({
        workspaceId: pending.candidateId,
        status: 'success',
        message: `After refresh, workspace became effective as ${effective.matched.workspaceName || effective.matched.name || 'workspace'}.`,
        verifyStatus: 'local',
        verifySource: effective.source
      });
    } else {
      jobState.results.push({
        workspaceId: pending.candidateId,
        status: 'failed',
        message: `After refresh, no exact workspace switch entry was found within 12 seconds.`
      });
    }
  } catch (error) {
    jobState.results.push({
      workspaceId: pending.candidateId,
      status: 'failed',
      message: error instanceof Error ? error.message : 'Refresh verification failed.'
    });
  } finally {
    jobState.activeWorkspaceId = null;
  }

  if (jobState.queue.length > 0 && !jobState.cancelRequested && pending.sessionMode === 'manual') {
    while (jobState.queue.length > 0) {
      jobState.results.push({
        workspaceId: jobState.queue.shift(),
        status: 'failed',
        message: 'Manual session JSON is not persisted across ChatGPT reloads. Reopen Flash tool and paste the session JSON again to continue.'
      });
    }
    finishJob();
    return;
  }

  if (jobState.queue.length > 0 && !jobState.cancelRequested) {
    runJoinJob(jobId);
    return;
  }

  finishJob();
}

function startJoinJob(workspaceIds, sessionOverride) {
  const normalizedWorkspaceIds = normalizeWorkspaceIds(workspaceIds);

  if (jobState.running) {
    return { ok: false, error: 'A workspace join job is already running in this tab.', state: cloneJobState() };
  }

  if (normalizedWorkspaceIds.length === 0) {
    return { ok: false, error: 'No workspace IDs were provided.', state: cloneJobState() };
  }

  const invalidWorkspaceId = normalizedWorkspaceIds.find((workspaceId) => !FLASH_WORKSPACE_ID_PATTERN.test(workspaceId));
  if (invalidWorkspaceId) {
    return { ok: false, error: `Invalid workspace ID: ${invalidWorkspaceId}`, state: cloneJobState() };
  }

  const jobId = resetJobState(normalizedWorkspaceIds);
  runJoinJob(jobId, sessionOverride);
  return { ok: true, state: cloneJobState() };
}

function cancelJoinJob() {
  if (!jobState.running) {
    return { ok: true, state: cloneJobState() };
  }

  jobState.cancelRequested = true;
  if (!jobState.activeWorkspaceId) {
    cancelQueuedWorkspaces();
    finishJob();
  }

  return { ok: true, state: cloneJobState() };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return false;

  if (message.type === 'flash:getSession') {
    fetchSession()
      .then((session) => sendResponse({ ok: true, summary: summarizeSession(session), session }))
      .catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : 'Unable to fetch session.' }));
    return true;
  }

  if (message.type === 'flash:detectWorkspaces') {
    detectWorkspaces(message.sessionMode === 'manual' ? message.session : null)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : 'Unable to detect workspaces.' }));
    return true;
  }

  if (message.type === 'flash:leaveWorkspace') {
    leaveWorkspace(message.workspaceId, message.sessionMode === 'manual' ? message.session : null)
      .then((result) => sendResponse({ ok: true, result }))
      .catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : 'Unable to leave workspace.' }));
    return true;
  }

  if (message.type === 'flash:startJoinJob') {
    sendResponse(startJoinJob(message.workspaceIds, message.sessionMode === 'manual' ? message.session : null));
    return false;
  }

  if (message.type === 'flash:getJobState') {
    sendResponse({ ok: true, state: cloneJobState() });
    return false;
  }

  if (message.type === 'flash:cancelJoinJob') {
    sendResponse(cancelJoinJob());
    return false;
  }

  return false;
});

continuePendingEffectiveCheck();
})();
