import {build} from "esbuild";
import {resolve} from "node:path";

await build({
 alias:{"@/config/brand":resolve("../web/src/config/brand.ts"),"@/lib/api-fetch":resolve("api-fetch.ts")},
 entryPoints:["app.tsx"], bundle:true, minify:true, jsx:"automatic", target:"es2022",
 nodePaths:[resolve("node_modules")], outdir:"dist", external:["/brand-mark.svg"],
 define:{"process.env.NODE_ENV":'"production"'},
});
