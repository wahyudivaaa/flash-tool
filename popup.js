const CHATGPT_HOSTS = new Set(['chatgpt.com', 'chat.openai.com']);
const WORKSPACE_ID_PATTERN = /^[0-9a-f-]{20,}$/i;
const JOB_POLL_INTERVAL_MS = 1000;

const elements = {
  siteNotice: document.getElementById('siteNotice'),
  sessionModeInputs: Array.from(document.querySelectorAll('input[name="sessionMode"]')),
  autoSessionControls: document.getElementById('autoSessionControls'),
  manualSessionControls: document.getElementById('manualSessionControls'),
  manualJsonInput: document.getElementById('manualJsonInput'),
  manualHelp: document.getElementById('manualHelp'),
  parseManualButton: document.getElementById('parseManualButton'),
  importManualButton: document.getElementById('importManualButton'),
  manualFileInput: document.getElementById('manualFileInput'),
  fetchSessionButton: document.getElementById('fetchSessionButton'),
  copySessionButton: document.getElementById('copySessionButton'),
  sessionState: document.getElementById('sessionState'),
  sessionSummary: document.getElementById('sessionSummary'),
  summaryUser: document.getElementById('summaryUser'),
  summaryEmail: document.getElementById('summaryEmail'),
  summaryToken: document.getElementById('summaryToken'),
  summaryExpires: document.getElementById('summaryExpires'),
  converterState: document.getElementById('converterState'),
  convertCpaButton: document.getElementById('convertCpaButton'),
  copyCpaButton: document.getElementById('copyCpaButton'),
  cpaOutput: document.getElementById('cpaOutput'),
  aliasState: document.getElementById('aliasState'),
  aliasEmailInput: document.getElementById('aliasEmailInput'),
  aliasProvider: document.getElementById('aliasProvider'),
  aliasCount: document.getElementById('aliasCount'),
  aliasTags: document.getElementById('aliasTags'),
  aliasHelp: document.getElementById('aliasHelp'),
  generateAliasesButton: document.getElementById('generateAliasesButton'),
  copyAliasesButton: document.getElementById('copyAliasesButton'),
  aliasOutput: document.getElementById('aliasOutput'),
  workspaceInput: document.getElementById('workspaceInput'),
  inputHelp: document.getElementById('inputHelp'),
  detectButton: document.getElementById('detectButton'),
  fillDetectedButton: document.getElementById('fillDetectedButton'),
  detectState: document.getElementById('detectState'),
  detectMeta: document.getElementById('detectMeta'),
  detectedList: document.getElementById('detectedList'),
  joinButton: document.getElementById('joinButton'),
  cancelJobButton: document.getElementById('cancelJobButton'),
  jobState: document.getElementById('jobState'),
  jobMeta: document.getElementById('jobMeta'),
  progressFill: document.getElementById('progressFill'),
  progressText: document.getElementById('progressText'),
  clearLogButton: document.getElementById('clearLogButton'),
  resultLog: document.getElementById('resultLog')
};

let activeTab = null;
let fullSessionJson = null;
let autoSessionJson = null;
let manualSessionJson = null;
let sessionMode = 'auto';
let pollTimer = null;
let latestJobState = null;
let latestDetectedWorkspaces = [];
let leaveWorkspaceIdsInProgress = new Set();
let latestCpaJson = '';
let latestAliases = [];

function hasExtensionTabsApi() {
  return Boolean(globalThis.chrome?.tabs?.query && globalThis.chrome?.tabs?.sendMessage);
}

function parseWorkspaceIds(value) {
  return [...new Set(value.split(/[\s,]+/).map((item) => item.trim()).filter(Boolean))];
}

function isChatGptUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && CHATGPT_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

async function getTargetChatGptTab() {
  const currentTab = await getActiveTab();
  if (currentTab?.url && isChatGptUrl(currentTab.url)) {
    return { tab: currentTab, source: 'active' };
  }

  const chatGptTabs = await chrome.tabs.query({ url: ['https://chatgpt.com/*', 'https://chat.openai.com/*'] });
  const currentWindowTab = chatGptTabs.find((tab) => tab.windowId === currentTab?.windowId) || null;
  const targetTab = currentWindowTab || chatGptTabs[0] || null;
  return { tab: targetTab, source: targetTab ? 'existing' : 'none' };
}

