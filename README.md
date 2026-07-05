# Flash tool

Flash tool is a local-first Chrome/Chromium Manifest V3 extension and static web app for personal ChatGPT session utilities. It helps you run authorized ChatGPT workspace join queues from a ChatGPT tab, convert ChatGPT session JSON into CPA `codex` JSON, and generate Gmail/Outlook aliases.

Flash tool adalah extension Chrome/Chromium Manifest V3 dan web app statis yang berfokus pada pemrosesan lokal. Tool ini membantu menjalankan antrean join workspace ChatGPT yang memang kamu punya aksesnya, mengonversi JSON session ChatGPT menjadi CPA `codex` JSON, dan membuat alias email Gmail/Outlook.

## Current Locations / Lokasi Saat Ini

- Local development folder / Folder development lokal: `C:\kerja\flash-tool`
- GitHub repository: `https://github.com/wahyudivaaa/flash-tool`
- Deployed static web app / Web statis yang sudah deploy: `https://flash-tool-six.vercel.app`

The old folder `D:\Project\flash-tool` was removed to avoid editing the wrong copy.

Folder lama `D:\Project\flash-tool` sudah dihapus supaya development tidak tertukar ke copy yang salah.

## What It Does / Fungsi Utama

### Extension

- Runs on `https://chatgpt.com/*` and `https://chat.openai.com/*` only.
- Reads the active ChatGPT session from the ChatGPT tab when you click **Fetch session**.
- Accepts manually pasted/imported `/api/auth/session` JSON.
- Converts the active/manual session into CPA `codex` JSON locally.
- Queues one or many authorized workspace IDs for join attempts.
- Keeps the join queue running in `content.js` inside the ChatGPT tab, so the popup can be closed while the tab runner continues.
- Detects visible ChatGPT workspaces and classifies them as accessible, deactivated, unauthorized, or unknown.
- Can fill the join textarea from detected accessible workspace IDs.
- Can leave a detected workspace after explicit confirmation.
- Generates Gmail dot aliases, Gmail plus aliases, and Outlook plus aliases locally.

### Extension Bahasa Indonesia

- Hanya berjalan di `https://chatgpt.com/*` dan `https://chat.openai.com/*`.
- Membaca session ChatGPT aktif dari tab ChatGPT ketika kamu klik **Fetch session**.
- Bisa memakai JSON `/api/auth/session` yang dipaste atau diimport secara manual.
- Mengonversi session aktif/manual menjadi CPA `codex` JSON secara lokal.
- Menjalankan antrean join untuk satu atau banyak workspace ID yang memang kamu berwenang pakai.
- Antrean join berjalan di `content.js` di dalam tab ChatGPT, jadi popup boleh ditutup dan proses tetap berjalan.
- Mendeteksi workspace ChatGPT yang terlihat dan mengelompokkan statusnya: accessible, deactivated, unauthorized, atau unknown.
- Bisa mengisi textarea join dari workspace ID yang terdeteksi accessible.
- Bisa leave workspace yang terdeteksi setelah konfirmasi eksplisit.
- Membuat alias Gmail dot, Gmail plus, dan Outlook plus secara lokal.

### Web App

- Static-only HTML/CSS/JavaScript.
- No API routes, serverless functions, analytics, session replay, or token-bearing network requests.
- Detects pasted JSON in the textarea and reports whether it looks like ChatGPT session JSON, CPA JSON, sub2api-style JSON, invalid JSON, or generic JSON.
- Converts manually pasted ChatGPT session JSON into CPA `codex` JSON locally.
- Can read JSON from the clipboard only after a user click on **Detect from clipboard**, when the browser grants clipboard access.
- Generates Gmail/Outlook aliases locally.

### Web App Bahasa Indonesia

- Murni statis: HTML/CSS/JavaScript.
- Tidak ada API route, serverless function, analytics, session replay, atau request jaringan yang membawa token.
- Mendeteksi JSON yang dipaste di textarea dan memberi status apakah terlihat seperti ChatGPT session JSON, CPA JSON, sub2api-style JSON, JSON invalid, atau JSON umum.
- Mengonversi ChatGPT session JSON yang dipaste manual menjadi CPA `codex` JSON secara lokal.
- Bisa membaca JSON dari clipboard hanya setelah user klik **Detect from clipboard**, dan hanya jika browser memberi izin clipboard.
- Membuat alias Gmail/Outlook secara lokal.

## Important Security Model / Model Keamanan Penting

