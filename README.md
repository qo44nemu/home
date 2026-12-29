# Home

A small, lightweight personal website built with plain HTML and CSS (no build step).

## Local preview

Open `index.html` directly in a browser, or serve the folder with any static server:

```powershell
# From this directory
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Deploy to GitHub Pages

1. Push this repository to GitHub.
2. In the GitHub repo, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Select branch `main` and folder `/ (root)`, then save.
5. The site will be published at the Pages URL shown by GitHub.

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
