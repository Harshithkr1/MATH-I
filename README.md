# MATH-I
A free app that turns a photo into an equation and back into the same photo. Website, Windows and Android from one codebase.

## What it is
EqImage is the product name inside this repo. It turns a photo into an "equation" — a text list of cosine-wave terms from a 2D DCT — and turns that text back into the same photo. Two modes are planned: Exact (a verified pixel-perfect copy of the resized image) and Lossy (fewer terms, shorter text). The website, Windows app and Android app come from one codebase. There are no accounts and no server: everything runs on the device, and photos never leave it.

## Run locally
```
npm install
npm run dev
```
Open the URL Vite prints (usually http://localhost:5173).

## Commands
- `npm run dev` — start the dev server
- `npm run build` — build production files into `dist/`
- `npm run preview` — preview the production build locally
- `npm test` — run all tests once
- `npm run typecheck` — check TypeScript without emitting files