Use Flash tool only with accounts, workspace IDs, and session data that you are authorized to use. CPA JSON contains credentials. Treat it like a password.

Gunakan Flash tool hanya untuk akun, workspace ID, dan data session yang memang kamu punya izin untuk pakai. CPA JSON berisi credential. Perlakukan seperti password.

Flash tool does **not**:

- Call the Flash OTP gateway or any private backend.
- Use `K12_GATEWAY_SECRET` or any server secret.
- Store ChatGPT tokens or full session JSON in `chrome.storage`, `localStorage`, files, or external services.
- Send CPA converter input/output to a server.
- Add analytics, tracking pixels, or session replay.
- Render raw upstream error bodies in the popup.

Flash tool **tidak**:

- Memanggil Flash OTP gateway atau private backend apa pun.
- Menggunakan `K12_GATEWAY_SECRET` atau secret server apa pun.
- Menyimpan token ChatGPT atau full session JSON di `chrome.storage`, `localStorage`, file, atau layanan eksternal.
- Mengirim input/output CPA converter ke server.
- Menambahkan analytics, tracking pixel, atau session replay.
- Menampilkan raw upstream error body di popup.

Flash tool does:

- Send same-origin requests from the ChatGPT tab to ChatGPT relative endpoints such as `/api/auth/session` and `/backend-api/...` for extension actions.
- Keep popup session state in popup memory only.
- Keep join job state in content-script memory for the active ChatGPT tab.
- Store only non-token reload continuation metadata in `sessionStorage` when a refresh check is needed.
- Read ChatGPT account-switch metadata from `localStorage` for exact workspace verification, without writing to it.

Flash tool melakukan:

- Request same-origin dari tab ChatGPT ke endpoint relatif ChatGPT seperti `/api/auth/session` dan `/backend-api/...` untuk aksi extension.
- Menyimpan state session popup hanya di memory popup.
- Menyimpan state join job di memory content script pada tab ChatGPT aktif.
- Menyimpan hanya metadata lanjutan reload non-token di `sessionStorage` saat pengecekan refresh diperlukan.
- Membaca metadata account-switch ChatGPT dari `localStorage` untuk verifikasi workspace yang tepat, tanpa menulis ke `localStorage`.

## Why Extension Auto-Detect Works but Web Auto-Detect Does Not

The extension can auto-detect session JSON because its content script runs on the ChatGPT origin after the user opens ChatGPT and grants extension access. It can make same-origin requests from that ChatGPT tab.

A normal deployed web page such as `https://flash-tool-six.vercel.app` cannot directly read `https://chatgpt.com/api/auth/session`. Browser same-origin policy separates different schemes, hosts, and ports. Unless ChatGPT explicitly allows cross-origin credentialed reads through CORS, the browser blocks the web page from reading that response. Flash tool intentionally does not add a proxy because that would move token-bearing data through a server.

Kenapa extension bisa auto-detect tapi versi web tidak:

Extension bisa auto-detect session JSON karena content script berjalan di origin ChatGPT setelah user membuka ChatGPT dan memberi akses extension. Request dilakukan dari tab ChatGPT itu sendiri, jadi same-origin.

Web biasa seperti `https://flash-tool-six.vercel.app` tidak bisa langsung membaca `https://chatgpt.com/api/auth/session`. Same-origin policy browser memisahkan scheme, host, dan port yang berbeda. Kecuali ChatGPT secara eksplisit mengizinkan credentialed cross-origin read lewat CORS, browser akan memblokir web untuk membaca response tersebut. Flash tool sengaja tidak memakai proxy karena proxy akan membuat data token melewati server.

Practical options:

- Use the extension for auto-detect.
- Use the web app by pasting JSON manually.
- Use **Detect from clipboard** after copying JSON yourself.

Opsi praktis:

- Pakai extension untuk auto-detect.
- Pakai web app dengan paste JSON manual.
- Pakai **Detect from clipboard** setelah kamu copy JSON sendiri.

## Requirements / Kebutuhan

- Google Chrome or another Chromium browser that supports Manifest V3.
- A logged-in ChatGPT session on `https://chatgpt.com` or `https://chat.openai.com` for extension auto-detect/workspace actions.
- Workspace IDs that your account is authorized to join or manage.
- Node.js only for optional syntax checks and tests. The extension/web app itself has no build step.

Bahasa Indonesia:

