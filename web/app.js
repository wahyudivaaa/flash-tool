const elements = {
  sessionInput: document.getElementById('sessionInput'),
  convertButton: document.getElementById('convertButton'),
  detectClipboardButton: document.getElementById('detectClipboardButton'),
  copyCpaButton: document.getElementById('copyCpaButton'),
  clearButton: document.getElementById('clearButton'),
  cpaOutput: document.getElementById('cpaOutput'),
  convertState: document.getElementById('convertState'),
  detectSummary: document.getElementById('detectSummary'),
  aliasEmail: document.getElementById('aliasEmail'),
  aliasProvider: document.getElementById('aliasProvider'),
  aliasCount: document.getElementById('aliasCount'),
  aliasTags: document.getElementById('aliasTags'),
  aliasHelp: document.getElementById('aliasHelp'),
  aliasOutput: document.getElementById('aliasOutput'),
  aliasState: document.getElementById('aliasState'),
  generateAliasesButton: document.getElementById('generateAliasesButton'),
  copyAliasesButton: document.getElementById('copyAliasesButton')
};

let latestCpaJson = '';
let latestAliases = [];

function setState(element, text) {
  element.textContent = text;
}

function updateJsonDetection() {
  const result = FlashToolConverter.detectInputJson(elements.sessionInput.value);
  elements.detectSummary.textContent = result.message;
  elements.detectSummary.dataset.kind = result.kind;
  setState(elements.convertState, result.label);
  elements.convertButton.disabled = !result.convertible;
  if (!result.convertible) {
    latestCpaJson = '';
    elements.cpaOutput.value = '';
    elements.copyCpaButton.disabled = true;
  }
}

async function detectFromClipboard() {
  if (!navigator.clipboard?.readText) {
    elements.detectSummary.textContent = 'Clipboard read is not available in this browser. Paste the JSON manually instead.';
    elements.detectSummary.dataset.kind = 'invalid';
    setState(elements.convertState, 'Clipboard unavailable');
    return;
  }

  try {
    const text = await navigator.clipboard.readText();
    elements.sessionInput.value = text;
    updateJsonDetection();
  } catch {
    elements.detectSummary.textContent = 'Clipboard permission was denied. Paste the JSON manually or allow clipboard access.';
    elements.detectSummary.dataset.kind = 'invalid';
    setState(elements.convertState, 'Clipboard denied');
  }
}

function convertSession() {
  try {
    latestCpaJson = FlashToolConverter.stringifyCpa(elements.sessionInput.value);
    elements.cpaOutput.value = latestCpaJson;
    elements.copyCpaButton.disabled = false;
    setState(elements.convertState, 'Converted');
    elements.detectSummary.textContent = 'ChatGPT session converted to CPA JSON locally.';
    elements.detectSummary.dataset.kind = 'converted';
  } catch (error) {
    latestCpaJson = '';
    elements.cpaOutput.value = '';
    elements.copyCpaButton.disabled = true;
    setState(elements.convertState, error instanceof Error ? error.message : 'Failed');
  }
}

async function copyCpa() {
  if (!latestCpaJson) return;
  await navigator.clipboard.writeText(latestCpaJson);
  setState(elements.convertState, 'Copied');
}

function clearAll() {
  latestCpaJson = '';
  elements.sessionInput.value = '';
  elements.cpaOutput.value = '';
  elements.copyCpaButton.disabled = true;
  updateJsonDetection();
}

function generateAliases() {
  try {
    latestAliases = FlashToolConverter.generateEmailAliases({
      email: elements.aliasEmail.value,
      provider: elements.aliasProvider.value,
      tags: elements.aliasTags.value,
      count: elements.aliasCount.value
    });
    elements.aliasOutput.value = latestAliases.join('\n');
    elements.copyAliasesButton.disabled = latestAliases.length === 0;
    setState(elements.aliasState, `${latestAliases.length} aliases`);
    elements.aliasHelp.textContent = elements.aliasProvider.value === 'gmail-dot'
      ? 'Gmail ignores dots in gmail.com/googlemail.com local parts. Generated addresses route to the same inbox.'
      : 'Plus aliases use +tag receive-only subaddressing. Outlook.com and Exchange Online support this, but some signup forms reject +.';
  } catch (error) {
    latestAliases = [];
    elements.aliasOutput.value = '';
    elements.copyAliasesButton.disabled = true;
    setState(elements.aliasState, 'Failed');
    elements.aliasHelp.textContent = error instanceof Error ? error.message : 'Alias generation failed.';
  }
}

async function copyAliases() {
  if (!latestAliases.length) return;
  await navigator.clipboard.writeText(latestAliases.join('\n'));
  setState(elements.aliasState, 'Copied');
}

elements.sessionInput.addEventListener('input', updateJsonDetection);
elements.detectClipboardButton.addEventListener('click', detectFromClipboard);
elements.convertButton.addEventListener('click', convertSession);
elements.copyCpaButton.addEventListener('click', copyCpa);
elements.clearButton.addEventListener('click', clearAll);
elements.generateAliasesButton.addEventListener('click', generateAliases);
elements.copyAliasesButton.addEventListener('click', copyAliases);
updateJsonDetection();
