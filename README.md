# Flash tool

Flash tool is a local-first Chrome/Chromium Manifest V3 extension and static web app for personal ChatGPT session utilities. It can run authorized ChatGPT workspace join queues from a ChatGPT tab, convert ChatGPT session JSON into CPA `codex` JSON, and generate Gmail/Outlook email aliases.

- Repository: `https://github.com/wahyudivaaa/flash-tool`
- Web app: `https://flash-tool-six.vercel.app`

## Language

- [English](#english)
- [Bahasa Indonesia](#bahasa-indonesia)

---

# English

## Overview

Flash tool has two surfaces:

1. **Browser extension**: runs on `chatgpt.com` or `chat.openai.com` and can read the active ChatGPT session from that same ChatGPT tab after user action.
2. **Static web app**: runs as a local-only converter and alias generator. It does not have server-side code and cannot directly read a ChatGPT session from another origin.

The project is intentionally simple: plain HTML, CSS, and JavaScript. There is no bundler or required build step for the extension or web app.

## Features

### Extension

- Auto-detect ChatGPT session JSON from a logged-in ChatGPT tab.
- Accept manually pasted or imported `/api/auth/session` JSON.
- Convert active or manual ChatGPT session JSON into CPA `codex` JSON locally.
- Queue one or many authorized ChatGPT workspace IDs.
- Keep long-running join jobs inside `content.js`, so the popup can be closed while the ChatGPT tab continues running the queue.
- Detect visible ChatGPT workspaces and classify them as accessible, deactivated, unauthorized, or unknown.
- Fill the join textarea from detected accessible workspace IDs.
- Leave a detected workspace after explicit confirmation.
- Generate Gmail dot aliases, Gmail plus aliases, and Outlook plus aliases.

### Web App

- Static-only CPA converter and alias generator.
- Detect pasted JSON type in the textarea.
- Convert manually pasted ChatGPT session JSON into CPA `codex` JSON locally.
- Read JSON from clipboard only after the user clicks **Detect from clipboard** and the browser grants permission.
- Generate Gmail dot aliases, Gmail plus aliases, and Outlook plus aliases.
- Run with a strict CSP that blocks page scripts from making network requests.

## Safety Model

Use Flash tool only with accounts, workspace IDs, and session data that you are authorized to use. CPA JSON contains credentials. Treat it like a password.

Flash tool does **not**:

- Call the Flash OTP gateway or any private backend.
- Use `K12_GATEWAY_SECRET` or any server secret.
- Store ChatGPT tokens or full session JSON in `chrome.storage`, `localStorage`, files, or external services.
- Send CPA converter input or output to a server.
- Add analytics, tracking pixels, or session replay.
- Render raw upstream error bodies in the popup.

Flash tool does:

- Send same-origin requests from the ChatGPT tab to ChatGPT relative endpoints such as `/api/auth/session` and `/backend-api/...` for extension actions.
- Keep popup session state in popup memory only.
- Keep job state in content-script memory for the active ChatGPT tab.
- Store only non-token reload continuation metadata in `sessionStorage` when a refresh check is needed.
- Read ChatGPT account-switch metadata from `localStorage` for exact workspace verification, without writing to it.

## Why Auto-Detect Works in the Extension but Not the Web App

The extension can auto-detect session JSON because its content script runs on the ChatGPT origin after the user opens ChatGPT and grants extension access. From that page context, the extension can make same-origin requests to ChatGPT endpoints.

A deployed web page such as `https://flash-tool-six.vercel.app` cannot directly read `https://chatgpt.com/api/auth/session`. Browser same-origin policy separates different schemes, hosts, and ports. Unless ChatGPT explicitly allows credentialed cross-origin reads through CORS, the browser blocks the response. Flash tool intentionally does not add a proxy because that would move token-bearing session data through a server.

Use one of these flows instead:

- Use the extension for auto-detect.
- Use the web app by pasting JSON manually.
- Use **Detect from clipboard** after copying JSON yourself.

## Requirements

- Google Chrome or another Chromium browser that supports Manifest V3.
- A logged-in ChatGPT session on `https://chatgpt.com` or `https://chat.openai.com` for extension auto-detect and workspace actions.
- Workspace IDs that your account is authorized to join or manage.
- Node.js only for optional syntax checks and tests.

## Install the Extension

1. Clone or download this repository.
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select the repository folder that contains `manifest.json`.
6. Open `https://chatgpt.com` while logged in.
7. Click the **Flash tool** extension icon.

After editing extension files, click the reload button for Flash tool in `chrome://extensions`, then reopen the popup.

## Extension Usage

### Auto Detect Session

1. Open `https://chatgpt.com` or `https://chat.openai.com` and sign in.
2. Open the Flash tool popup.
3. Choose **Auto detect**.
4. Click **Fetch session**.
5. Confirm the sanitized summary: user, email, token preview, and expiry.
6. Optional: click **Convert active session** to generate CPA JSON locally.
7. Optional: click **Copy active JSON** only if you intentionally need the raw session JSON.

### Manual JSON Session

1. Choose **Manual JSON**.
2. Paste JSON that includes `accessToken` or `access_token`.
3. Or click **Import file** and select a `.json` or `.txt` file.
4. Click **Use manual JSON**.
5. Flash tool validates it locally and shows a sanitized summary.
6. Conversion, detect, join, and leave actions use that session only in memory.

Manual JSON is not persisted. If ChatGPT reloads during a manual-mode queue, remaining workspace IDs stop with a clear message because the pasted token cannot be safely restored across reloads.

### Workspace Join Queue

1. Load a session using Auto detect or Manual JSON.
2. Paste workspace IDs into the workspace textarea. New lines, commas, and spaces are accepted.
3. Click **Start join**.
4. Leave the ChatGPT tab open while the queue runs.
5. You may close the popup. The content script keeps the queue running inside the ChatGPT tab.
6. Reopen the popup any time to reconnect to the running job.
7. Use **Cancel** if you need to stop the queue.

### Detect and Leave Workspaces

1. Load a session.
2. Click **Detect workspaces**.
3. Review detected workspaces and statuses.
4. Click **Fill accessible** to copy accessible workspace IDs into the join textarea.
5. Click **Leave** only after confirming you really want to leave the selected workspace.

## Web App Usage

Open `https://flash-tool-six.vercel.app` or serve the repository locally.

CPA converter flow:

1. Paste ChatGPT session JSON into **Session JSON**.
2. Flash tool detects the JSON type automatically.
3. Click **Convert to CPA JSON**.
4. Click **Copy CPA JSON** only when you are ready to use it.
5. Click **Clear** after use.

Clipboard flow:

1. Copy session JSON yourself.
2. Open the web app over HTTPS.
3. Click **Detect from clipboard**.
4. If the browser denies clipboard permission, paste manually instead.

## CPA JSON Converter

Flash tool converts ChatGPT session-like JSON into this CPA `codex` shape:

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

Field mapping:

- `accessToken` or `access_token` becomes `access_token`.
- `user.email`, profile claims, or token profile fields become `email`.
- ChatGPT account ID is inferred from session fields or JWT auth claims when present.
- Expiration is inferred from `access_token.exp` or session expiry fields.
- If no real `id_token` exists, Flash tool creates a local compatibility JWT with inferred account/email claims.
- ChatGPT web sessions often do not include `refresh_token`, so generated CPA JSON may not be refreshable after the access token expires.

## Email Alias Tools

### Gmail Dot Trick

For regular Gmail addresses, dots in the username do not change the destination inbox. Google documents that `johnsmith@gmail.com`, `john.smith@gmail.com`, and `j.o.h.n.s.m.i.t.h@gmail.com` go to the same inbox. This does not apply the same way to Google Workspace, work, or school domains.

### Gmail Plus and Outlook Plus

Plus addressing uses `<local-part>+<tag>@<domain>`. It is useful for filtering, signup testing, and disposable receive-only addresses. Microsoft documents plus addressing for Exchange Online as dynamic disposable recipient addresses. Some websites reject `+` even though it is valid in email local-parts.

## Workspace Verification Flow

For each workspace ID, Flash tool:

1. Validates the workspace ID format.
2. Checks whether membership is already visible.
3. Posts `/backend-api/accounts/{workspaceId}/invites/request`.
4. Posts `/backend-api/accounts/{workspaceId}/invites/accept`.
5. Rechecks membership with retry delays of `0`, `1200`, `2500`, `5000`, and `9000` milliseconds.
6. Verifies membership using exact account visibility, exact account-switch metadata, or current-user membership evidence from `accounts/{workspaceId}/users`.
7. If invite request and accept succeed but normal verification still misses the workspace, stores only non-token pending metadata in `sessionStorage`, reloads the ChatGPT tab, and waits up to 12 seconds for the exact candidate workspace ID to appear in ChatGPT account-switch data.

The reload fallback never treats a different visible workspace as success for the current candidate.

## Permissions

`manifest.json` uses:

- `activeTab`: connect to the current ChatGPT tab after user action.
- `tabs`: find an existing ChatGPT tab when the popup is opened from another tab.
- `scripting`: inject or reconnect the content script when needed.
- `host_permissions`: allow the content script only on `https://chatgpt.com/*` and `https://chat.openai.com/*`.
- `content_scripts`: load `content.js` at `document_idle` on ChatGPT domains.

## Project Structure

```text
flash-tool/
|-- manifest.json
|-- popup.html
|-- popup.css
|-- popup.js
|-- content.js
|-- icons/
|   |-- icon.svg
|   |-- icon-16.png
|   |-- icon-32.png
|   |-- icon-48.png
|   `-- icon-128.png
|-- shared/
|   `-- cpa-converter.js
|-- tests/
|   `-- cpa-converter.test.js
|-- web/
|   |-- index.html
|   |-- styles.css
|   |-- app.js
|   |-- cpa-converter.js
|   `-- icon.svg
|-- index.html
|-- styles.css
|-- app.js
|-- cpa-converter.js
|-- icon.svg
|-- vercel.json
`-- README.md
```

## Development

There is no bundler. Edit source files directly, then reload the unpacked extension in `chrome://extensions`.

Useful checks:

```powershell
node --check .\content.js
node --check .\popup.js
node --check .\app.js
node --check .\shared\cpa-converter.js
node --check .\web\app.js
node -e "JSON.parse(require('fs').readFileSync('manifest.json','utf8')); JSON.parse(require('fs').readFileSync('vercel.json','utf8')); console.log('json ok')"
node --test .\tests\cpa-converter.test.js
```

Static safety checks:

```powershell
findstr /s /n /i /c:"K12_GATEWAY_SECRET" /c:"chrome.storage" /c:"localStorage.setItem" /c:"localStorage.removeItem" "*.js" "*.html" "*.md"
findstr /s /n /i /c:"fetch(" /c:"XMLHttpRequest" /c:"sendBeacon" "web\*.js" "web\*.html"
```

The first check should not find secret usage or persistent token storage. The second check should confirm the web app is not adding token-bearing network calls.

## Local Web Preview

The web app is static. Any local static server can serve the repository root.

```powershell
npx serve .
```

Then open the local URL and use the web UI manually. The web UI includes CSP with `connect-src 'none'`, so page scripts are not allowed to make network requests.

## Vercel Deployment

The repository includes `vercel.json` for static deployment. `cleanUrls` is enabled, and headers include `Cache-Control: public, max-age=0, must-revalidate` plus `X-Content-Type-Options: nosniff`.

Typical deployment:

```powershell
vercel --prod
```

Only deploy this as a static app. Do not add analytics, API routes, session replay, or server-side logging around token-bearing inputs.

## Packaging Extension

For local extension distribution, zip only the extension files. The zip root should contain `manifest.json` directly.

```powershell
Compress-Archive -Path manifest.json,popup.html,popup.css,popup.js,content.js,icons,shared,README.md -DestinationPath flash-tool.zip -Force
```

Do not include `.git`, `.vercel`, screenshots, temporary files, tests, or web-only files unless you intentionally want to share them.

## Troubleshooting

### The Popup Says to Open ChatGPT

Open `https://chatgpt.com` or `https://chat.openai.com`, sign in, then click the extension again. The extension host permissions are intentionally limited to ChatGPT domains.

### Fetch Session Fails

Refresh the ChatGPT tab, confirm you are logged in, then click **Fetch session** again. If ChatGPT changed its session endpoint or response shape, use Manual JSON and inspect the console.

### Web Clipboard Detection Is Denied

Clipboard reads require browser permission and a user gesture on secure contexts. Click the button directly, allow permission if prompted, or paste the JSON manually.

### Web App Cannot Auto-Fetch ChatGPT Session

This is expected. Same-origin policy prevents a Vercel page from reading `chatgpt.com` session responses. Use the extension or paste JSON manually.

### Plus Aliases Are Rejected by a Website

Some signup forms reject `+` even though plus addressing is valid. Try Gmail dot aliases for regular Gmail addresses or use another mailbox.

## Research References

Official references used to document the behavior and limitations:

- Chrome Extensions: loading an unpacked extension from `chrome://extensions` with Developer mode and **Load unpacked**.
  - `https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world`
- Chrome Extensions: content scripts run in the context of web pages and can interact with pages matched by the extension.
  - `https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts`
- MDN Clipboard API: `navigator.clipboard.readText()` is permission, user-gesture, and secure-context sensitive.
  - `https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/readText`
- MDN Same-origin policy: web origins are separated by scheme, host, and port.
  - `https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy`
- Google Gmail Help: dots do not matter for regular Gmail addresses.
  - `https://support.google.com/mail/answer/7436150`
- Microsoft Learn: plus addressing in Exchange Online supports dynamic disposable recipient addresses in `<local-part>+<tag>@<domain>` form.
  - `https://learn.microsoft.com/en-us/exchange/recipients-in-exchange-online/plus-addressing-in-exchange-online`
- Vercel docs: `vercel.json` supports `cleanUrls` and custom response headers for static projects.
  - `https://vercel.com/docs/project-configuration/vercel-json`

---

# Bahasa Indonesia

## Ringkasan

Flash tool punya dua bentuk penggunaan:

1. **Extension browser**: berjalan di `chatgpt.com` atau `chat.openai.com` dan bisa membaca session ChatGPT aktif dari tab ChatGPT yang sama setelah user melakukan action.
2. **Web app statis**: berjalan sebagai converter lokal dan generator alias email. Tidak ada server-side code dan tidak bisa langsung membaca session ChatGPT dari origin lain.

Project ini sengaja dibuat sederhana: HTML, CSS, dan JavaScript biasa. Tidak ada bundler atau build step wajib untuk extension maupun web app.

## Fitur

### Extension

- Auto-detect JSON session ChatGPT dari tab ChatGPT yang sudah login.
- Menerima JSON `/api/auth/session` yang dipaste atau diimport manual.
- Mengonversi session ChatGPT aktif/manual menjadi CPA `codex` JSON secara lokal.
- Menjalankan antrean untuk satu atau banyak workspace ID ChatGPT yang authorized.
- Menyimpan long-running join job di `content.js`, jadi popup boleh ditutup saat tab ChatGPT tetap menjalankan antrean.
- Mendeteksi workspace ChatGPT yang terlihat dan mengelompokkan statusnya: accessible, deactivated, unauthorized, atau unknown.
- Mengisi textarea join dari workspace ID accessible yang terdeteksi.
- Leave workspace yang terdeteksi setelah konfirmasi eksplisit.
- Membuat Gmail dot aliases, Gmail plus aliases, dan Outlook plus aliases.

### Web App

- CPA converter dan alias generator yang murni statis.
- Mendeteksi tipe JSON yang dipaste di textarea.
- Mengonversi JSON session ChatGPT yang dipaste manual menjadi CPA `codex` JSON secara lokal.
- Membaca JSON dari clipboard hanya setelah user klik **Detect from clipboard** dan browser memberi izin.
- Membuat Gmail dot aliases, Gmail plus aliases, dan Outlook plus aliases.
- Berjalan dengan CSP ketat yang memblokir script halaman membuat network request.

## Model Keamanan

Gunakan Flash tool hanya untuk akun, workspace ID, dan data session yang memang kamu punya izin untuk pakai. CPA JSON berisi credential. Perlakukan seperti password.

Flash tool **tidak**:

- Memanggil Flash OTP gateway atau private backend apa pun.
- Menggunakan `K12_GATEWAY_SECRET` atau secret server apa pun.
- Menyimpan token ChatGPT atau full session JSON di `chrome.storage`, `localStorage`, file, atau layanan eksternal.
- Mengirim input/output CPA converter ke server.
- Menambahkan analytics, tracking pixel, atau session replay.
- Menampilkan raw upstream error body di popup.

Flash tool melakukan:

- Request same-origin dari tab ChatGPT ke endpoint relatif ChatGPT seperti `/api/auth/session` dan `/backend-api/...` untuk aksi extension.
- Menyimpan state session popup hanya di memory popup.
- Menyimpan state job di memory content script untuk tab ChatGPT aktif.
- Menyimpan hanya metadata lanjutan reload non-token di `sessionStorage` saat pengecekan refresh diperlukan.
- Membaca metadata account-switch ChatGPT dari `localStorage` untuk verifikasi workspace yang tepat, tanpa menulis ke `localStorage`.

## Kenapa Auto-Detect Bisa di Extension tapi Tidak di Web App

Extension bisa auto-detect session JSON karena content script berjalan di origin ChatGPT setelah user membuka ChatGPT dan memberi akses extension. Dari konteks halaman itu, extension bisa membuat request same-origin ke endpoint ChatGPT.

Web deploy seperti `https://flash-tool-six.vercel.app` tidak bisa langsung membaca `https://chatgpt.com/api/auth/session`. Same-origin policy browser memisahkan scheme, host, dan port yang berbeda. Kecuali ChatGPT secara eksplisit mengizinkan credentialed cross-origin read lewat CORS, browser akan memblokir response tersebut. Flash tool sengaja tidak menambahkan proxy karena proxy akan membuat data session yang berisi token melewati server.

Gunakan salah satu flow ini:

- Pakai extension untuk auto-detect.
- Pakai web app dengan paste JSON manual.
- Pakai **Detect from clipboard** setelah kamu copy JSON sendiri.

## Kebutuhan

- Google Chrome atau browser Chromium lain yang mendukung Manifest V3.
- Session ChatGPT yang sudah login di `https://chatgpt.com` atau `https://chat.openai.com` untuk auto-detect dan aksi workspace di extension.
- Workspace ID yang memang akun kamu authorized untuk join atau manage.
- Node.js hanya untuk syntax check dan test opsional.

## Instal Extension

1. Clone atau download repository ini.
2. Buka Chrome dan masuk ke `chrome://extensions`.
3. Aktifkan **Developer mode**.
4. Klik **Load unpacked**.
5. Pilih folder repository yang berisi `manifest.json`.
6. Buka `https://chatgpt.com` dan pastikan sudah login.
7. Klik icon extension **Flash tool**.

Setelah mengedit file extension, klik tombol reload untuk Flash tool di `chrome://extensions`, lalu buka ulang popup.

## Cara Pakai Extension

### Auto Detect Session

1. Buka `https://chatgpt.com` atau `https://chat.openai.com` dan login.
2. Buka popup Flash tool.
3. Pilih **Auto detect**.
4. Klik **Fetch session**.
5. Cek summary yang sudah disanitasi: user, email, preview token, dan expiry.
6. Opsional: klik **Convert active session** untuk membuat CPA JSON secara lokal.
7. Opsional: klik **Copy active JSON** hanya kalau kamu memang butuh raw session JSON.

### Manual JSON Session

1. Pilih **Manual JSON**.
2. Paste JSON yang memiliki `accessToken` atau `access_token`.
3. Atau klik **Import file** dan pilih file `.json` atau `.txt`.
4. Klik **Use manual JSON**.
5. Flash tool memvalidasi secara lokal dan menampilkan summary yang sudah disanitasi.
6. Aksi convert, detect, join, dan leave memakai session itu hanya di memory.

Manual JSON tidak dipersist. Jika ChatGPT reload saat antrean manual-mode berjalan, workspace ID yang tersisa akan berhenti dengan pesan yang jelas karena pasted token tidak bisa dipulihkan dengan aman setelah reload.

### Workspace Join Queue

1. Load session memakai Auto detect atau Manual JSON.
2. Paste workspace ID ke textarea workspace. Baris baru, koma, dan spasi diterima.
3. Klik **Start join**.
4. Biarkan tab ChatGPT tetap terbuka selama antrean berjalan.
5. Popup boleh ditutup. Content script tetap menjalankan antrean di dalam tab ChatGPT.
6. Buka ulang popup kapan saja untuk reconnect ke job yang sedang berjalan.
7. Pakai **Cancel** jika perlu menghentikan antrean.

### Detect dan Leave Workspace

1. Load session.
2. Klik **Detect workspaces**.
3. Cek workspace dan status yang terdeteksi.
4. Klik **Fill accessible** untuk mengisi workspace ID accessible ke textarea join.
5. Klik **Leave** hanya setelah memastikan benar-benar ingin keluar dari workspace tersebut.

## Cara Pakai Web App

Buka `https://flash-tool-six.vercel.app` atau jalankan repository secara lokal.

Alur CPA converter:

1. Paste ChatGPT session JSON ke **Session JSON**.
2. Flash tool otomatis mendeteksi tipe JSON.
3. Klik **Convert to CPA JSON**.
4. Klik **Copy CPA JSON** hanya saat sudah siap memakainya.
5. Klik **Clear** setelah selesai.

Alur clipboard:

1. Copy session JSON sendiri.
2. Buka web app melalui HTTPS.
3. Klik **Detect from clipboard**.
4. Jika browser menolak izin clipboard, paste manual saja.

## Konverter CPA JSON

Flash tool mengonversi JSON session ChatGPT-like menjadi bentuk CPA `codex` seperti ini:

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

Mapping field:

- `accessToken` atau `access_token` menjadi `access_token`.
- `user.email`, profile claims, atau token profile fields menjadi `email`.
- ChatGPT account ID diambil dari field session atau JWT auth claims jika ada.
- Expiration diambil dari `access_token.exp` atau field expiry session.
- Jika tidak ada `id_token` asli, Flash tool membuat compatibility JWT lokal dengan claim account/email yang bisa diinfer.
- Session web ChatGPT sering tidak memiliki `refresh_token`, jadi CPA JSON yang dibuat mungkin tidak bisa refresh setelah access token expired.

## Tool Alias Email

### Gmail Dot Trick

Untuk alamat Gmail biasa, titik di username tidak mengubah inbox tujuan. Google mendokumentasikan bahwa `johnsmith@gmail.com`, `john.smith@gmail.com`, dan `j.o.h.n.s.m.i.t.h@gmail.com` masuk ke inbox yang sama. Ini tidak berlaku sama untuk Google Workspace, kantor, atau sekolah.

### Gmail Plus dan Outlook Plus

Plus addressing memakai format `<local-part>+<tag>@<domain>`. Ini berguna untuk filter, testing signup, dan alamat receive-only disposable. Microsoft mendokumentasikan plus addressing untuk Exchange Online sebagai alamat penerima disposable dinamis. Beberapa website tetap menolak karakter `+` walaupun valid di local-part email.

## Alur Verifikasi Workspace

Untuk setiap workspace ID, Flash tool:

1. Memvalidasi format workspace ID.
2. Mengecek apakah membership sudah terlihat.
3. POST ke `/backend-api/accounts/{workspaceId}/invites/request`.
4. POST ke `/backend-api/accounts/{workspaceId}/invites/accept`.
5. Mengecek ulang membership dengan delay `0`, `1200`, `2500`, dan `9000` milidetik.
6. Memverifikasi membership memakai exact account visibility, exact account-switch metadata, atau bukti membership current-user dari `accounts/{workspaceId}/users`.
7. Jika invite request dan accept sukses tetapi verifikasi normal belum melihat workspace, Flash tool hanya menyimpan metadata pending non-token di `sessionStorage`, reload tab ChatGPT, lalu menunggu sampai 12 detik sampai candidate workspace ID yang tepat muncul di account-switch data ChatGPT.

Fallback reload tidak pernah menganggap workspace lain sebagai sukses untuk candidate saat ini.

## Permission

`manifest.json` memakai:

- `activeTab`: connect ke tab ChatGPT saat ini setelah user action.
- `tabs`: mencari tab ChatGPT yang sudah ada ketika popup dibuka dari tab lain.
- `scripting`: inject atau reconnect content script jika diperlukan.
- `host_permissions`: mengizinkan content script hanya di `https://chatgpt.com/*` dan `https://chat.openai.com/*`.
- `content_scripts`: memuat `content.js` pada `document_idle` di domain ChatGPT.

## Struktur Project

```text
flash-tool/
|-- manifest.json
|-- popup.html
|-- popup.css
|-- popup.js
|-- content.js
|-- icons/
|   |-- icon.svg
|   |-- icon-16.png
|   |-- icon-32.png
|   |-- icon-48.png
|   `-- icon-128.png
|-- shared/
|   `-- cpa-converter.js
|-- tests/
|   `-- cpa-converter.test.js
|-- web/
|   |-- index.html
|   |-- styles.css
|   |-- app.js
|   |-- cpa-converter.js
|   `-- icon.svg
|-- index.html
|-- styles.css
|-- app.js
|-- cpa-converter.js
|-- icon.svg
|-- vercel.json
`-- README.md
```

## Development Lokal

Tidak ada bundler. Edit file source langsung, lalu reload unpacked extension di `chrome://extensions`.

Check yang berguna:

```powershell
node --check .\content.js
node --check .\popup.js
node --check .\app.js
node --check .\shared\cpa-converter.js
node --check .\web\app.js
node -e "JSON.parse(require('fs').readFileSync('manifest.json','utf8')); JSON.parse(require('fs').readFileSync('vercel.json','utf8')); console.log('json ok')"
node --test .\tests\cpa-converter.test.js
```

Static safety checks:

```powershell
findstr /s /n /i /c:"K12_GATEWAY_SECRET" /c:"chrome.storage" /c:"localStorage.setItem" /c:"localStorage.removeItem" "*.js" "*.html" "*.md"
findstr /s /n /i /c:"fetch(" /c:"XMLHttpRequest" /c:"sendBeacon" "web\*.js" "web\*.html"
```

Check pertama seharusnya tidak menemukan secret usage atau persistent token storage. Check kedua seharusnya memastikan web app tidak menambahkan network call yang membawa token.

## Preview Web Lokal

Web app bersifat statis. Static server apa pun bisa serve root repository.

```powershell
npx serve .
```

Lalu buka URL lokal dan pakai UI web secara manual. Web UI memiliki CSP `connect-src 'none'`, jadi script halaman tidak diizinkan membuat network request.

## Deploy Vercel

Repository sudah memiliki `vercel.json` untuk deploy statis. `cleanUrls` aktif, dan headers mencakup `Cache-Control: public, max-age=0, must-revalidate` plus `X-Content-Type-Options: nosniff`.

Perintah deploy umum:

```powershell
vercel --prod
```

Deploy hanya sebagai app statis. Jangan tambahkan analytics, API route, session replay, atau server-side logging di sekitar input yang berisi token.

## Membuat Paket Extension

Untuk distribusi extension lokal, zip hanya file extension. Root zip harus langsung berisi `manifest.json`.

```powershell
Compress-Archive -Path manifest.json,popup.html,popup.css,popup.js,content.js,icons,shared,README.md -DestinationPath flash-tool.zip -Force
```

Jangan sertakan `.git`, `.vercel`, screenshot, file sementara, tests, atau file khusus web kecuali memang sengaja ingin membagikannya.

## Troubleshooting

### Popup Meminta Membuka ChatGPT

Buka `https://chatgpt.com` atau `https://chat.openai.com`, login, lalu klik extension lagi. Host permission memang sengaja dibatasi hanya untuk domain ChatGPT.

### Fetch Session Gagal

Refresh tab ChatGPT, pastikan sudah login, lalu klik **Fetch session** lagi. Jika ChatGPT mengubah endpoint atau format response session, pakai Manual JSON dan cek console.

### Web Clipboard Detection Ditolak

Clipboard read membutuhkan izin browser dan user gesture di secure context. Klik tombol secara langsung, izinkan permission jika diminta, atau paste JSON manual.

### Web App Tidak Bisa Auto-Fetch Session ChatGPT

Ini normal. Same-origin policy mencegah halaman Vercel membaca response session `chatgpt.com`. Pakai extension atau paste JSON manual.

### Plus Alias Ditolak Website

Beberapa form signup menolak `+` walaupun plus addressing valid. Coba Gmail dot alias untuk Gmail biasa atau pakai mailbox lain.

## Referensi Riset

Referensi resmi yang dipakai untuk menjelaskan behavior dan batasan:

- Chrome Extensions: loading unpacked extension dari `chrome://extensions` dengan Developer mode dan **Load unpacked**.
  - `https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world`
- Chrome Extensions: content scripts berjalan dalam konteks web page dan bisa berinteraksi dengan page yang match extension.
  - `https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts`
- MDN Clipboard API: `navigator.clipboard.readText()` bergantung pada permission, user gesture, dan secure context.
  - `https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/readText`
- MDN Same-origin policy: origin web dipisahkan berdasarkan scheme, host, dan port.
  - `https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy`
- Google Gmail Help: titik tidak berpengaruh untuk alamat Gmail biasa.
  - `https://support.google.com/mail/answer/7436150`
- Microsoft Learn: plus addressing di Exchange Online mendukung dynamic disposable recipient address dalam bentuk `<local-part>+<tag>@<domain>`.
  - `https://learn.microsoft.com/en-us/exchange/recipients-in-exchange-online/plus-addressing-in-exchange-online`
- Vercel docs: `vercel.json` mendukung `cleanUrls` dan custom response headers untuk project statis.
  - `https://vercel.com/docs/project-configuration/vercel-json`

---

## License

No open-source license has been declared yet. Until a license is added, all rights are reserved by the repository owner.