function setControlsEnabled(enabled) {
  const sessionReady = sessionMode === 'auto' || Boolean(manualSessionJson);
  elements.fetchSessionButton.disabled = !enabled || sessionMode !== 'auto';
  elements.parseManualButton.disabled = sessionMode !== 'manual';
  elements.importManualButton.disabled = sessionMode !== 'manual';
  elements.copySessionButton.disabled = !fullSessionJson;
  elements.convertCpaButton.disabled = !fullSessionJson;
  elements.copyCpaButton.disabled = !latestCpaJson;
  elements.generateAliasesButton.disabled = false;
  elements.copyAliasesButton.disabled = latestAliases.length === 0;
  elements.detectButton.disabled = !enabled || !sessionReady;
  elements.joinButton.disabled = !enabled || !sessionReady || Boolean(latestJobState?.running);
  elements.cancelJobButton.disabled = !enabled || !latestJobState?.running;
  elements.fillDetectedButton.disabled = !enabled || !sessionReady || !latestDetectedWorkspaces.some((workspace) => workspace.status === 'accessible');
}
function setSessionState(text, tone = 'muted') {
  elements.sessionState.textContent = text;
  elements.sessionState.className = `state-pill ${tone}`.trim();
}

function setJobStatePill(text, tone = 'muted') {
  elements.jobState.textContent = text;
  elements.jobState.className = `state-pill ${tone}`.trim();
}

function setDetectState(text, tone = 'muted') {
  elements.detectState.textContent = text;
  elements.detectState.className = `state-pill ${tone}`.trim();
}

function formatValue(value) {
  return value == null || value === '' ? '-' : String(value);
}

function setSessionSummary(summary) {
  elements.summaryUser.textContent = formatValue(summary.userName);
  elements.summaryEmail.textContent = formatValue(summary.userEmail);
  elements.summaryToken.textContent = summary.hasAccessToken ? `present, ${summary.accessTokenPreview}` : 'missing';
  elements.summaryExpires.textContent = formatValue(summary.expires);
  elements.sessionSummary.hidden = false;
}

function setWorkspaceHelp(message, tone = 'neutral') {
  elements.inputHelp.textContent = message;
  elements.inputHelp.style.color = tone === 'error' ? 'var(--flash-red)' : 'var(--flash-text-muted)';
}

function setManualHelp(message, tone = 'neutral') {
  elements.manualHelp.textContent = message;
  elements.manualHelp.style.color = tone === 'error' ? 'var(--flash-red)' : 'var(--flash-text-muted)';
}

function setConverterState(text, tone = 'muted') {
  elements.converterState.textContent = text;
  elements.converterState.className = `state-pill ${tone}`.trim();
}

function setAliasState(text, tone = 'muted') {
  elements.aliasState.textContent = text;
  elements.aliasState.className = `state-pill ${tone}`.trim();
}

function setAliasHelp(message, tone = 'neutral') {
  elements.aliasHelp.textContent = message;
  elements.aliasHelp.style.color = tone === 'error' ? 'var(--flash-red)' : 'var(--flash-text-muted)';
}

function summarizeSession(session) {
  const accessToken = typeof session?.accessToken === 'string' ? session.accessToken : '';
  const user = session?.user && typeof session.user === 'object' ? session.user : {};

  return {
    userName: typeof user.name === 'string' ? user.name : '',
    userEmail: typeof user.email === 'string' ? user.email : '',
    expires: typeof session?.expires === 'string' ? session.expires : '',
    hasAccessToken: accessToken.length > 0,
    accessTokenPreview: accessToken ? `${accessToken.slice(0, 8)}...${accessToken.slice(-6)}` : ''
  };
}

function parseManualSessionJson(value) {
  let session;
  try {
    session = JSON.parse(value);
  } catch {
    throw new Error('Manual session JSON is not valid JSON.');
  }

  if (!session || typeof session !== 'object' || Array.isArray(session)) {
    throw new Error('Manual session JSON must be an object.');
  }

  if (typeof session.accessToken !== 'string' || !session.accessToken.trim()) {
    throw new Error('Manual session JSON must include accessToken.');
  }

  return session;
}

function sessionMessagePayload() {
  return sessionMode === 'manual' && manualSessionJson
    ? { sessionMode: 'manual', session: manualSessionJson }
    : {};
}

