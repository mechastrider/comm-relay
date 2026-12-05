// node scripts/package-site.mjs <public HTTPS directory URL> <new output directory>
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";

const [address, destination] = process.argv.slice(2);
if (!address || !destination) throw new Error("Provide the public HTTPS directory URL and a new output directory.");
const base = new URL(address);
if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) {
  throw new Error("Use a public HTTPS URL with no credentials, query, or fragment.");
}
if (!base.pathname.endsWith("/")) base.pathname += "/";
const output = resolve(destination);
const source = resolve("site");
if (output === source || output.startsWith(source + "/")) throw new Error("Choose an output directory outside site/.");
// Refuse existing directories to avoid packaging stale files.
await mkdir(output);
await cp(source, output, { recursive: true });
const htmlPath = join(output, "index.html");
const html = await readFile(htmlPath, "utf8");
const escape = text => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const url = escape(base.href);
const image = escape(new URL("assets/social-card.jpg", base).href);
const meta = [
  '<link rel="canonical" href="' + url + '">',
  '<meta property="og:url" content="' + url + '">',
  '<meta name="twitter:image" content="' + image + '">',
];
await writeFile(htmlPath, html
  .replace('<meta property="og:image" content="./assets/social-card.jpg">', () => '<meta property="og:image" content="' + image + '">')
  .replace("<!-- Absolute URLs for this installation are inserted when packaging the site. -->", () => meta.join("\n  ")));
