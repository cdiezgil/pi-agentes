/**
 * Carga de roles.
 *
 * Con PI_EQUIPO_DIR (tu carpeta de agentes, p. ej. la `agents/` de tu factoría tmux):
 *   - cada <rol>.md es un rol (con o sin frontmatter)
 *   - los ficheros que empiezan por "_" (_jira.md, _bitbucket.md…) son convenciones comunes
 *     que se añaden a TODOS los roles
 *   - equipo.json (opcional) fija por rol: modelo, razonamiento, escritura y herramientas,
 *     y el orden de los ficheros comunes. Manda sobre el frontmatter.
 *
 * Sin PI_EQUIPO_DIR se usan los roles de serie del paquete.
 * En ambos casos, ~/.pi/agent/roles/ y <proyecto>/.pi/roles/ (si es de confianza) pueden sobrescribirlos.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG_DIR_NAME, getAgentDir, parseFrontmatter } from "@earendil-works/pi-coding-agent";

export type Escritura = "libre" | "alcance" | "ninguna";
export type Modo = "anadir" | "reemplazar";

export interface Rol {
	nombre: string;
	descripcion: string;
	/** Herramientas activas. Vacío = no tocar las herramientas actuales. */
	herramientas: string[];
	/** libre: sin límites · alcance: solo ficheros permitidos · ninguna: no puede modificar ficheros */
	escritura: Escritura;
	/** anadir: el rol se añade al system prompt de Pi · reemplazar: el rol ES el system prompt */
	modo: Modo;
	/** Opcional: "proveedor/modelo" */
	modelo?: string;
	/** Opcional: off | minimal | low | medium | high | xhigh | max */
	razonamiento?: string;
	/** Texto del system prompt del rol */
	prompt: string;
	/** Patrones fijos que este rol puede modificar. Si los tiene, no usa el alcance cargado del issue. */
	alcanceFijo: string[];
	/** Convenciones comunes (los _*.md de PI_EQUIPO_DIR) */
	comunes: string;
	/** De dónde se ha cargado */
	origen: string;
}

interface AjustesRol {
	descripcion?: string;
	herramientas?: string[] | string;
	escritura?: string;
	modo?: string;
	modelo?: string;
	razonamiento?: string;
	alcance?: string[] | string;
}

interface ConfigEquipo {
	/** Ficheros comunes en orden. Por defecto: todos los _*.md, por orden alfabético. */
	comunes?: string[];
	/** Valores para cualquier rol que no los fije */
	porDefecto?: AjustesRol;
	roles?: Record<string, AjustesRol>;
	/** Rutas que la comprobación con git no cuenta como cambios (p. ej. graphify-out/) */
	ignorar?: string[];
	/** Variables que cada repo puede fijar en .pi/proyecto.env */
	variablesProyecto?: string[];
}

const PACKAGE_ROLES_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "roles");
const ESCRITURAS: Escritura[] = ["libre", "alcance", "ninguna"];

function asList(value: unknown): string[] {
	if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
	if (typeof value === "string") {
		return value
			.split(",")
			.map((v) => v.trim())
			.filter(Boolean);
	}
	return [];
}

function normaliza(texto: unknown): string {
	return String(texto ?? "")
		.trim()
		.toLowerCase()
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "");
}

