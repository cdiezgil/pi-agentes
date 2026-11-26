import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "equipo-agents-"));
process.env.PI_CODING_AGENT_DIR = mkdtempSync(join(tmpdir(), "equipo-home-"));
process.env.PI_EQUIPO_DIR = dir;
writeFileSync(join(dir, "_jira.md"), "Convención Jira");
writeFileSync(join(dir, "_bitbucket.md"), "Convención Bitbucket");
writeFileSync(join(dir, "_avisos.md"), "Convención avisos");
writeFileSync(join(dir, "qa.md"), "# Validador QA\nRevisa PRs.");
writeFileSync(join(dir, "programador.md"), "---\nescritura: libre\n---\nProgramas.");
writeFileSync(
	join(dir, "equipo.json"),
	JSON.stringify({
		comunes: ["_jira.md", "_bitbucket.md", "_avisos.md"],
		porDefecto: { modelo: "azure-foundry/claude-sonnet-4-6", razonamiento: "medium", escritura: "ninguna" },
		roles: { programador: { razonamiento: "high", escritura: "alcance" }, qa: { escritura: "alcance", alcance: ["AGENTS.md", "docs/**"] } },
	}),
);
mkdirSync(join(process.env.PI_CODING_AGENT_DIR, "roles"));

const { cargaRoles } = await import("../src/roles.ts");
const roles = cargaRoles(dir, false);
assert.deepEqual([...roles.keys()].sort(), ["programador", "qa"], "solo los roles de la carpeta, sin los de serie ni los _*.md");
const qa = roles.get("qa")!;
assert.equal(qa.descripcion, "Validador QA");
assert.equal(qa.modelo, "azure-foundry/claude-sonnet-4-6");
assert.equal(qa.razonamiento, "medium");
assert.equal(qa.escritura, "alcance");
assert.deepEqual(qa.alcanceFijo, ["AGENTS.md", "docs/**"]);
assert.equal(qa.comunes, "Convención Jira\n\nConvención Bitbucket\n\nConvención avisos");
const prog = roles.get("programador")!;
assert.equal(prog.razonamiento, "high");
assert.equal(prog.escritura, "alcance", "equipo.json manda sobre el frontmatter");
console.log("ok: roles");

// EQUIPO_COMUNES del proyecto elige qué convenciones se cargan
process.env.EQUIPO_COMUNES = "_bitbucket.md,_avisos,../secreto.md";
const roles2 = cargaRoles(dir, false);
assert.equal(roles2.get("qa")!.comunes, "Convención Bitbucket\n\nConvención avisos");
delete process.env.EQUIPO_COMUNES;
console.log("ok: EQUIPO_COMUNES");