- Google Chrome atau browser Chromium lain yang mendukung Manifest V3.
- Session ChatGPT yang sudah login di `https://chatgpt.com` atau `https://chat.openai.com` untuk auto-detect/action workspace di extension.
- Workspace ID yang memang akun kamu berwenang untuk join atau manage.
- Node.js hanya untuk pengecekan syntax dan test opsional. Extension/web app tidak butuh build step.

## Install the Extension / Instal Extension

1. Open a terminal.
2. Go to the project folder:

```powershell
cd C:\kerja\flash-tool
```

3. Open Chrome and visit `chrome://extensions`.
4. Enable **Developer mode**.
5. Click **Load unpacked**.
6. Select the project folder that contains `manifest.json`: `C:\kerja\flash-tool`.
7. Open `https://chatgpt.com` while logged in.
8. Click the **Flash tool** extension icon.

Bahasa Indonesia:

1. Buka terminal.
2. Masuk ke folder project:

```powershell
cd C:\kerja\flash-tool
```

3. Buka Chrome lalu masuk ke `chrome://extensions`.
4. Aktifkan **Developer mode**.
5. Klik **Load unpacked**.
6. Pilih folder project yang berisi `manifest.json`: `C:\kerja\flash-tool`.
7. Buka `https://chatgpt.com` dan pastikan sudah login.
8. Klik icon extension **Flash tool**.

After editing files, click the reload button for Flash tool in `chrome://extensions`, then reopen the popup.

Setelah mengedit file, klik tombol reload untuk Flash tool di `chrome://extensions`, lalu buka ulang popup.

## Extension Usage / Cara Pakai Extension

### Auto Detect Session

1. Open `https://chatgpt.com` or `https://chat.openai.com` and sign in.
2. Open the Flash tool popup.
3. Choose **Auto detect**.
4. Click **Fetch session**.
5. Confirm the sanitized summary: user, email, token preview, and expiry.
6. Optional: click **Convert active session** to generate CPA JSON locally.
7. Optional: click **Copy active JSON** only if you intentionally need the raw session JSON.

Bahasa Indonesia:

1. Buka `https://chatgpt.com` atau `https://chat.openai.com` dan login.
2. Buka popup Flash tool.
3. Pilih **Auto detect**.
4. Klik **Fetch session**.
5. Cek summary yang sudah disanitasi: user, email, preview token, dan expiry.
6. Opsional: klik **Convert active session** untuk membuat CPA JSON secara lokal.
7. Opsional: klik **Copy active JSON** hanya kalau kamu memang perlu raw session JSON.

### Manual JSON Session

1. Choose **Manual JSON**.
2. Paste JSON that includes `accessToken` or `access_token`.
3. Or click **Import file** and select a `.json`/`.txt` file.
4. Click **Use manual JSON**.
5. Flash tool validates it locally and shows a sanitized summary.
6. Conversion, detect, join, and leave actions use that session only in memory.

Bahasa Indonesia:

1. Pilih **Manual JSON**.
2. Paste JSON yang memiliki `accessToken` atau `access_token`.
3. Atau klik **Import file** dan pilih file `.json`/`.txt`.
4. Klik **Use manual JSON**.
5. Flash tool memvalidasi secara lokal dan menampilkan summary yang sudah disanitasi.
6. Aksi convert, detect, join, dan leave memakai session itu hanya di memory.

Manual JSON is not persisted. If ChatGPT reloads during a manual-mode queue, remaining workspace IDs stop with a clear message because the pasted token cannot be safely restored across reloads.

Manual JSON tidak dipersist. Jika ChatGPT reload saat antrean manual-mode berjalan, workspace ID yang tersisa akan berhenti dengan pesan yang jelas karena pasted token tidak bisa dipulihkan dengan aman setelah reload.

### Workspace Join Queue

1. Load a session using Auto detect or Manual JSON.
2. Paste workspace IDs into the workspace textarea. New lines, commas, and spaces are accepted.
3. Click **Start join**.
4. Leave the ChatGPT tab open while the queue runs.
5. You may close the popup. The content script keeps the queue running inside the ChatGPT tab.
6. Reopen the popup any time to reconnect to the running job.
7. Use **Cancel** if you need to stop the queue.

Bahasa Indonesia:

1. Load session memakai Auto detect atau Manual JSON.
2. Paste workspace ID ke textarea workspace. Baris baru, koma, dan spasi diterima.
3. Klik **Start join**.
4. Biarkan tab ChatGPT tetap terbuka selama antrean berjalan.
5. Popup boleh ditutup. Content script tetap menjalankan antrean di dalam tab ChatGPT.
6. Buka ulang popup kapan saja untuk reconnect ke job yang sedang berjalan.
7. Pakai **Cancel** jika perlu menghentikan antrean.

