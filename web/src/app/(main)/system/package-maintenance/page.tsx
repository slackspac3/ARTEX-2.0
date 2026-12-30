import { MaintenanceGuide } from "./maintenance-guide";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const metadata = { title: "Package Maintenance | ARTEX 2.0" };

export default function PackageMaintenancePage() {
  // Compile the same reviewed source as Reporting Help. No live package queries.
  const guide = readFileSync(join(process.cwd(), "..", "docs", "package-maintenance.md"), "utf8").replaceAll(
    "\r\n",
    "\n",
  );
  const [intro, ...topics] = guide.trim().split(/^## /m);
  const sections = topics.map((topic) => {
    const [title, ...lines] = topic.split("\n");
    return { title, body: lines.join("\n").trim() };
  });
  return <MaintenanceGuide introduction={intro.split("\n").slice(1).join("\n").trim()} sections={sections} />;
}
