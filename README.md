# Prateek Kumar, portfolio

From silicon to serving: the portfolio of an AI infrastructure engineer working on LLM inference on AMD GPUs.

A static site with one WebGL scene behind the page. The hero is a floor of GPU nodes where requests land and
token phrases stream out. As you scroll, the same scene regroups to illustrate each case study: peer-to-peer
model caching, prefix-aware routing (with a random vs prefix-aware toggle), a shared telemetry pipeline, and
GPU health diagnostics. Fleet sizes in the scenes are illustrative.

## Run it

    npm install
    npm run build     # writes site/
    npm run serve     # http://127.0.0.1:4190/

`site/` is self-contained (three.js bundled into `app.js`, Geist fonts inlined into `style.css`), so it also
opens straight from disk.

## Where things live

- Copy and links: `src/index.html`
- Styles: `src/style.css`
- 3D scene and scroll choreography: `src/main.js`
- Logos and favicon: `public/`

## Deploy

Pushes to `main` build the site and publish it with GitHub Pages
(`.github/workflows/pages.yml`). In the repository settings, set Pages to deploy from GitHub Actions.

Reduced-motion users get the final state of each scene without animation; browsers without WebGL get a
static background and the full text.

Logos belong to their respective owners and are used to identify employers, schools, projects and tools.
