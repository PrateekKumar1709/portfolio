# Prateek Kumar, portfolio

From silicon to serving: the portfolio of an AI infrastructure engineer working on LLM inference on AMD GPUs.

A static site built around one WebGL world. It opens on a GPU fleet with prompts falling as small points of light and answers
rising as words. Scrolling rolls that same fleet up into a globe, where the case studies begin. Each one is a small
simulation that plays on its own (and answers a click):

- Model delivery: ship a model to any node and watch its neighbours pass it on
- Routing: light in fibre, tangled when routing is random and four clean beams when it is prefix-aware
- Telemetry: a city of metrics, levelled by a filter until only the useful ones stand
- GPU health: an orbit of nodes, with faulty ones pulled through a scanning gate

Fleet sizes and results in the scenes are illustrative.

## Run it

    npm install
    npm run build     # writes site/
    npm run serve     # http://127.0.0.1:4190/

`site/` is self-contained (three.js bundled into `app.js`, Geist fonts inlined into `style.css`), so it also
opens straight from disk.

## Add an article, a paper or a talk

Add an entry to `content/writing.json` and push. `type` can be `Article`, `Paper`, `Talk` or `Tutorial`, and a filter tab
appears for each type in use. `url` and `summary` are optional.

    { "type": "Talk", "title": "...", "venue": "KubeCon", "date": "Mar 2027", "role": "Speaker", "url": "https://..." }

## Where things live

- Copy and links: `src/index.html`
- Styles: `src/style.css`
- Camera path, input and scroll timing: `src/main.js`
- 3D scenes: `src/scene/` (`fleet`, `fibres`, `city`, `orbit`, shared parts in `kit`)
- Article art, the Cloak and PolicyGuard demos: `src/page.js`
- Logos and favicon: `public/`

## Deploy

Pushes to `main` build the site and publish it with GitHub Pages
(`.github/workflows/pages.yml`). In the repository settings, set Pages to deploy from GitHub Actions.

Reduced-motion users get the final state of each scene without animation; browsers without WebGL get a
static background and the full text.

Logos belong to their respective owners and are used to identify employers, schools, projects and tools.
