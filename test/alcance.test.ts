import assert from "node:assert/strict";
import { Alcance, extraeBloqueAlcance, globARegex, parseGitStatus, relativaARaiz } from "../src/alcance.ts";

const a = new Alcance(["src/pagos/**", "tests/pagos/*.test.ts", "README.md", "docs/"]);
assert.ok(a.permite("src/pagos/x.ts"));
assert.ok(a.permite("src/pagos/sub/y.ts"));
assert.ok(!a.permite("src/pagosx/y.ts"));
assert.ok(a.permite("tests/pagos/a.test.ts"));
assert.ok(!a.permite("tests/pagos/sub/a.test.ts"));
assert.ok(a.permite("README.md"));
assert.ok(!a.permite("READMExmd"));
assert.ok(a.permite("docs/a/b.md"));
assert.ok(globARegex("**/*.ts").test("a.ts"));
assert.ok(globARegex("**/*.ts").test("x/y/a.ts"));

const issue = "texto\n```alcance\nsrc/a.ts # comentario\n\nsrc/b/**\n```\nmás\n```alcance\nsrc/final.ts\n```";
assert.deepEqual(extraeBloqueAlcance(issue), ["src/final.ts"]);
assert.equal(extraeBloqueAlcance("sin bloque"), undefined);

assert.deepEqual(parseGitStatus(" M src/a.ts\0?? nuevo.txt\0R  nuevo/n.ts\0viejo/v.ts\0"), ["src/a.ts", "nuevo.txt", "nuevo/n.ts", "viejo/v.ts"]);
assert.equal(relativaARaiz("src/a.ts", "/repo/pkg", "/repo"), "pkg/src/a.ts");
assert.equal(relativaARaiz("/repo/src/a.ts", "/repo", "/repo"), "src/a.ts");
assert.ok(relativaARaiz("/otro/a.ts", "/repo", "/repo").startsWith(".."));
console.log("ok: alcance");

// Jira: ADF (acli --json) y wiki {code:alcance}
const adf = JSON.stringify({
	key: "PRDMP-1",
	fields: {
		description: { type: "doc", content: [{ type: "codeBlock", attrs: { language: "alcance" }, content: [{ type: "text", text: "src/x/**\nsrc/y.ts" }] }] },
	},
});
assert.deepEqual(extraeBloqueAlcance(adf), ["src/x/**", "src/y.ts"]);
assert.deepEqual(extraeBloqueAlcance("bla {code:alcance}\nsrc/z.ts\n{code}"), ["src/z.ts"]);
console.log("ok: jira");

import { parseEnv } from "../src/proyecto.ts";
assert.deepEqual(parseEnv("# c\nJIRA_PROJECT=PRDMP\nexport BB_WORKSPACE='mutuamm'\nBB_REPO=x # comentario\nmal linea\n"), {
	JIRA_PROJECT: "PRDMP",
	BB_WORKSPACE: "mutuamm",
	BB_REPO: "x",
});
console.log("ok: proyecto.env");

// Formato de la factoría: Ruta de Impacto Técnico
import { extraeAlcance, extraeRutaDeImpacto } from "../src/alcance.ts";
const cuerpo = `## Alcance
algo

## Ruta de Impacto Técnico
Rama base: main

### [MODIFICAR] src/editor/sync/github-sync.ts
- Símbolos: GithubSync.push()
- Test asociado: src/editor/sync/__tests__/github-sync.test.ts [MODIFICAR]

### [CREAR] \`src/editor/sync/conflict-resolver.ts\`
- Test asociado: src/editor/sync/__tests__/conflict-resolver.test.ts [CREAR]

### [SOLO LECTURA] src/editor/sync/index.ts
### [REGRESIÓN] src/editor/other.ts
- Test asociado: src/editor/__tests__/other.test.ts [REGRESIÓN]

## Contrato de Interfaz
### [MODIFICAR] no/debe/contar.ts
`;
assert.deepEqual(extraeRutaDeImpacto(cuerpo), [
	"src/editor/sync/github-sync.ts",
	"src/editor/sync/__tests__/github-sync.test.ts",
	"src/editor/sync/conflict-resolver.ts",
	"src/editor/sync/__tests__/conflict-resolver.test.ts",
]);
assert.deepEqual(extraeAlcance("```alcance\na.ts\n```\n" + cuerpo), ["a.ts"], "el bloque alcance manda");
assert.equal(extraeRutaDeImpacto("sin ruta"), undefined);
console.log("ok: ruta de impacto");

import { expande } from "../src/proyecto.ts";
assert.equal(expande("agentes-${EQUIPO_USUARIO}", { EQUIPO_USUARIO: "ana" }), "agentes-ana");
assert.equal(expande("$A/$B", { A: "x", B: "y" }), "x/y");
assert.equal(expande("agentes-${NADA}", {}), "agentes-");
console.log("ok: expansión");