function setSessionMode(mode) {
  sessionMode = mode === 'manual' ? 'manual' : 'auto';
  elements.autoSessionControls.hidden = sessionMode !== 'auto';
  elements.manualSessionControls.hidden = sessionMode !== 'manual';
  elements.sessionModeInputs.forEach((input) => {
    input.checked = input.value === sessionMode;
  });

  fullSessionJson = sessionMode === 'manual' ? manualSessionJson : autoSessionJson;
  if (sessionMode === 'manual') {
    if (manualSessionJson) {
      setSessionSummary(summarizeSession(manualSessionJson));
      setSessionState('Manual', '');
    } else {
      elements.sessionSummary.hidden = true;
      setSessionState('Manual needed', 'muted');
    }
  } else if (autoSessionJson) {
    setSessionSummary(summarizeSession(autoSessionJson));
    setSessionState('Loaded', '');
  } else {
    elements.sessionSummary.hidden = true;
    setSessionState('Not loaded', 'muted');
  }

  setControlsEnabled(Boolean(activeTab?.url && isChatGptUrl(activeTab.url)));
}

function clearLog() {
  elements.resultLog.replaceChildren();
  const empty = document.createElement('li');
  empty.className = 'empty-log';
  empty.textContent = 'No workspace attempts yet.';
  elements.resultLog.append(empty);
}

function ensureLogReady() {
  const empty = elements.resultLog.querySelector('.empty-log');
  if (empty) empty.remove();
}

function statusLabel(status) {
  const labels = {
    alreadyJoined: 'Already joined',
    requested: 'Invite requested',
    accepted: 'Accept posted',
    success: 'Verified',
    failed: 'Failed',
    invalid: 'Invalid',
    pending: 'Pending',
    running: 'Running',
    cancelled: 'Cancelled',
    accessible: 'Accessible',
    deactivated: 'Deactivated',
    unauthorized: 'Unauthorized',
    unknown: 'Unknown',
    local: 'Local',
    left: 'Left',
    info: 'Info'
  };
  return labels[status] || status;
}

function renderDetectedWorkspace(workspace) {
  const item = document.createElement('li');
  item.className = 'detected-item';

  const top = document.createElement('div');
  top.className = 'log-top';

  const title = document.createElement('span');
  title.className = 'workspace-id';
  title.textContent = workspace.name || workspace.accountId || 'Unnamed workspace';

  const status = document.createElement('span');
  status.className = `status-badge status-${workspace.status || 'unknown'}`;
  status.textContent = statusLabel(workspace.status || 'unknown');

  const id = document.createElement('code');
  id.textContent = workspace.accountId || '-';

  const message = document.createElement('div');
  message.className = 'log-message';
  const baseMessage = workspace.status === 'left'
    ? workspace.statusMessage || workspace.leaveMessage || 'Leave request completed.'
    : workspace.status === 'deactivated'
    ? `${workspace.statusMessage || 'Workspace is deactivated.'} Deactivated workspaces often return 402/401/403 and may require OpenAI support/manual detach.`
    : workspace.statusMessage || 'Detected from ChatGPT account data.';
  message.textContent = workspace.leaveMessage && workspace.status !== 'left' ? `${baseMessage} Leave result: ${workspace.leaveMessage}` : baseMessage;

  const meta = document.createElement('div');
  meta.className = 'log-meta';
  const pieces = [];
  if (workspace.role) pieces.push(`role ${workspace.role}`);
  if (workspace.planType) pieces.push(`plan ${workspace.planType}`);
  if (workspace.subscriptionPlan) pieces.push(workspace.subscriptionPlan);
  if (workspace.source) pieces.push(workspace.source);
  if (workspace.leaveUserLookupStatus != null) pieces.push(`lookup ${workspace.leaveUserLookupStatus}`);
  if (workspace.leaveDeleteStatus != null) pieces.push(`delete ${workspace.leaveDeleteStatus}`);
  meta.textContent = pieces.join(' | ');

  const actions = document.createElement('div');
  actions.className = 'detected-actions';

  const leaveButton = document.createElement('button');
  leaveButton.className = 'button danger compact';
  leaveButton.type = 'button';
  leaveButton.textContent = leaveWorkspaceIdsInProgress.has(workspace.accountId) ? 'Leaving...' : 'Leave';
  leaveButton.disabled = !workspace.accountId || leaveWorkspaceIdsInProgress.has(workspace.accountId);
  leaveButton.addEventListener('click', () => leaveDetectedWorkspace(workspace));
  actions.append(leaveButton);

  top.append(title, status);
  item.append(top, id, message);
  if (pieces.length > 0) item.append(meta);
  item.append(actions);
  return item;
}

