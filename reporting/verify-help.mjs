// Check the local preview and packaged guides using only built-in Node APIs.
import assert from "node:assert/strict";
const port=Number(process.env.ARTEX_REPORT_PORT??8789);
assert.ok(Number.isInteger(port)&&port>0&&port<=65535);
const origin="http://127.0.0.1:"+port;
const read=async(path,code=200)=>{
 const response=await fetch(origin+path,{redirect:"error",signal:AbortSignal.timeout(5000)});
 assert.equal(response.status,code,path);
 return response.text();
};
await read("/ready",204);
const mark=await read("/brand-mark.svg");
assert.match(mark,/aria-labelledby="name"/);
assert.match(mark,/<title id="name">ARTEX 2\.0<\/title>/);
await read("/help/reporting/init.sql",404);
const files=["package-maintenance","upstream-maintenance","reporting-database-migration","installation","assessment-review","red-team-workspaces","reporting-faq","reporting-verification","assurance-center","local-accounts","fork-differences"].map(name=>"/help/"+name+".html");
const pages=new Map();
for(const path of ["/",...files]){
 const html=await read(path);
 assert.ok(html.includes('href="/brand-mark.svg"'),path);
 assert.match(html,/<title>[^<]*ARTEX 2\.0[^<]*<\/title>/,path);
 assert.match(html,/<meta name="application-name" content="ARTEX 2\.0">/,path);
 if(path!=="/") {
  assert.match(html,/<a href="\/">ARTEX 2\.0<\/a>/,path);
  assert.match(html,/<h1[ >]/);
  assert.doesNotMatch(html,/<script/i);
 }
 pages.set(path,html);
}
assert.match(pages.get("/"),/href="\/help\/package-maintenance\.html"[^>]*>Package Maintenance<\/a>/);
assert.match(pages.get("/"), /href="\/help\/installation\.html"[^>]*>Integrated Reporting<\/a>/);
const guide=pages.get("/help/package-maintenance.html");
const faq=pages.get("/help/reporting-faq.html");
assert.match(faq, /<h2 id="installation-faq">Installation FAQ<\/h2>/);
assert.match(faq, /<td>CLI<\/td>[\s\S]+<td>Docker<\/td>/);
for (const page of pages.values()) {
 assert.doesNotMatch(page,/artex-install-status-(begin|end)/);
 assert.doesNotMatch(page,/compose\.reporting(?:-managed)?\.yml|verified-reporting|reporting-inventory|testing\/fixtures\/reporting\//i);
}
assert.ok(faq.includes("<td>Withdrawn</td>"));
assert.ok(faq.includes('id="security-and-evidence-questions"'));

assert.ok(faq.includes('id="authorisation-and-audit-questions"'));
assert.ok(faq.includes('X-ARTEX-Audit-ID'));
assert.ok(faq.includes('Database Commit'));
assert.ok(pages.get("/help/assurance-center.html").includes("Panel Response"));
assert.ok(pages.get("/help/upstream-maintenance.html").includes('id="outstanding-verification"'));
assert.ok(pages.get("/help/red-team-workspaces.html").includes('id="review-an-approved-version"'));
assert.ok(faq.includes('id="can-i-use-the-browser-extension-with-managed-accounts"'));
const accounts=pages.get("/help/local-accounts.html");
assert.ok(accounts.includes('id="panel-password-recovery"'));
assert.ok(accounts.includes("recover-panel.sh"));
assert.ok(accounts.includes("--password-stdin") && accounts.includes("Argon2id"));
const decisions=pages.get("/help/fork-differences.html");
assert.ok(decisions.includes('id="third-priority-review"'));
assert.ok(pages.get("/help/reporting-faq.html").includes('id="evidence-and-governance-questions"'));
for (const section of [
 "ai-governance.md#retention-review",
 "ai-governance.md#cost-estimate",
 "authorization-audit-review.md",
 "task-archive-storage.md#archive-coverage",
 "OPS.md#panel-key-rotation",
]) {
 assert.ok(decisions.includes('href="https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/'+section+'"'),section);
}
const maintenance=[
 2653,2654,2105,2633,2634,2691,2616,2613,
 2568,2448,2345,2575,2530,2600,2619,2450,
 2667,2666,2573,2552,2615,2553,2639,2636,
 2576,2618,2536,2533,2625,2631,2630,2609
];
assert.equal(new Set(maintenance).size,32);
assert.ok(decisions.includes('id="maintenance-and-privacy-updates"'));
assert.ok(pages.get("/help/reporting-faq.html").includes('id="maintenance-questions"'));
for(const number of [2608,2587,2649,2658,2674,2562,1472,2561,2548,2572,...maintenance]){
 assert.ok(decisions.includes('href="https://github.com/BaaRai/ARTEX/pull/'+number+'"'));
}

assert.ok(pages.get("/help/installation.html").includes('href="reporting-faq.html#installation-faq"'));
assert.ok(guide.includes("<summary>Maintenance Topics</summary>"));
assert.ok(guide.includes('href="#patch-postgresql-and-busybox"'));
assert.ok(guide.includes("CVE-2026-124747") && guide.includes("1.38.0-r13"));
assert.ok(guide.includes("sha256sum -c SHA256SUMS"));
let count=0;
for(const [path,html] of pages){
 for(const [,link] of html.matchAll(/<a href="([^"]+)"/g)){
  if(/^https?:/.test(link))continue;
  const dest=new URL(link,origin+path);
  assert.equal(dest.origin,origin);
  assert.ok(pages.has(dest.pathname),path+" links to missing "+link);
  if(dest.hash) assert.ok(pages.get(dest.pathname).includes('id="'+dest.hash.slice(1)+'"'),path+" missing anchor "+link);
  count++;
 }
}
console.log("Passed",files.length,"packaged guides and",count,"local links.");