### Detect and Leave Workspaces

1. Load a session.
2. Click **Detect workspaces**.
3. Review detected workspaces and statuses.
4. Click **Fill accessible** to copy accessible workspace IDs into the join textarea.
5. Click **Leave** only after confirming you really want to leave the selected workspace.

Bahasa Indonesia:

1. Load session.
2. Klik **Detect workspaces**.
3. Cek workspace dan status yang terdeteksi.
4. Klik **Fill accessible** untuk mengisi workspace ID accessible ke textarea join.
5. Klik **Leave** hanya setelah memastikan benar-benar ingin keluar dari workspace tersebut.

## Web App Usage / Cara Pakai Web App

Open `https://flash-tool-six.vercel.app` or serve the project locally.

Buka `https://flash-tool-six.vercel.app` atau jalankan project secara lokal.

CPA converter flow:

1. Paste ChatGPT session JSON into **Session JSON**.
2. Flash tool detects the JSON type automatically.
3. Click **Convert to CPA JSON**.
4. Click **Copy CPA JSON** only when you are ready to use it.
5. Click **Clear** after use.

Alur CPA converter:

1. Paste ChatGPT session JSON ke **Session JSON**.
2. Flash tool otomatis mendeteksi tipe JSON.
3. Klik **Convert to CPA JSON**.
4. Klik **Copy CPA JSON** hanya saat sudah siap memakainya.
5. Klik **Clear** setelah selesai.

Clipboard flow:

1. Copy session JSON yourself.
2. Open the web app over HTTPS.
3. Click **Detect from clipboard**.
4. If the browser denies clipboard permission, paste manually instead.

Alur clipboard:

1. Copy session JSON sendiri.
2. Buka web app melalui HTTPS.
3. Klik **Detect from clipboard**.
4. Jika browser menolak izin clipboard, paste manual saja.

## CPA JSON Converter / Konverter CPA JSON

Flash tool converts ChatGPT session-like JSON into this CPA `codex` shape:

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

Field mapping:

- `accessToken` or `access_token` becomes `access_token`.
- `user.email`, profile claims, or token profile fields become `email`.
- ChatGPT account ID is inferred from session fields or JWT auth claims when present.
- Expiration is inferred from `access_token.exp` or session expiry fields.
- If no real `id_token` exists, Flash tool creates a local compatibility JWT with inferred account/email claims.
- ChatGPT web sessions often do not include `refresh_token`, so generated CPA JSON may not be refreshable after the access token expires.

Mapping field:

- `accessToken` atau `access_token` menjadi `access_token`.
- `user.email`, profile claims, atau token profile fields menjadi `email`.
- ChatGPT account ID diambil dari field session atau JWT auth claims jika ada.
- Expiration diambil dari `access_token.exp` atau field expiry session.
- Jika tidak ada `id_token` asli, Flash tool membuat compatibility JWT lokal dengan claim account/email yang bisa diinfer.
- Session web ChatGPT sering tidak memiliki `refresh_token`, jadi CPA JSON yang dibuat mungkin tidak bisa refresh setelah access token expired.

## Email Alias Tools / Tool Alias Email

### Gmail Dot Trick

For regular Gmail addresses, dots in the username do not change the destination inbox. Google documents that `johnsmith@gmail.com`, `john.smith@gmail.com`, and `j.o.h.n.s.m.i.t.h@gmail.com` go to the same inbox. This does not apply the same way to Google Workspace/work/school domains.

Untuk alamat Gmail biasa, titik di username tidak mengubah inbox tujuan. Google mendokumentasikan bahwa `johnsmith@gmail.com`, `john.smith@gmail.com`, dan `j.o.h.n.s.m.i.t.h@gmail.com` masuk ke inbox yang sama. Ini tidak berlaku sama untuk domain Google Workspace/kantor/sekolah.

### Gmail Plus and Outlook Plus

Plus addressing uses `<local-part>+<tag>@<domain>`. It is useful for filtering, signup testing, and disposable receive-only addresses. Microsoft documents plus addressing for Exchange Online as dynamic disposable recipient addresses. Some websites reject `+` even though it is valid in email local-parts.

Plus addressing memakai format `<local-part>+<tag>@<domain>`. Ini berguna untuk filter, testing signup, dan alamat receive-only disposable. Microsoft mendokumentasikan plus addressing untuk Exchange Online sebagai alamat penerima disposable dinamis. Beberapa website tetap menolak karakter `+` walaupun valid di local-part email.