function renderDetectedWorkspaces(workspaces) {
  elements.detectedList.replaceChildren();
  if (!workspaces.length) {
    const empty = document.createElement('li');
    empty.className = 'empty-log';
    empty.textContent = 'No workspaces detected yet.';
    elements.detectedList.append(empty);
    return;
  }
  workspaces.forEach((workspace) => elements.detectedList.append(renderDetectedWorkspace(workspace)));
}

function buildLogItem(result) {
  const item = document.createElement('li');
  item.className = 'log-item';

  const top = document.createElement('div');
  top.className = 'log-top';

  const workspace = document.createElement('span');
  workspace.className = 'workspace-id';
  workspace.textContent = result.workspaceId || 'workspace';

  const status = document.createElement('span');
  status.className = `status-badge status-${result.status || 'info'}`;
  status.textContent = statusLabel(result.status || 'info');

  const message = document.createElement('div');
  message.className = 'log-message';
  message.textContent = result.message || 'No details.';

  const meta = document.createElement('div');
  meta.className = 'log-meta';
  const pieces = [];
  if (result.requestStatus != null) pieces.push(`request ${result.requestStatus}`);
  if (result.acceptStatus != null) pieces.push(`accept ${result.acceptStatus}`);
  if (result.verifyStatus != null) pieces.push(`verify ${result.verifyStatus}`);
  if (result.userLookupStatus != null) pieces.push(`lookup ${result.userLookupStatus}`);
  if (result.deleteStatus != null) pieces.push(`delete ${result.deleteStatus}`);
  if (result.resolvedMemberIdPresent != null) pieces.push(result.resolvedMemberIdPresent ? 'member resolved' : 'member unresolved');
  if (result.verifySource) pieces.push(result.verifySource);
  if (Array.isArray(result.verifyDetails)) {
    result.verifyDetails.forEach((detail) => {
      if (detail?.source && detail.httpStatus != null) pieces.push(`${detail.source} ${detail.httpStatus}`);
    });
  }
  meta.textContent = pieces.join(' | ');

  top.append(workspace, status);
  item.append(top, message);
  if (pieces.length > 0) item.append(meta);
  return item;
}

function renderLogItem(result) {
  ensureLogReady();
  elements.resultLog.prepend(buildLogItem(result));
}

function runtimeErrorMessage() {
  return chrome.runtime.lastError?.message || 'The ChatGPT content script did not respond.';
}

function sendTabMessage(tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(runtimeErrorMessage()));
        return;
      }
      resolve(response);
    });
  });
}

async function messageContentScript(message) {
  if (!activeTab?.id) throw new Error('No active ChatGPT tab found.');

  try {
    return await sendTabMessage(activeTab.id, message);
  } catch {
    await chrome.scripting.executeScript({ target: { tabId: activeTab.id }, files: ['content.js'] });
    return sendTabMessage(activeTab.id, message);
  }
}

function getProgressCounts(state) {
  if (!state?.currentJobId) return { total: 0, done: 0 };
  const active = state.activeWorkspaceId ? 1 : 0;
  const total = state.results.length + state.queue.length + active;
  return { total, done: state.results.length };
}

