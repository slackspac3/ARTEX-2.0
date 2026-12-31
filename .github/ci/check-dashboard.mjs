import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {chromium, firefox, webkit} from "../../reporting/qa/node_modules/playwright-core/index.mjs";

const file = name => resolve(process.argv[2], name);
const data = JSON.parse(await readFile(file("coverage.json")));
const installation = JSON.parse(await readFile(new URL("../../docs/installation-status.json", import.meta.url)));
const engines = process.argv.includes("--all") ? [chromium, firefox, webkit] : [chromium];
for (const engine of engines) {
  const browser = await engine.launch();
  try {
    for (const width of [1280, 375]) {
      const p = await browser.newPage({viewport:{width,height:870}});
      const errors = [];
      p.on("pageerror", err=>errors.push(err.message));
      p.on("request", req=>{ if (/^https?:/.test(req.url())) errors.push("Unexpected network access"); });
      await p.goto(pathToFileURL(file("index.html")).href);
      const visible = () => p.locator("tbody tr:visible").count();
      const click = name => p.getByRole("button",{name}).click();
      assert.equal(await visible(), data.rows.length);
      const release=data.rows.filter(r=>r.group==="Release");
      assert.deepEqual(await p.locator(".rail a").evaluateAll(links=>links.map(a=>a.hash)),release.map(r=>"#"+r.id));
      assert.equal(await p.locator("h1").innerText(), "Release Readiness");
      const scope = p.locator(".banner .scope");
      assert.ok(await scope.isVisible());
      assert.equal(await scope.innerText(), installation.en.scope);
      assert.deepEqual(await p.locator("tbody th").allTextContents(),data.rows.map(r=>r.name));
      assert.deepEqual(await p.locator("tbody .state").allTextContents(),data.rows.map(r=>r.state));
      assert.equal(await p.getByRole("link",{name:"GitHub Run"}).getAttribute("href"), data.run);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if (engine===chromium) {
        if (process.env.QA_CAPTURE) await p.screenshot({path:resolve(process.env.QA_CAPTURE,"readiness-"+width+".png")});
        await p.addScriptTag({path:resolve("reporting/qa/node_modules/axe-core/axe.min.js")});
        const failed=await p.evaluate(async()=> (await window.axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]}})).violations.map(v=>[v.id,v.nodes[0].target]));
        assert.deepEqual(failed,[]);
      }
      await p.getByRole("button",{name:/Needs Review/}).press("Enter");
      assert.equal(await visible(), data.rows.filter(r=>!["Passed","Untested"].includes(r.state)).length);
      await click(/Untested/);
      assert.equal(await visible(),data.rows.filter(r=>r.state==="Untested").length);
      await p.locator(".rail a").first().click();
      assert.equal(await visible(),data.rows.length);
      await p.getByRole("searchbox").fill("TLS and Reverse Proxy");
      assert.equal(await visible(),1);
      if(engine===chromium){
        await p.emulateMedia({media:"print"});
        assert.equal(await visible(),data.rows.length);
        await p.emulateMedia({media:"screen"});
      }
      const install=p.locator(".installation summary");
      assert.match(await install.innerText(),/^CLI and Docker Checks/);
      for(const method of ["CLI","Docker"]){
        assert.ok((await install.innerText()).includes(method+" ("+installation.en[method][1]+")"));
      }
      await install.focus();
      await install.press("Enter");
      const panel=p.locator("details.installation");
      for (const [key,label] of Object.entries({private_files:"Host File Permissions",build_privacy:"Git and Docker Privacy"})){
        assert.ok((await panel.innerText()).includes(label+" · "+data.installationChecks[key]));
      }
      for (const label of ["Privacy Checks","Outstanding Verification"]){
        const link=panel.getByRole("link",{name:label,exact:true});
        assert.ok(await link.isVisible());
        assert.ok((await link.getAttribute("href")).endsWith("/"+data.revision+"/INSTALL.md#"+label.toLowerCase().replace(" ","-")));
      }
      await install.press("Enter");
      const patch=p.locator(".database summary");
      assert.ok((await patch.innerText()).includes("Database Patch Evidence"));
      if(data.databasePatch) assert.ok((await patch.innerText()).includes(data.databasePatch.version));
      await patch.focus();
      await patch.press("Enter");
      assert.match(await p.locator("details.database").innerText(),/only CI downloads are the dependency audit and this dashboard/);
      assert.ok(await p.getByRole("link",{name:"Package Maintenance",exact:true}).isVisible());
      assert.ok((await p.getByRole("link",{name:"Run Artifacts"}).getAttribute("href")).endsWith("#artifacts"));
      await patch.press("Enter");
      const compare=p.locator('[type="file"]');
      await compare.setInputFiles({name:"bad.json",mimeType:"application/json",buffer:Buffer.from("{}")});
      await p.locator("#changes").filter({hasText:"Choose a valid"}).waitFor();
      if(Object.keys(data.metrics).length){
        await compare.setInputFiles(file("coverage.json"));
        await p.locator("#changes").filter({hasText:"Change from"}).waitFor();
      }
      assert.deepEqual(errors,[]);
      await p.close();
      console.log("PASS",engine.name(),width);
    }
  } finally { await browser.close(); }
}
