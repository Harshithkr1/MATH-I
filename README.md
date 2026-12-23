# MATH-I
A free app that turns a photo into an equation and back into the same photo. Website, Windows and Android from one codebase.

## What it is
EqImage is the product name inside this repo. It turns a photo into an "equation" â€” a text list of cosine-wave terms from a 2D DCT â€” and turns that text back into the same photo. Two modes are planned: Exact (a verified pixel-perfect copy of the resized image) and Lossy (fewer terms, shorter text). The website, Windows app and Android app come from one codebase. There are no accounts and no server: everything runs on the device, and photos never leave it.

## Run locally
```
npm install
npm run dev
```
Open the URL Vite prints (usually http://localhost:5173).

## Commands
- `npm run dev` â€” start the dev server
- `npm run build` â€” build production files into `dist/`
- `npm run preview` â€” preview the production build locally
- `npm test` â€” run all tests once
- `npm run typecheck` â€” check TypeScript without emitting files
## Windows (Electron)
Build the Windows app (installer + portable):
`
npm run dist:win
`
Output files appear in elease/ (for example EqImage-Setup-<version>.exe and EqImage-Portable-<version>.exe).

This build is unsigned, so Windows SmartScreen may warn. Choose **More info**, then **Run anyway**.