function renderJobState(state) {
  latestJobState = state;
  const { total, done } = getProgressCounts(state);
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  const hasResults = state?.results?.length > 0;

  elements.progressFill.style.width = `${percent}%`;
  elements.progressText.textContent = total > 0 ? `${done} of ${total} complete` : 'No active queue';

  if (!state?.currentJobId) {
    setJobStatePill('Idle', 'muted');
    elements.jobMeta.textContent = 'Start a queue, then you can close this popup while the ChatGPT tab keeps working.';
  } else if (state.running) {
    setJobStatePill('Running', '');
    elements.jobMeta.textContent = state.activeWorkspaceId
      ? `Working on ${state.activeWorkspaceId}. ${state.queue.length} queued.`
      : `Preparing queue. ${state.queue.length} queued.`;
  } else if (state.cancelRequested) {
    setJobStatePill('Cancelled', 'muted');
    elements.jobMeta.textContent = `Cancelled after ${done} workspace${done === 1 ? '' : 's'}.`;
  } else if (state.error) {
    setJobStatePill('Failed', 'muted');
    elements.jobMeta.textContent = state.error;
  } else {
    setJobStatePill('Finished', '');
    elements.jobMeta.textContent = `Finished ${done} workspace${done === 1 ? '' : 's'} on this tab.`;
  }

  elements.resultLog.replaceChildren();
  if (!hasResults && !state?.activeWorkspaceId && (!state?.queue || state.queue.length === 0)) {
    clearLog();
  } else {
    if (Array.isArray(state.queue)) {
      state.queue.slice().reverse().forEach((workspaceId) => {
        elements.resultLog.append(buildLogItem({
          workspaceId,
          status: 'pending',
          message: 'Queued in the ChatGPT tab runner.'
        }));
      });
    }

    if (state.activeWorkspaceId) {
      elements.resultLog.prepend(buildLogItem({
        workspaceId: state.activeWorkspaceId,
        status: 'running',
        message: 'Join flow is running in the ChatGPT tab.'
      }));
    }

    state.results.slice().reverse().forEach((result) => {
      elements.resultLog.prepend(buildLogItem(result));
    });
  }

  setControlsEnabled(Boolean(activeTab?.url && isChatGptUrl(activeTab.url)));
}

async function pollJobState() {
  try {
    const response = await messageContentScript({ type: 'flash:getJobState' });
    if (!response?.ok) throw new Error(response?.error || 'Job state request failed.');
    renderJobState(response.state);
  } catch (error) {
    setJobStatePill('Offline', 'muted');
    elements.jobMeta.textContent = error instanceof Error ? error.message : 'Unable to read job state.';
  }
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(pollJobState, JOB_POLL_INTERVAL_MS);
}

async function fetchSession() {
  setSessionState('Loading', 'muted');
  elements.fetchSessionButton.disabled = true;

  try {
    const response = await messageContentScript({ type: 'flash:getSession' });
    if (!response?.ok) throw new Error(response?.error || 'Session request failed.');

    autoSessionJson = response.session;
    fullSessionJson = response.session;
    clearCpaOutput();
    setSessionSummary(response.summary);
    elements.copySessionButton.disabled = false;
    setSessionState('Loaded', '');
    renderLogItem({ status: 'info', workspaceId: 'session', message: 'Session JSON fetched from ChatGPT. Full JSON is only held in popup memory for copy.' });
  } catch (error) {
    setSessionState('Failed', 'muted');
    renderLogItem({ status: 'failed', workspaceId: 'session', message: error instanceof Error ? error.message : 'Unable to fetch session.' });
  } finally {
    setControlsEnabled(Boolean(activeTab?.url && isChatGptUrl(activeTab.url)));
  }
}

async function copySessionJson() {
  if (!fullSessionJson) return;
  await navigator.clipboard.writeText(JSON.stringify(fullSessionJson, null, 2));
  setSessionState('Copied', '');
}

function useManualSession() {
  try {
    const session = parseManualSessionJson(elements.manualJsonInput.value.trim());
    manualSessionJson = session;
    fullSessionJson = session;
    setSessionSummary(summarizeSession(session));
    clearCpaOutput();
    elements.copySessionButton.disabled = false;
    setSessionState('Manual', '');
    setManualHelp('Manual session is valid and ready for detect, join, and leave flows. It is not stored.');
    renderLogItem({ status: 'info', workspaceId: 'session', message: 'Manual session JSON parsed locally and held only in popup memory until a flow sends it to the tab.' });
  } catch (error) {
    manualSessionJson = null;
    fullSessionJson = null;
    elements.sessionSummary.hidden = true;
    setSessionState('Invalid', 'muted');
    setManualHelp(error instanceof Error ? error.message : 'Manual session JSON is invalid.', 'error');
    renderLogItem({ status: 'failed', workspaceId: 'session', message: error instanceof Error ? error.message : 'Manual session JSON is invalid.' });
  } finally {
    setControlsEnabled(Boolean(activeTab?.url && isChatGptUrl(activeTab.url)));
  }
}

function importManualSessionFile() {
  elements.manualFileInput.click();
}