## Workspace Verification Flow / Alur Verifikasi Workspace

For each workspace ID, Flash tool:

1. Validates the workspace ID format.
2. Checks whether membership is already visible.
3. Posts `/backend-api/accounts/{workspaceId}/invites/request`.
4. Posts `/backend-api/accounts/{workspaceId}/invites/accept`.
5. Rechecks membership with retry delays of `0`, `1200`, `2500`, `5000`, and `9000` milliseconds.
6. Verifies membership using exact account visibility, exact account-switch metadata, or current-user membership evidence from `accounts/{workspaceId}/users`.
7. If invite request and accept succeed but normal verification still misses the workspace, stores only non-token pending metadata in `sessionStorage`, reloads the ChatGPT tab, and waits up to 12 seconds for the exact candidate workspace ID to appear in ChatGPT account-switch data.

Untuk setiap workspace ID, Flash tool:

1. Memvalidasi format workspace ID.
2. Mengecek apakah membership sudah terlihat.
3. POST ke `/backend-api/accounts/{workspaceId}/invites/request`.
4. POST ke `/backend-api/accounts/{workspaceId}/invites/accept`.
5. Mengecek ulang membership dengan delay `0`, `1200`, `2500`, `5000`, dan `9000` milidetik.
6. Memverifikasi membership memakai exact account visibility, exact account-switch metadata, atau bukti membership current-user dari `accounts/{workspaceId}/users`.
7. Jika invite request dan accept sukses tetapi verifikasi normal belum melihat workspace, Flash tool hanya menyimpan metadata pending non-token di `sessionStorage`, reload tab ChatGPT, lalu menunggu sampai 12 detik sampai candidate workspace ID yang tepat muncul di account-switch data ChatGPT.

The reload fallback never treats a different visible workspace as success for the current candidate.

Fallback reload tidak pernah menganggap workspace lain sebagai sukses untuk candidate saat ini.

## Permissions / Permission

`manifest.json` uses:

- `activeTab`: connect to the current ChatGPT tab after user action.
- `tabs`: find an existing ChatGPT tab when the popup is opened from another tab.
- `scripting`: inject or reconnect the content script when needed.
- `host_permissions`: allow the content script only on `https://chatgpt.com/*` and `https://chat.openai.com/*`.
- `content_scripts`: load `content.js` at `document_idle` on ChatGPT domains.

`manifest.json` memakai:

- `activeTab`: connect ke tab ChatGPT saat ini setelah user action.
- `tabs`: mencari tab ChatGPT yang sudah ada ketika popup dibuka dari tab lain.
- `scripting`: inject atau reconnect content script jika diperlukan.
- `host_permissions`: mengizinkan content script hanya di `https://chatgpt.com/*` dan `https://chat.openai.com/*`.
- `content_scripts`: memuat `content.js` pada `document_idle` di domain ChatGPT.

## Project Structure / Struktur Project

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

## Development / Development Lokal

There is no bundler. Edit source files directly, then reload the unpacked extension in `chrome://extensions`.

Tidak ada bundler. Edit file source langsung, lalu reload unpacked extension di `chrome://extensions`.

Useful checks:

