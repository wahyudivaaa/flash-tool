# Flash tool

Flash tool is a standalone Chrome Manifest V3 extension for running authorized ChatGPT workspace join workflows from your own browser session. It works directly on `chatgpt.com` or `chat.openai.com`, keeps the long-running queue inside the active ChatGPT tab, and supports two session sources:

- **Auto detect**: read `/api/auth/session` from the active or existing ChatGPT tab.
- **Manual JSON**: paste or import a local `/api/auth/session` JSON when you want to provide the session payload yourself.

The extension is intentionally local-first: there is no backend, no external gateway, no token persistence, and no `chrome.storage` session storage.

## Features

- Queue one or many authorized ChatGPT workspace IDs.
- Continue the queue even when the extension popup closes, because the job runner lives in `content.js` inside the ChatGPT tab.
- Auto-detect session JSON from the connected ChatGPT tab.
- Paste/import manual session JSON for flexible local workflows.
- Detect visible ChatGPT workspaces and classify them as accessible, deactivated, unauthorized, or unknown.
- Fill the join textarea from detected accessible workspace IDs.
- Leave a detected workspace after explicit confirmation.
- Retry invite request/accept calls and verify membership with multiple sources.
- Reload-check fallback verifies the exact candidate workspace ID only, so one successful workspace cannot create fake success for another queued workspace.
- Polished popup UI and Chrome extension icon assets.

## Safety Model

Use Flash tool only with workspace IDs you are authorized or invited to join.

Flash tool does **not**:

- Call a private gateway or external backend.
- Use private gateway secrets.
- Store ChatGPT tokens or full session JSON in `chrome.storage`, `localStorage`, files, or external services.
- Write tokens to persistent browser storage.
- Render raw upstream response bodies in the popup.

Flash tool does:

- Send same-origin requests from the ChatGPT tab to ChatGPT relative endpoints such as `/api/auth/session` and `/backend-api/...`.
- Keep popup session state in popup memory only.
- Keep job state in content-script memory for the active ChatGPT tab.
- Store only non-token reload continuation metadata in `sessionStorage` when a refresh check is needed.
- Read ChatGPT's account-switch metadata from `localStorage` for exact workspace verification, without writing to it.

## Requirements

- Google Chrome or another Chromium browser that supports Manifest V3.
- A logged-in ChatGPT session on `https://chatgpt.com` or `https://chat.openai.com`.
- Workspace IDs that your account is authorized to join or manage.

No Node dependencies or build step are required.

## Installation

1. Clone or download this repository.
2. Open Chrome and visit `chrome://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select the `flash-tool` folder, the folder containing `manifest.json`.
6. Open `https://chatgpt.com` while logged in.
7. Click the **Flash tool** extension icon.

## Session Modes

### Auto Detect

Auto mode is the default. Click **Fetch session** and Flash tool asks the connected ChatGPT tab to fetch `/api/auth/session`. The popup shows a sanitized summary:

- user name
- email
- token preview
- expiry

The full JSON is kept only in memory. **Copy active JSON** is available for local inspection when you explicitly click it.

### Manual JSON

Manual mode lets you paste or import a local `/api/auth/session` response.

1. Choose **Manual JSON**.
2. Paste JSON that includes an `accessToken` field.
3. Click **Use manual JSON**.
4. Flash tool validates the JSON locally and shows the sanitized summary.
5. Detect, join, and leave actions pass that session to the content script only for the current in-memory action.

Manual JSON is not persisted. If ChatGPT reloads during a manual-mode queue, remaining queued workspace IDs are stopped with a clear message because the pasted token cannot be safely restored across reloads.

## Usage

1. Open a ChatGPT tab and sign in.
2. Open Flash tool.
3. Choose **Auto detect** or **Manual JSON**.
4. Load a session summary.
5. Optional: click **Detect workspaces** to inspect visible workspaces.
6. Paste workspace IDs into the textarea. New lines, commas, and spaces are accepted.
7. Click **Start join**.
8. Leave the ChatGPT tab open while the queue runs.
9. Reopen the popup any time to reconnect to the running tab job.
10. Click **Cancel queue** if you need to stop queued items.

## Verification Flow

For each workspace ID, Flash tool:

1. Validates the workspace ID format.
2. Checks whether membership is already visible.
3. Posts `/backend-api/accounts/{workspaceId}/invites/request`.
4. Posts `/backend-api/accounts/{workspaceId}/invites/accept`.
5. Rechecks membership with retry delays of `0`, `1200`, `2500`, `5000`, and `9000` milliseconds.
6. Verifies membership using exact account visibility, exact account-switch metadata, or current-user membership evidence from `accounts/{workspaceId}/users`.
7. If invite request and accept succeed but normal verification still misses the workspace, stores only `{ candidateId, remainingIds, previousResults }` plus non-token metadata in `sessionStorage`, reloads the ChatGPT tab, and waits up to 12 seconds for the exact candidate workspace ID to appear in ChatGPT account-switch data.

The reload fallback never treats a different visible K12/workspace entry as success for the current candidate.

## Permissions

`manifest.json` uses:

- `activeTab`: connect to the current ChatGPT tab after user action.
- `tabs`: find an existing ChatGPT tab when the popup is opened from another tab.
- `scripting`: available for extension tab integration.
- Host permissions for `https://chatgpt.com/*` and `https://chat.openai.com/*` so the content script can run only on ChatGPT domains.

## Project Structure

```text
flash-tool/
+-- manifest.json
+-- popup.html
+-- popup.css
+-- popup.js
+-- content.js
+-- icons/
¦   +-- icon.svg
¦   +-- icon-16.png
¦   +-- icon-32.png
¦   +-- icon-48.png
¦   +-- icon-128.png
+-- README.md
```

## Development

There is no bundler. Edit the source files directly and reload the unpacked extension in `chrome://extensions`.

Useful local checks:

```powershell
node --check .\content.js
node --check .\popup.js
node -e "JSON.parse(require('fs').readFileSync('manifest.json','utf8')); console.log('manifest ok')"
```

Static safety checks used during development:

```powershell
findstr /s /n /i /c:"K12_GATEWAY_SECRET" /c:"chrome.storage" /c:"localStorage.setItem" /c:"localStorage.removeItem" "*.js"
findstr /s /n /i /c:"fetch('https://" /c:"/detach" /c:"/workspace/leave" /c:"/accounts/reactivate" /c:"/workspace/reactivate" "*.js"
```

## Packaging

For local distribution, zip the repository contents except `.git`, temporary files, screenshots, and generated archives. The zip root should contain `manifest.json` directly.

PowerShell example:

```powershell
Compress-Archive -Path manifest.json,popup.html,popup.css,popup.js,content.js,icons,README.md -DestinationPath flash-tool.zip -Force
```

## Privacy Notes

Manual session JSON may contain sensitive tokens. Paste it only on your own machine, do not share screenshots containing it, and avoid committing copied session data to any repository. Flash tool intentionally avoids persistent token storage, but your clipboard and browser memory are still controlled by your local environment.

## License

No open-source license has been declared yet. Until a license is added, all rights are reserved by the repository owner.