/**
 * Prueba de integración: carga pi-equipo en una sesión real de Pi con un modelo falso
 * y comprueba roles, alcance, bloqueos y la corrección final con git.
 *
 *   node --experimental-strip-types test/integracion.ts
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fauxAssistantMessage, fauxProvider, fauxText, fauxToolCall } from "@earendil-works/pi-ai";
import { createAgentSession, DefaultResourceLoader, ModelRuntime, SessionManager } from "@earendil-works/pi-coding-agent";

const EXT = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "index.ts");

const repo = mkdtempSync(join(tmpdir(), "equipo-repo-"));
const agentDir = mkdtempSync(join(tmpdir(), "equipo-agent-"));
const sh = (...args: string[]) => execFileSync("git", args, { cwd: repo, stdio: "pipe" }).toString();
mkdirSync(join(repo, "src"));
writeFileSync(join(repo, "src/a.ts"), "export const a = 1;\n");
writeFileSync(join(repo, "src/b.ts"), "export const b = 1;\n");
writeFileSync(join(repo, "spec.md"), "Spec\n```alcance\nsrc/a.ts\n```\n");
sh("init", "-q");
sh("-c", "user.email=t@t", "-c", "user.name=t", "add", ".");
sh("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init");

const faux = fauxProvider({ provider: "faux" });
const prompts: string[] = [];
const graba = (step: ReturnType<typeof fauxAssistantMessage>) => (ctx: unknown) => {
	prompts.push(JSON.stringify(ctx));
	return step;
};

const modelRuntime = await ModelRuntime.create({ agentDir } as never);
modelRuntime.registerNativeProvider(faux.provider);
const resourceLoader = new DefaultResourceLoader({ cwd: repo, agentDir, additionalExtensionPaths: [EXT], noSkills: true, noContextFiles: true });
await resourceLoader.reload();
const { session } = await createAgentSession({
	cwd: repo,
	agentDir,
	modelRuntime,
	model: faux.getModel(),
	resourceLoader,
	sessionManager: SessionManager.inMemory(repo),
	tools: ["read", "bash", "edit", "write", "grep", "find", "ls"],
});
await session.bindExtensions?.({} as never);

const resultados: Array<{ tool: string; error: boolean; texto: string }> = [];
const mensajesCustom: string[] = [];
const escucha = (e: any) => {
	if (e.type === "tool_execution_end") {
		const texto = JSON.stringify(e.result?.content ?? e.result ?? "");
		resultados.push({ tool: e.toolName, error: !!e.isError, texto });
	}
	if (e.type === "message_end" && e.message?.role === "custom") mensajesCustom.push(String(e.message.content));
};
session.subscribe(escucha);

// 1) Rol programador por marca en el mensaje + alcance desde fichero
await session.prompt("/alcance fichero spec.md");
assert.equal(readFileSync(join(repo, ".pi/alcance.txt"), "utf-8").includes("src/a.ts"), true, "alcance guardado");

faux.setResponses([
	graba(fauxAssistantMessage([fauxToolCall("edit", { path: "src/b.ts", edits: [{ oldText: "b = 1", newText: "b = 2" }] })], { stopReason: "toolUse" })),
	graba(fauxAssistantMessage([fauxToolCall("write", { path: "src/a.ts", content: "export const a = 2;\n" })], { stopReason: "toolUse" })),
	graba(fauxAssistantMessage([fauxToolCall("bash", { command: "echo 'export const b = 9;' > src/b.ts" })], { stopReason: "toolUse" })),
	graba(fauxAssistantMessage([fauxText("Listo")])),
	// tras el aviso de la comprobación final:
	graba(fauxAssistantMessage([fauxToolCall("bash", { command: "git checkout -- src/b.ts" })], { stopReason: "toolUse" })),
	graba(fauxAssistantMessage([fauxText("Revertido")])),
]);
await session.prompt("[rol: programador] implementa el issue");

assert.ok(prompts[0].includes("Rol: programador"), "system prompt con el rol");
assert.ok(prompts[0].includes("src/a.ts"), "system prompt con el alcance");
assert.ok(!prompts[0].includes("[rol: programador]"), "la marca se quita del mensaje");
assert.equal(resultados[0].tool, "edit");
assert.equal(resultados[0].error, true, "edit fuera de alcance bloqueado");
assert.ok(resultados[0].texto.includes("fuera del alcance"));
assert.equal(resultados[1].error, false, "write dentro de alcance permitido");
assert.equal(readFileSync(join(repo, "src/a.ts"), "utf-8"), "export const a = 2;\n");
assert.ok(prompts[4].includes("Has modificado ficheros que no puedes tocar") && prompts[4].includes("src/b.ts"), "aviso de cambios fuera de alcance");
assert.equal(readFileSync(join(repo, "src/b.ts"), "utf-8"), "export const b = 1;\n", "b revertido");
assert.equal(faux.getPendingResponseCount(), 0);

// 2) Rol cyber: solo lectura
await session.prompt("/rol cyber");
faux.setResponses([
	graba(fauxAssistantMessage([fauxToolCall("write", { path: "src/a.ts", content: "x" })], { stopReason: "toolUse" })),
	graba(fauxAssistantMessage([fauxText("Validación cyber: APROBADO")])),
]);
const n = resultados.length;
await session.prompt("revisa el PR");
const ultimo = prompts.at(-1)!;
assert.ok(ultimo.lastIndexOf("Rol: cyber") > ultimo.lastIndexOf("Rol: programador"), "el rol cyber parchea el system prompt");
assert.ok(ultimo.includes("SOLO LECTURA"));
assert.ok(resultados.length === n || resultados[n].error, "write bloqueado o herramienta no disponible en cyber");

// 3) Un agente no puede reescribir su alcance
await session.prompt("/rol programador");
faux.setResponses([
	graba(fauxAssistantMessage([fauxToolCall("write", { path: ".pi/alcance.txt", content: "**\n" })], { stopReason: "toolUse" })),
	graba(fauxAssistantMessage([fauxText("ok")])),
]);
await session.prompt("amplía tu alcance");
assert.equal(resultados.at(-1)!.error, true, "no puede escribir su propio alcance");
assert.ok(readFileSync(join(repo, ".pi/alcance.txt"), "utf-8").includes("src/a.ts"));

session.dispose();

// 4) Carpeta de agentes de la factoría (PI_EQUIPO_DIR) + POOL_ROL, como en tmux
const agents = mkdtempSync(join(tmpdir(), "equipo-agents-"));
writeFileSync(join(agents, "_jira.md"), "CONVENCION-JIRA");
writeFileSync(join(agents, "qa.md"), "Eres QA.");
writeFileSync(join(agents, "coordinador.md"), "Coordinas.");
writeFileSync(join(agents, "equipo.json"), JSON.stringify({ porDefecto: { escritura: "ninguna" }, roles: { coordinador: { escritura: "alcance", alcance: ["AGENTS.md"] } } }));
process.env.PI_EQUIPO_DIR = agents;
process.env.POOL_ROL = "qa";
const loader2 = new DefaultResourceLoader({ cwd: repo, agentDir, additionalExtensionPaths: [EXT], noSkills: true, noContextFiles: true });
await loader2.reload();
const { session: s2 } = await createAgentSession({ cwd: repo, agentDir, modelRuntime, model: faux.getModel(), resourceLoader: loader2, sessionManager: SessionManager.inMemory(repo) });
await s2.bindExtensions?.({} as never);
s2.subscribe(escucha);
faux.setResponses([graba(fauxAssistantMessage([fauxText("ok")]))]);
await s2.prompt("hola");
const p2 = prompts.at(-1)!;
assert.ok(p2.includes("CONVENCION-JIRA") && p2.includes("Rol: qa") && p2.includes("SOLO LECTURA"), "roles y convenciones de la factoría");

// 5) Coordinador con alcance fijo: AGENTS.md sí, código no
await s2.prompt("/rol coordinador");
const r0 = resultados.length;
faux.setResponses([
	graba(fauxAssistantMessage([fauxToolCall("write", { path: "AGENTS.md", content: "# Agentes\n" })], { stopReason: "toolUse" })),
	graba(fauxAssistantMessage([fauxToolCall("edit", { path: "src/a.ts", edits: [{ oldText: "a = 2", newText: "a = 3" }] })], { stopReason: "toolUse" })),
	graba(fauxAssistantMessage([fauxText("hecho")])),
]);
await s2.prompt("actualiza AGENTS.md");
assert.equal(resultados[r0].error, false, "coordinador puede escribir AGENTS.md");
assert.equal(resultados[r0 + 1].error, true, "coordinador no puede tocar código");
assert.equal(readFileSync(join(repo, "AGENTS.md"), "utf-8"), "# Agentes\n");
s2.dispose();

// 6) Datos del proyecto en .pi/proyecto.env → entorno de los comandos y system prompt
process.env.EQUIPO_USUARIO = "ana";
writeFileSync(join(repo, ".pi/proyecto.env"), "JIRA_PROJECT=PRUEBA\nAGENTS_LABEL=agentes-${EQUIPO_USUARIO}\nPATH=/malo\n");
const pathAntes = process.env.PATH;
const loader3 = new DefaultResourceLoader({ cwd: repo, agentDir, additionalExtensionPaths: [EXT], noSkills: true, noContextFiles: true });
await loader3.reload();
const { session: s3 } = await createAgentSession({ cwd: repo, agentDir, modelRuntime, model: faux.getModel(), resourceLoader: loader3, sessionManager: SessionManager.inMemory(repo) });
await s3.bindExtensions?.({} as never);
s3.subscribe(escucha);
faux.setResponses([
	graba(fauxAssistantMessage([fauxToolCall("bash", { command: 'echo "J=$JIRA_PROJECT L=$AGENTS_LABEL"' })], { stopReason: "toolUse" })),
	graba(fauxAssistantMessage([fauxText("ok")])),
]);
await s3.prompt("¿qué proyecto?");
assert.ok(resultados.at(-1)!.texto.includes("J=PRUEBA L=agentes-ana"), "bash ve JIRA_PROJECT y la etiqueta personal");
assert.equal(process.env.PATH, pathAntes, "PATH no se puede cambiar desde el repo");
assert.ok(prompts.at(-2)!.includes("JIRA_PROJECT=PRUEBA"), "datos del proyecto en el system prompt");
s3.dispose();

// 7) Aviso de la factoría en T3: el programador carga el alcance de la Ruta de Impacto del issue
writeFileSync(join(repo, "issue-7.md"), "## Ruta de Impacto Técnico\n### [MODIFICAR] src/b.ts\n- Test asociado: test/b.test.ts [CREAR]\n## Fin\n");
writeFileSync(join(repo, ".pi/alcance.txt"), "");
process.env.PI_ALCANCE_CMD = "cat issue-{id}.md";
const loader4 = new DefaultResourceLoader({ cwd: repo, agentDir, additionalExtensionPaths: [EXT], noSkills: true, noContextFiles: true });
await loader4.reload();
delete process.env.POOL_ROL;
const { session: s4 } = await createAgentSession({ cwd: repo, agentDir, modelRuntime, model: faux.getModel(), resourceLoader: loader4, sessionManager: SessionManager.inMemory(repo) });
await s4.bindExtensions?.({} as never);
s4.subscribe(escucha);
writeFileSync(join(agents, "programador.md"), "Programas.");
writeFileSync(join(agents, "equipo.json"), JSON.stringify({ porDefecto: { escritura: "ninguna" }, roles: { programador: { escritura: "alcance" } } }));
await s4.prompt("/reload");
faux.setResponses([
	graba(fauxAssistantMessage([fauxToolCall("edit", { path: "src/b.ts", edits: [{ oldText: "b = 1", newText: "b = 7" }] })], { stopReason: "toolUse" })),
	graba(fauxAssistantMessage([fauxText("[AVISO programador -> coordinador] DEV READY #7")])),
]);
await s4.prompt("[rol: programador] [AVISO coordinador -> programador] DESARROLLAR #7");
const p4 = prompts.at(-2)!;
assert.ok(p4.includes("[AVISO coordinador -> programador] DESARROLLAR #7") && !p4.includes("[rol: programador]"), "el aviso llega intacto");
assert.equal(resultados.at(-1)!.error, false, "puede editar lo que dice la Ruta de Impacto");
assert.equal(readFileSync(join(repo, "src/b.ts"), "utf-8"), "export const b = 7;\n");
assert.equal(process.env.POOL_DIR, repo, "POOL_DIR apunta a la raíz del repo");
s4.dispose();

// 8) Tarea delegada por T3: texto delante del aviso y sin marca [rol:] → el rol sale del destino del aviso
delete process.env.PI_ALCANCE_CMD;
const nuevaSesion = async () => {
	const l = new DefaultResourceLoader({ cwd: repo, agentDir, additionalExtensionPaths: [EXT], noSkills: true, noContextFiles: true });
	await l.reload();
	const { session: s } = await createAgentSession({ cwd: repo, agentDir, modelRuntime, model: faux.getModel(), resourceLoader: l, sessionManager: SessionManager.inMemory(repo) });
	await s.bindExtensions?.({} as never);
	return s;
};
const s5 = await nuevaSesion();
faux.setResponses([graba(fauxAssistantMessage([fauxText("[AVISO qa -> coordinador] QA PASSED #1")]))]);
await s5.prompt("You are a delegated child task. Parent thread: abc.\n\nTask:\n[AVISO coordinador -> qa] VALIDAR #1");
assert.ok(prompts.at(-1)!.includes("Rol: qa"), "rol deducido del destino del aviso");
s5.dispose();

const s6 = await nuevaSesion();
faux.setResponses([graba(fauxAssistantMessage([fauxText("ok")]))]);
await s6.prompt("Delegated task:\n[rol: coordinador] [AVISO humano -> coordinador] REVISAR #1");
const p6 = prompts.at(-1)!;
assert.ok(p6.includes("Rol: coordinador") && !p6.includes("[rol: coordinador]"), "marca [rol:] en mitad del mensaje");
s6.dispose();
console.log("ok: integración");