```powershell
cd C:\kerja\flash-tool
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

Check pertama seharusnya tidak menemukan secret usage atau persistent token storage. Check kedua seharusnya memastikan web app tidak menambahkan network call yang membawa token.

## Local Web Preview / Preview Web Lokal

The web app is static. Any local static server can serve the repository root.

Web app bersifat statis. Static server apa pun bisa serve root repository.

```powershell
cd C:\kerja\flash-tool
npx serve .
```

Then open the local URL and use the web UI manually. The web UI includes CSP with `connect-src 'none'`, so page scripts are not allowed to make network requests.

Lalu buka URL lokal dan pakai UI web secara manual. Web UI memiliki CSP `connect-src 'none'`, jadi script halaman tidak diizinkan membuat network request.

## Vercel Deployment / Deploy Vercel

The repository includes `vercel.json` for static deployment. `cleanUrls` is enabled, and headers include `Cache-Control: public, max-age=0, must-revalidate` plus `X-Content-Type-Options: nosniff`.

Repository sudah memiliki `vercel.json` untuk deploy statis. `cleanUrls` aktif, dan headers mencakup `Cache-Control: public, max-age=0, must-revalidate` plus `X-Content-Type-Options: nosniff`.

Typical deployment:

```powershell
cd C:\kerja\flash-tool
vercel --prod
```

Only deploy this as a static app. Do not add analytics, API routes, session replay, or server-side logging around token-bearing inputs.

Deploy hanya sebagai app statis. Jangan tambahkan analytics, API route, session replay, atau server-side logging di sekitar input yang berisi token.

## Packaging Extension / Membuat Paket Extension

For local extension distribution, zip only the extension files. The zip root should contain `manifest.json` directly.

Untuk distribusi extension lokal, zip hanya file extension. Root zip harus langsung berisi `manifest.json`.

```powershell
cd C:\kerja\flash-tool
Compress-Archive -Path manifest.json,popup.html,popup.css,popup.js,content.js,icons,shared,README.md -DestinationPath flash-tool.zip -Force
```

Do not include `.git`, `.vercel`, screenshots, temporary files, tests, or web-only files unless you intentionally want to share them.

Jangan sertakan `.git`, `.vercel`, screenshot, file sementara, tests, atau file khusus web kecuali memang sengaja ingin membagikannya.

## Troubleshooting / Troubleshooting

### The popup says to open ChatGPT

Open `https://chatgpt.com` or `https://chat.openai.com`, sign in, then click the extension again. The extension host permissions are intentionally limited to ChatGPT domains.

Buka `https://chatgpt.com` atau `https://chat.openai.com`, login, lalu klik extension lagi. Host permission memang sengaja dibatasi hanya untuk domain ChatGPT.

### Fetch session fails

Refresh the ChatGPT tab, confirm you are logged in, then click **Fetch session** again. If ChatGPT changed its session endpoint or response shape, use Manual JSON and inspect the console.

Refresh tab ChatGPT, pastikan sudah login, lalu klik **Fetch session** lagi. Jika ChatGPT mengubah endpoint atau format response session, pakai Manual JSON dan cek console.

### Web clipboard detection is denied

Clipboard reads require browser permission and a user gesture on secure contexts. Click the button directly, allow permission if prompted, or paste the JSON manually.

Clipboard read membutuhkan izin browser dan user gesture di secure context. Klik tombol secara langsung, izinkan permission jika diminta, atau paste JSON manual.

### Web app cannot auto-fetch ChatGPT session

This is expected. Same-origin policy prevents a Vercel page from reading `chatgpt.com` session responses. Use the extension or paste JSON manually.

Ini normal. Same-origin policy mencegah halaman Vercel membaca response session `chatgpt.com`. Pakai extension atau paste JSON manual.

### Plus aliases rejected by a website

Some signup forms reject `+` even though plus addressing is valid. Try Gmail dot aliases for regular Gmail addresses or use another mailbox.

Beberapa form signup menolak `+` walaupun plus addressing valid. Coba Gmail dot alias untuk Gmail biasa atau pakai mailbox lain.

## Research References / Referensi Riset

Official references used to document the behavior and limitations:

- Chrome Extensions: load an unpacked extension from `chrome://extensions` with Developer mode and **Load unpacked**.
  - `https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world`
- Chrome Extensions: content scripts run in the context of web pages and can interact with pages matched by the extension.
  - `https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts`
- MDN Clipboard API: `navigator.clipboard.readText()` is permission/user-gesture/secure-context sensitive.
  - `https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/readText`
- MDN Same-origin policy: web origins are separated by scheme, host, and port.
  - `https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy`
- Google Gmail Help: dots do not matter for regular Gmail addresses.
  - `https://support.google.com/mail/answer/7436150`
- Microsoft Learn: plus addressing in Exchange Online supports dynamic disposable recipient addresses in `<local-part>+<tag>@<domain>` form.
  - `https://learn.microsoft.com/en-us/exchange/recipients-in-exchange-online/plus-addressing-in-exchange-online`
- Vercel docs: `vercel.json` supports `cleanUrls` and custom response headers for static projects.
  - `https://vercel.com/docs/project-configuration/vercel-json`

Referensi resmi di atas dipakai untuk menjelaskan kenapa extension bisa auto-detect, kenapa web app tidak bisa membaca session lintas-origin, bagaimana clipboard permission bekerja, bagaimana Gmail dot/plus addressing dipahami, dan bagaimana konfigurasi statis Vercel disusun.

## License / Lisensi

No open-source license has been declared yet. Until a license is added, all rights are reserved by the repository owner.

Belum ada open-source license yang dideklarasikan. Sampai license ditambahkan, semua hak tetap milik owner repository.