function primeraLinea(texto: string): string {
	const linea = texto.split(/\r?\n/).find((l) => l.trim()) ?? "";
	return linea.replace(/^#+\s*/, "").trim().slice(0, 80);
}

/** Combina, en orden de prioridad creciente: porDefecto < frontmatter < equipo.json[rol] */
function construyeRol(file: string, cfg: ConfigEquipo | undefined, comunes: string): Rol | undefined {
	try {
		const { frontmatter, body } = parseFrontmatter<Record<string, unknown>>(readFileSync(file, "utf-8"));
		const nombre = normaliza(basename(file, ".md"));
		const deJson = cfg?.roles?.[nombre] ?? {};
		const a: AjustesRol = { ...(cfg?.porDefecto ?? {}), ...(frontmatter as AjustesRol), ...deJson };
		const escritura = normaliza(a.escritura) as Escritura;
		return {
			nombre,
			descripcion: String(a.descripcion ?? "").trim() || primeraLinea(body),
			herramientas: asList(a.herramientas ?? (frontmatter as Record<string, unknown>).tools),
			escritura: ESCRITURAS.includes(escritura) ? escritura : "libre",
			modo: normaliza(a.modo) === "reemplazar" ? "reemplazar" : "anadir",
			modelo: a.modelo ? String(a.modelo).trim() : undefined,
			razonamiento: a.razonamiento ? String(a.razonamiento).trim() : undefined,
			prompt: body.trim(),
			alcanceFijo: asList(a.alcance),
			comunes,
			origen: file,
		};
	} catch (err) {
		console.error(`[equipo] No se pudo leer el rol ${file}: ${err}`);
		return undefined;
	}
}

function leeConfig(dir: string): ConfigEquipo | undefined {
	const f = join(dir, "equipo.json");
	if (!existsSync(f)) return undefined;
	try {
		return JSON.parse(readFileSync(f, "utf-8")) as ConfigEquipo;
	} catch (err) {
		console.error(`[equipo] equipo.json no es JSON válido: ${err}`);
		return undefined;
	}
}

/** Lista de ficheros comunes: EQUIPO_COMUNES (del proyecto) > equipo.json > todos los _*.md */
function nombresComunes(dir: string, cfg: ConfigEquipo | undefined): string[] {
	const delProyecto = process.env.EQUIPO_COMUNES;
	if (delProyecto) {
		const nombres = asList(delProyecto).map((n) => (n.endsWith(".md") ? n : `${n}.md`));
		const validos = nombres.filter((n) => /^_[\w.-]+\.md$/.test(n));
		if (validos.length !== nombres.length) console.error(`[equipo] EQUIPO_COMUNES: solo se aceptan ficheros _*.md de la factoría`);
		return validos;
	}
	return cfg?.comunes ?? readdirSync(dir).filter((f) => f.startsWith("_") && f.endsWith(".md")).sort();
}

function leeComunes(dir: string, cfg: ConfigEquipo | undefined): string {
	const nombres = nombresComunes(dir, cfg);
	return nombres
		.map((n) => {
			const f = join(dir, n);
			if (!existsSync(f)) {
				console.error(`[equipo] Fichero común no encontrado: ${f}`);
				return "";
			}
			return readFileSync(f, "utf-8").trim();
		})
		.filter(Boolean)
		.join("\n\n");
}

function cargaDir(dir: string, into: Map<string, Rol>, cfg?: ConfigEquipo, comunes = ""): void {
	if (!existsSync(dir)) return;
	for (const f of readdirSync(dir)) {
		if (!f.endsWith(".md") || f.startsWith("_") || f.toLowerCase() === "readme.md") continue;
		const rol = construyeRol(join(dir, f), cfg, comunes);
		if (rol) into.set(rol.nombre, rol);
	}
}

export function dirEquipo(): string | undefined {
	const d = process.env.PI_EQUIPO_DIR;
	return d ? resolve(d.replace(/^~(?=$|\/)/, process.env.HOME ?? "~")) : undefined;
}

export function cargaRoles(cwd: string, proyectoDeConfianza: boolean): Map<string, Rol> {
	const roles = new Map<string, Rol>();
	const equipo = dirEquipo();
	let cfg: ConfigEquipo | undefined;
	let comunes = "";
	if (equipo && existsSync(equipo)) {
		cfg = leeConfig(equipo);
		comunes = leeComunes(equipo, cfg);
		cargaDir(equipo, roles, cfg, comunes);
	} else {
		if (equipo) console.error(`[equipo] PI_EQUIPO_DIR no existe: ${equipo}. Uso los roles de serie.`);
		cargaDir(PACKAGE_ROLES_DIR, roles);
	}
	// Sobrescrituras personales y de proyecto: heredan equipo.json y las convenciones comunes
	cargaDir(join(getAgentDir(), "roles"), roles, cfg, comunes);
	if (proyectoDeConfianza) cargaDir(join(cwd, CONFIG_DIR_NAME, "roles"), roles, cfg, comunes);
	return roles;
}

/** Patrones de `ignorar` de equipo.json (vacío si no hay PI_EQUIPO_DIR). */
export function patronesIgnorados(): string[] {
	const equipo = dirEquipo();
	if (!equipo || !existsSync(equipo)) return [];
	return asList(leeConfig(equipo)?.ignorar);
}

/** Variables de proyecto permitidas según equipo.json (undefined = usar las de por defecto). */
export function variablesProyecto(): string[] | undefined {
	const equipo = dirEquipo();
	if (!equipo || !existsSync(equipo)) return undefined;
	const v = leeConfig(equipo)?.variablesProyecto;
	return v ? asList(v) : undefined;
}

export function nombreRol(texto: string): string {
	return normaliza(texto);
}