async function handleManualFileSelection() {
  const [file] = Array.from(elements.manualFileInput.files || []);
  elements.manualFileInput.value = '';
  if (!file) return;

  try {
    elements.manualJsonInput.value = await file.text();
    useManualSession();
  } catch (error) {
    setManualHelp(error instanceof Error ? error.message : 'Unable to read imported session file.', 'error');
  }
}

function clearCpaOutput() {
  latestCpaJson = '';
  elements.cpaOutput.value = '';
  elements.copyCpaButton.disabled = true;
  setConverterState('Local only', 'muted');
}

function convertActiveSessionToCpa() {
  if (!fullSessionJson) {
    setConverterState('No session', 'muted');
    renderLogItem({ status: 'failed', workspaceId: 'converter', message: 'Load auto session or parse manual JSON first.' });
    return;
  }

  try {
    latestCpaJson = FlashToolConverter.stringifyCpa(fullSessionJson);
    elements.cpaOutput.value = latestCpaJson;
    elements.copyCpaButton.disabled = false;
    setConverterState('Converted', '');
    renderLogItem({ status: 'info', workspaceId: 'converter', message: 'CPA JSON generated locally. Output contains credentials.' });
  } catch (error) {
    latestCpaJson = '';
    elements.cpaOutput.value = '';
    elements.copyCpaButton.disabled = true;
    setConverterState('Failed', 'muted');
    renderLogItem({ status: 'failed', workspaceId: 'converter', message: error instanceof Error ? error.message : 'CPA conversion failed.' });
  }
}

async function copyCpaJson() {
  if (!latestCpaJson) return;
  await navigator.clipboard.writeText(latestCpaJson);
  setConverterState('Copied', '');
}

function generateAliases() {
  try {
    latestAliases = FlashToolConverter.generateEmailAliases({
      email: elements.aliasEmailInput.value,
      provider: elements.aliasProvider.value,
      tags: elements.aliasTags.value,
      count: elements.aliasCount.value
    });
    elements.aliasOutput.value = latestAliases.join('\n');
    elements.copyAliasesButton.disabled = latestAliases.length === 0;
    setAliasState(`${latestAliases.length} aliases`, '');
    setAliasHelp(elements.aliasProvider.value === 'gmail-dot'
      ? 'Gmail ignores dots in the local part for gmail.com/googlemail.com delivery.'
      : 'Plus aliases use +tag receive-only subaddressing. Some websites may reject + in signup forms.');
  } catch (error) {
    latestAliases = [];
    elements.aliasOutput.value = '';
    elements.copyAliasesButton.disabled = true;
    setAliasState('Failed', 'muted');
    setAliasHelp(error instanceof Error ? error.message : 'Unable to generate aliases.', 'error');
  }
}

async function copyAliases() {
  if (!latestAliases.length) return;
  await navigator.clipboard.writeText(latestAliases.join('\n'));
  setAliasState('Copied', '');
}

async function startJoinJob() {
  const workspaceIds = parseWorkspaceIds(elements.workspaceInput.value);
  const invalidIds = workspaceIds.filter((workspaceId) => !WORKSPACE_ID_PATTERN.test(workspaceId));

  if (workspaceIds.length === 0) {
    setWorkspaceHelp('Paste at least one workspace ID before joining.', 'error');
    return;
  }

  if (invalidIds.length > 0) {
    setWorkspaceHelp(`Invalid workspace ID: ${invalidIds[0]}`, 'error');
    renderLogItem({ status: 'invalid', workspaceId: invalidIds[0], message: 'Workspace IDs must match /^[0-9a-f-]{20,}$/i.' });
    return;
  }

  setWorkspaceHelp(`Queued ${workspaceIds.length} workspace${workspaceIds.length === 1 ? '' : 's'} in the ChatGPT tab. You can close this popup.`);
  elements.joinButton.disabled = true;

  try {
    const response = await messageContentScript({ type: 'flash:startJoinJob', workspaceIds, ...sessionMessagePayload() });
    if (!response?.ok) throw new Error(response?.error || 'Join job could not start.');
    renderJobState(response.state);
    startPolling();
  } catch (error) {
    renderLogItem({ status: 'failed', workspaceId: 'join', message: error instanceof Error ? error.message : 'Unable to start workspace join job.' });
    setWorkspaceHelp('Join job failed before it could be queued.', 'error');
  } finally {
    setControlsEnabled(Boolean(activeTab?.url && isChatGptUrl(activeTab.url)));
  }
}

