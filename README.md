# Home

A small, lightweight personal website built with plain HTML and CSS (no build step).

## Local preview

Serve the folder with a static server **from this directory** (important: serving from a parent folder will show a directory listing and the site will only appear under `/home/`).

```powershell
# From this directory
python -m http.server 8000
```

Then visit `http://localhost:8000`.

> Tip: You can also open `index.html` directly in a browser, but using a local server is closer to how GitHub Pages will serve the site.

## Local verification

### Desktop browser

1. Start the local server (see above) and open `http://localhost:8000`.
2. Confirm the page loads (title shows "Home", heading and the three sections are visible).
3. Open DevTools (`F12`) and check:
   - **Console:** no errors.
   - **Network:** reload the page and confirm `index.html` and `styles.css` return `200` (no 404s).
4. Resize the window to a narrow width to confirm the layout adapts without horizontal scrolling.

### Mobile browser (emulation)

1. With the page open, open DevTools (`F12`).
2. Toggle device emulation:
   - Chrome/Edge: `Ctrl+Shift+M` (Toggle device toolbar)
   - Firefox: `Ctrl+Shift+M` (Responsive Design Mode)
3. Pick a small device preset (e.g. iPhone SE / Pixel-sized width, ~375px).
4. Verify:
   - No horizontal scrolling.
   - Text is readable without zooming.
   - Spacing/padding looks balanced and links are easy to tap.
   - Reload once and confirm there are no console errors.

### Mobile browser (real phone, optional)

Use this to confirm on an actual device (phone and PC must be on the same network).

1. Start the server from this directory:
   ```powershell
   python -m http.server 8000
   ```
2. Find your PC's local IP address:
   ```powershell
   ipconfig
   ```
   Use the IPv4 address of your active network adapter (e.g. `192.168.1.50`).
3. On your phone, open `http://<PC-IP>:8000` (example: `http://192.168.1.50:8000`).
4. Verify the same checks as above (page loads, styles applied, no missing files, no horizontal scrolling).
5. If the phone cannot connect, allow Python through Windows Firewall for private networks when prompted, or temporarily allow inbound TCP port `8000` on the private network profile.

## Deploy to GitHub Pages

1. Push this repository to GitHub.
2. In the GitHub repo, go to **Settings -> Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Select branch `main` and folder `/ (root)`, then save.
5. The site will be published at the Pages URL shown by GitHub (for this repo: `https://qo44nemu.github.io/home/`).

## Later: Raspberry Pi Zero 2 / Docker

Because this is plain static content, hosting stays lightweight:

- **Directly on the Pi:** serve the files with a small static web server such as `nginx`, `lighttpd`, or Caddy.
- **Docker (if/when needed):** serve the same static files with a tiny web server image, for example:

  ```dockerfile
  FROM nginx:alpine
  COPY . /usr/share/nginx/html
  ```

  ```powershell
  docker build -t home-site .
  docker run --rm -p 8080:80 home-site
  ```

No application runtime or database is required.
