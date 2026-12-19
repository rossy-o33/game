// Build the static GitHub Pages site into the repository root.
//
//   cd source && bun install && bun run build
//
// This bundles src/main.tsx (React + Tailwind) into ../assets/ with
// content-hashed file names and regenerates ../index.html pointing at
// them. The published site itself needs no build step and makes no
// external requests: everything is same-origin static files.
import { rm, mkdir } from "node:fs/promises";
import tailwind from "bun-plugin-tailwind";

const root = new URL("../", import.meta.url).pathname;
const assetsDir = `${root}assets`;

await rm(assetsDir, { recursive: true, force: true });
await mkdir(assetsDir, { recursive: true });

const result = await Bun.build({
  entrypoints: [new URL("./src/main.tsx", import.meta.url).pathname],
  outdir: assetsDir,
  target: "browser",
  minify: true,
  naming: "[name]-[hash].[ext]",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  plugins: [tailwind],
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

const js = result.outputs.find((o) => o.path.endsWith(".js"));
const css = result.outputs.find((o) => o.path.endsWith(".css"));
if (!js || !css) {
  console.error("expected one JS and one CSS output", result.outputs);
  process.exit(1);
}
const jsName = js.path.split("/").pop();
const cssName = css.path.split("/").pop();

const title = "自作ロケット惑星制覇ゲーム";
const description =
  "パーツを自由に組み合わせてロケットを作り、月から冥王星までの惑星9ステージ＋外伝6コースのミッション制覇を目指す物理コメディゲーム。ねこパイロットと一緒に、爆発も回転も楽しもう。";

const html = `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no" />
    <meta name="color-scheme" content="dark" />
    <meta name="theme-color" content="#101a33" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="icon" href="./favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="./favicon.svg" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${title}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="./og-image.png" />
    <meta property="og:locale" content="ja_JP" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="./og-image.png" />
    <link rel="stylesheet" href="./assets/${cssName}" />
    <script type="module" src="./assets/${jsName}"></script>
  </head>
  <body>
    <div id="root"></div>
    <noscript>このゲームを遊ぶにはJavaScriptを有効にしてください。</noscript>
  </body>
</html>
`;
await Bun.write(`${root}index.html`, html);
console.log(`built assets/${jsName} + assets/${cssName} and index.html`);
