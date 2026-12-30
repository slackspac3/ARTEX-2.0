import {build} from "esbuild";
import {resolve} from "node:path";

await build({
 // Shared sources under web/ must use the same React instance as the renderer.
 alias:{"@/config/brand":resolve("../web/src/config/brand.ts"),"@/lib/api-fetch":resolve("api-fetch.ts"),
   react:resolve("node_modules/react"),"react-dom":resolve("node_modules/react-dom")},
 entryPoints:["app.tsx"], bundle:true, minify:true, jsx:"automatic", target:"es2022",
 nodePaths:[resolve("node_modules")], outdir:"dist", external:["/brand-mark.svg"],
 define:{"process.env.NODE_ENV":'"production"'},
});
