// npm audit with named, temporary exceptions.
//
// Build and lint tools only: nothing from npm goes into the extension
// (see the Browser extension job in .github/workflows/ci.yml). The
// exceptions below are advisories in addons-linter's cheerio tree for
// which no compatible fixed release exists yet: cheerio 1.2.0 (latest)
// requires domutils 3.x, and the fixes start in domutils 4.1.0, which
// removed the isTag export cheerio-select and css-select call, so
// forcing it breaks `npm run lint`. Remove each exception as soon as
// addons-linter/cheerio resolve a fixed domutils, and this script with
// the last one.
import { execFileSync } from "node:child_process";

const EXCEPTIONS = new Map([
  // domutils 3.2.2 via addons-linter -> cheerio -> cheerio-select/css-select/htmlparser2.
  // Excessive CPU in removeSubsets() / getFeed() on deeply nested documents;
  // the linter only ever parses this repository's own extension pages.
  ["GHSA-42h4-gpjh-8xhf", "domutils: no compatible fixed release (cheerio needs domutils 3.x)"],
  ["GHSA-67qx-9g9r-35qr", "domutils: no compatible fixed release (cheerio needs domutils 3.x)"],
]);

let report;
try {
  const out = execFileSync("npm", ["audit", "--json"], { encoding: "utf8" });
  report = JSON.parse(out);
} catch (error) {
  // npm audit exits non-zero when it finds vulnerabilities; the JSON is on stdout.
  if (!error.stdout) throw error;
  report = JSON.parse(error.stdout);
}

const failing = [];
for (const vuln of Object.values(report.vulnerabilities ?? {})) {
  if (vuln.severity !== "high" && vuln.severity !== "critical") continue;
  for (const via of vuln.via) {
    if (typeof via !== "object") continue;
    if (via.severity !== "high" && via.severity !== "critical") continue;
    const id = via.url?.split("/").pop();
    if (EXCEPTIONS.has(id)) {
      console.log(`::warning::audit exception ${id} (${vuln.name}): ${EXCEPTIONS.get(id)}`);
    } else {
      failing.push(`${vuln.severity}: ${vuln.name} ${id ?? via.title}`);
    }
  }
}

if (failing.length > 0) {
  console.error("npm audit (high and above) failed:");
  for (const line of failing) console.error(`  ${line}`);
  process.exit(1);
}
console.log("npm audit (high and above): ok, apart from the named exceptions above");