async function cancelJoinJob() {
  elements.cancelJobButton.disabled = true;

  try {
    const response = await messageContentScript({ type: 'flash:cancelJoinJob' });
    if (!response?.ok) throw new Error(response?.error || 'Cancel request failed.');
    setWorkspaceHelp('Cancel requested. The active workspace may finish, then queued work will stop.');
    renderJobState(response.state);
  } catch (error) {
    renderLogItem({ status: 'failed', workspaceId: 'cancel', message: error instanceof Error ? error.message : 'Unable to cancel workspace join job.' });
  } finally {
    setControlsEnabled(Boolean(activeTab?.url && isChatGptUrl(activeTab.url)));
  }
}

async function detectWorkspaces() {
  elements.detectButton.disabled = true;
  setDetectState('Scanning', 'muted');
  elements.detectMeta.textContent = 'Reading accounts/check, ChatGPT account switcher metadata, and workspace probes.';

  try {
    const response = await messageContentScript({ type: 'flash:detectWorkspaces', ...sessionMessagePayload() });
    if (!response?.ok) throw new Error(response?.error || 'Workspace detection failed.');
    latestDetectedWorkspaces = Array.isArray(response.workspaces) ? response.workspaces : [];
    renderDetectedWorkspaces(latestDetectedWorkspaces);
    const counts = latestDetectedWorkspaces.reduce((acc, workspace) => {
      const status = workspace.status || 'unknown';
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {});
    elements.detectMeta.textContent = `Detected ${latestDetectedWorkspaces.length} workspace${latestDetectedWorkspaces.length === 1 ? '' : 's'}${response.userEmail ? ` for ${response.userEmail}` : ''}. Accessible ${counts.accessible || 0}, deactivated ${counts.deactivated || 0}, unauthorized ${counts.unauthorized || 0}.`;
    setDetectState('Scanned', '');
  } catch (error) {
    latestDetectedWorkspaces = [];
    renderDetectedWorkspaces([]);
    elements.detectMeta.textContent = error instanceof Error ? error.message : 'Unable to detect workspaces.';
    setDetectState('Failed', 'muted');
  } finally {
    setControlsEnabled(Boolean(activeTab?.url && isChatGptUrl(activeTab.url)));
  }
}

function updateDetectedWorkspaceLeaveResult(workspaceId, result) {
  latestDetectedWorkspaces = latestDetectedWorkspaces.map((workspace) => {
    if (workspace.accountId !== workspaceId) return workspace;
    const succeeded = result.status === 'success' || result.status === 'left';
    return {
      ...workspace,
      status: succeeded ? 'left' : workspace.status,
      statusMessage: succeeded ? result.message : workspace.statusMessage,
      leaveMessage: result.message,
      leaveUserLookupStatus: result.userLookupStatus,
      leaveDeleteStatus: result.deleteStatus
    };
  });
  renderDetectedWorkspaces(latestDetectedWorkspaces);
}

async function leaveDetectedWorkspace(workspace) {
  const workspaceId = workspace?.accountId || '';
  if (!workspaceId) return;

  const confirmed = window.confirm(`Leave workspace ${workspaceId}? This can remove the current ChatGPT user from that workspace. Deactivated workspaces often return 402/401/403 and may require OpenAI support/manual detach.`);
  if (!confirmed) return;

  leaveWorkspaceIdsInProgress.add(workspaceId);
  updateDetectedWorkspaceLeaveResult(workspaceId, { status: 'running', message: 'Leave request is running in the ChatGPT tab.' });
  setControlsEnabled(Boolean(activeTab?.url && isChatGptUrl(activeTab.url)));

  try {
    const response = await messageContentScript({ type: 'flash:leaveWorkspace', workspaceId, ...sessionMessagePayload() });
    if (!response?.ok) throw new Error(response?.error || 'Leave workspace request failed.');
    const result = response.result || { workspaceId, status: 'failed', message: 'Leave workspace request returned no result.' };
    updateDetectedWorkspaceLeaveResult(workspaceId, result);
    renderLogItem(result);
  } catch (error) {
    const result = {
      workspaceId,
      status: 'failed',
      message: error instanceof Error ? error.message : 'Unable to leave workspace.'
    };
    updateDetectedWorkspaceLeaveResult(workspaceId, result);
    renderLogItem(result);
  } finally {
    leaveWorkspaceIdsInProgress.delete(workspaceId);
    renderDetectedWorkspaces(latestDetectedWorkspaces);
    setControlsEnabled(Boolean(activeTab?.url && isChatGptUrl(activeTab.url)));
  }
}

function fillAccessibleDetectedIds() {
  const ids = latestDetectedWorkspaces
    .filter((workspace) => workspace.status === 'accessible' && WORKSPACE_ID_PATTERN.test(workspace.accountId || ''))
    .map((workspace) => workspace.accountId);
  if (!ids.length) return;
  elements.workspaceInput.value = ids.join('\n');
  updateJoinButtonLabel();
  setWorkspaceHelp(`Filled ${ids.length} accessible workspace ID${ids.length === 1 ? '' : 's'} from detection.`);
}

function updateJoinButtonLabel() {
  const count = parseWorkspaceIds(elements.workspaceInput.value).length;
  elements.joinButton.textContent = count > 1 ? 'Start queue' : 'Start join';
}

async function initialize() {
  clearLog();

  if (!hasExtensionTabsApi()) {
    elements.siteNotice.hidden = false;
    setControlsEnabled(false);
    renderLogItem({ status: 'info', workspaceId: 'preview', message: 'Popup UI loaded outside Chrome extension context. Load unpacked in Chrome to connect to ChatGPT.' });
    return;
  }

  const target = await getTargetChatGptTab();
  activeTab = target.tab;
  const allowed = activeTab?.url && isChatGptUrl(activeTab.url);

  elements.siteNotice.hidden = Boolean(allowed && target.source === 'active');
  elements.siteNotice.innerHTML = allowed && target.source === 'existing'
    ? 'Connected to an existing <strong>ChatGPT</strong> tab. Keep that tab open; the queue runs there even if this popup closes.'
    : 'Open <strong>chatgpt.com</strong> or <strong>chat.openai.com</strong>, sign in, then click Flash tool again.';

  setControlsEnabled(Boolean(allowed));
  updateJoinButtonLabel();

  if (!allowed) {
    renderLogItem({ status: 'info', workspaceId: 'active tab', message: 'Open a signed-in ChatGPT tab before using Flash tool.' });
    return;
  }

  if (target.source === 'existing') {
    renderLogItem({ status: 'info', workspaceId: 'tab runner', message: `Using ChatGPT tab ${activeTab.id}. Reopen this popup anywhere to check progress while that tab stays open.` });
  }

  await pollJobState();
  if (sessionMode === 'auto') {
    await fetchSession();
  }
  startPolling();
}

elements.fetchSessionButton.addEventListener('click', fetchSession);
elements.copySessionButton.addEventListener('click', copySessionJson);
elements.convertCpaButton.addEventListener('click', convertActiveSessionToCpa);
elements.copyCpaButton.addEventListener('click', copyCpaJson);
elements.generateAliasesButton.addEventListener('click', generateAliases);
elements.copyAliasesButton.addEventListener('click', copyAliases);
elements.parseManualButton.addEventListener('click', useManualSession);
elements.importManualButton.addEventListener('click', importManualSessionFile);
elements.manualFileInput.addEventListener('change', handleManualFileSelection);
elements.manualJsonInput.addEventListener('input', () => {
  manualSessionJson = null;
  if (sessionMode === 'manual') {
    fullSessionJson = null;
    elements.sessionSummary.hidden = true;
    setSessionState('Manual needed', 'muted');
    clearCpaOutput();
    clearCpaOutput();
    setManualHelp('Parse the pasted JSON before running workspace actions.');
    setControlsEnabled(Boolean(activeTab?.url && isChatGptUrl(activeTab.url)));
  }
});
elements.sessionModeInputs.forEach((input) => input.addEventListener('change', () => setSessionMode(input.value)));
elements.detectButton.addEventListener('click', detectWorkspaces);
elements.fillDetectedButton.addEventListener('click', fillAccessibleDetectedIds);
elements.joinButton.addEventListener('click', startJoinJob);
elements.cancelJobButton.addEventListener('click', cancelJoinJob);
elements.clearLogButton.addEventListener('click', clearLog);
elements.workspaceInput.addEventListener('input', updateJoinButtonLabel);

initialize();
