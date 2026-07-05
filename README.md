# Flash tool

Flash tool is a standalone Chrome Manifest V3 extension and static web tool for local ChatGPT session utilities. It can run authorized ChatGPT workspace join queues from a ChatGPT tab, convert a ChatGPT session JSON into CPA `codex` JSON locally, and generate Gmail/Outlook email aliases.

The extension supports two session sources:

- **Auto detect**: read `/api/auth/session` from the active or existing ChatGPT tab.
- **Manual JSON**: paste or import a local `/api/auth/session` JSON.

The web version supports manual paste conversion only. It is static-only and does not have API routes, serverless functions, analytics, or token-bearing network requests.

## Features

- Queue one or many authorized ChatGPT workspace IDs.
- Keep the long-running queue in `content.js` inside the ChatGPT tab, so the popup can close while the queue continues.
- Auto-detect session JSON from a connected ChatGPT tab.
- Paste/import manual session JSON for local workflows.
- Detect visible ChatGPT workspaces and classify them as accessible, deactivated, unauthorized, or unknown.
- Fill the join textarea from detected accessible workspace IDs.
- Leave a detected workspace after explicit confirmation.
- Convert active or manual ChatGPT session JSON into CPA `codex` JSON locally.
- Copy generated CPA JSON with an explicit user action.
- Generate Gmail dot aliases, Gmail plus aliases, and Outlook plus aliases.
- Static Vercel-ready web UI for manual CPA conversion and alias generation.
- Polished popup UI and Chrome extension icon assets.

## Safety Model

Use Flash tool only with workspace IDs and session data you are authorized to use.

Flash tool does **not**:

- Call a private gateway or external backend.
- Use private gateway secrets.
- Store ChatGPT tokens or full session JSON in `chrome.storage`, `localStorage`, files, or external services.
- Send CPA converter input or output to a server.
- Write tokens to persistent browser storage.
- Render raw upstream response bodies in the popup.

Flash tool does:

- Send same-origin requests from the ChatGPT tab to ChatGPT relative endpoints such as `/api/auth/session` and `/backend-api/...` for extension workspace actions.
- Keep popup session state in popup memory only.
- Keep job state in content-script memory for the active ChatGPT tab.
- Store only non-token reload continuation metadata in `sessionStorage` when a refresh check is needed.
- Read ChatGPT's account-switch metadata from `localStorage` for exact workspace verification, without writing to it.

The CPA output contains credentials. Do not publish it, log it, paste it into untrusted services, or share screenshots containing it.

## Requirements

- Google Chrome or another Chromium browser that supports Manifest V3.
- A logged-in ChatGPT session on `https://chatgpt.com` or `https://chat.openai.com` for extension auto-detect/workspace actions.
- Workspace IDs that your account is authorized to join or manage.

No Node dependencies or build step are required.

## Extension Installation

1. Clone or download this repository.
2. Open Chrome and visit `chrome://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select this repository folder, the folder containing `manifest.json`.
6. Open `https://chatgpt.com` while logged in.
7. Click the **Flash tool** extension icon.

## Extension Usage

1. Open a ChatGPT tab and sign in.
2. Open Flash tool.
3. Choose **Auto detect** or **Manual JSON**.
4. Load a session summary.
5. Optional: click **Convert active session** to generate CPA JSON locally.
6. Optional: click **Detect workspaces** to inspect visible workspaces.
7. Paste workspace IDs into the textarea. New lines, commas, and spaces are accepted.
8. Click **Start join**.
9. Leave the ChatGPT tab open while the queue runs.
10. Reopen the popup any time to reconnect to the running tab job.

## Session Modes

### Auto Detect

Auto mode asks the connected ChatGPT tab to fetch `/api/auth/session`. The popup shows only a sanitized summary:

- user name
- email
- token preview
- expiry

The full JSON is kept only in memory. **Copy active JSON** is available only when you explicitly click it.

### Manual JSON

Manual mode lets you paste or import a local `/api/auth/session` response.

1. Choose **Manual JSON**.
2. Paste JSON that includes an `accessToken` field.
3. Click **Use manual JSON**.
4. Flash tool validates the JSON locally and shows a sanitized summary.
5. Detect, join, leave, and CPA conversion actions use that session only in memory.

Manual JSON is not persisted. If ChatGPT reloads during a manual-mode queue, remaining queued workspace IDs are stopped with a clear message because the pasted token cannot be safely restored across reloads.

## CPA JSON Converter

Flash tool converts ChatGPT session-like JSON into the common CPA `codex` shape:

```json
{
  "type": "codex",
  "email": "account@example.com",
  "expired": "2026-07-15 16:42:16 +0800",
  "id_token": "...",
  "account_id": "...",
  "disabled": false,
  "access_token": "...",
  "session_token": "...",
  "last_refresh": "...",
  "refresh_token": "..."
}
```

Field mapping is local and defensive:

- `accessToken` or `access_token` becomes `access_token`.
- `user.email`, profile claims, or token profile fields become `email`.
- ChatGPT account ID is inferred from session fields or JWT auth claims when present.
- Expiration is inferred from `access_token.exp` or session expiry fields.
- If no real `id_token` exists, Flash tool creates a local compatibility JWT with inferred account/email claims.
- ChatGPT web sessions often do not include `refresh_token`, so generated CPA JSON may not be refreshable after the access token expires.

The web app can only convert manually pasted JSON. Normal web pages cannot read `chatgpt.com` session JSON across origins, and this project does not use a proxy to bypass that.

## Email Alias Generator

Flash tool includes three local alias modes:

- **Gmail dot trick**: generates dot variants for `gmail.com` and `googlemail.com`; Gmail routes them to the same inbox.
- **Gmail plus aliases**: generates `name+tag@gmail.com` receive-only aliases.
- **Outlook plus aliases**: generates `name+tag@outlook.com` style receive-only aliases. Microsoft documents plus addressing for Exchange Online, and Outlook.com commonly supports plus subaddresses, but some websites reject `+` in signup forms.

## Verification Flow

For each workspace ID, Flash tool:

1. Validates the workspace ID format.
2. Checks whether membership is already visible.
3. Posts `/backend-api/accounts/{workspaceId}/invites/request`.
4. Posts `/backend-api/accounts/{workspaceId}/invites/accept`.
5. Rechecks membership with retry delays of `0`, `1200`, `2500`, `5000`, and `9000` milliseconds.
6. Verifies membership using exact account visibility, exact account-switch metadata, or current-user membership evidence from `accounts/{workspaceId}/users`.
7. If invite request and accept succeed but normal verification still misses the workspace, stores only non-token pending metadata in `sessionStorage`, reloads the ChatGPT tab, and waits up to 12 seconds for the exact candidate workspace ID to appear in ChatGPT account-switch data.

The reload fallback never treats a different visible workspace entry as success for the current candidate.

## Permissions

`manifest.json` uses:

- `activeTab`: connect to the current ChatGPT tab after user action.
- `tabs`: find an existing ChatGPT tab when the popup is opened from another tab.
- `scripting`: inject/reconnect the content script when needed.
- Host permissions for `https://chatgpt.com/*` and `https://chat.openai.com/*` so the content script runs only on ChatGPT domains.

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
+-- shared/
¦   +-- cpa-converter.js
+-- tests/
¦   +-- cpa-converter.test.js
+-- web/
¦   +-- index.html
¦   +-- styles.css
¦   +-- app.js
¦   +-- cpa-converter.js
¦   +-- icon.svg
+-- vercel.json
+-- README.md
```

## Development

There is no bundler. Edit the source files directly and reload the unpacked extension in `chrome://extensions`.

Useful local checks:

```powershell
node --check .\content.js
node --check .\popup.js
node --check .\shared\cpa-converter.js
node --check .\web\app.js
node -e "JSON.parse(require('fs').readFileSync('manifest.json','utf8')); JSON.parse(require('fs').readFileSync('vercel.json','utf8')); console.log('json ok')"
node --test .\tests\cpa-converter.test.js
```

Static safety checks used during development:

```powershell
findstr /s /n /i /c:"K12_GATEWAY_SECRET" /c:"chrome.storage" /c:"localStorage.setItem" /c:"localStorage.removeItem" "*.js" "*.html" "*.md"
findstr /s /n /i /c:"fetch(" /c:"XMLHttpRequest" /c:"sendBeacon" "web\*.js" "web\*.html"
```

## Web Preview

The web app is static. Any local static server can serve the repository root.

```powershell
npx serve .
```

Then open the local URL and use the web UI manually. The web UI has a CSP with `connect-src 'none'`.

## Vercel Deployment

The repository includes `vercel.json` for static deployment. The root URL rewrites to `web/index.html`, and static assets are served from `web/`. There are no API routes or serverless functions.

Typical deployment command:

```powershell
vercel --prod
```

Only deploy this as a static app. Do not add analytics, API routes, session replay, or server-side logging around token-bearing inputs.

## Packaging Extension

For local extension distribution, zip the repository contents except `.git`, temporary files, screenshots, generated archives, tests, and web-only files. The zip root should contain `manifest.json` directly.

PowerShell example:

```powershell
Compress-Archive -Path manifest.json,popup.html,popup.css,popup.js,content.js,icons,shared,README.md -DestinationPath flash-tool.zip -Force
```

## Privacy Notes

Manual session JSON and CPA JSON may contain sensitive tokens. Paste them only on your own machine, do not share screenshots containing them, and avoid committing copied session data to any repository. Flash tool intentionally avoids persistent token storage, but your clipboard and browser memory are still controlled by your local environment.

## License

No open-source license has been declared yet. Until a license is added, all rights are reserved by the repository owner.