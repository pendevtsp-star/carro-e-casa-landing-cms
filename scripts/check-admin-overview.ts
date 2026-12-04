import assert from "node:assert/strict";
import { adminNavigation, currentAdminNavigation } from "../src/lib/admin-navigation";
import { completeOverviewDays, overviewPeriod } from "../src/lib/admin-overview";
import { can } from "../src/lib/admin-permissions";

const catalog = adminNavigation("catalog");
assert.deepEqual(catalog.map(group => group.label), ["Loja online"]);
assert.equal(currentAdminNavigation("catalog", "/admin/catalogo/cupons")?.item.label, "Cupons");
assert.equal(currentAdminNavigation("catalog", "/admin/catalogo/produto")?.item.label, "Produtos e estoque");
assert.equal(currentAdminNavigation("catalog", "/admin/usuarios"), undefined);
assert.equal(can("editor", "manageOrders"), false);
assert.equal(can("admin", "manageOrders"), true);
assert.equal(adminNavigation("owner").length, 3);

const period = overviewPeriod(new Date("2026-12-05T02:59:59Z"));
assert.equal(period.start.toISOString(), "2026-11-21T03:00:00.000Z");
assert.equal(period.dates.length, 14);
assert.equal(period.dates.at(-1), "2026-12-04");
assert.deepEqual(completeOverviewDays(["2026-12-03", "2026-12-04"], [{ date: "2026-12-04", count: 2 }]), [
  { date: "2026-12-03", count: 0 },
  { date: "2026-12-04", count: 2 },
]);
assert.equal(overviewPeriod(new Date("2026-12-05T03:00:00Z")).dates.at(-1), "2026-12-05");
console.log("Visão geral: permissões, menu ativo e limites do período verificados.");
