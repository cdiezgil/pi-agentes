/**
 * Datos de cada proyecto: <raíz del repo>/.pi/proyecto.env
 *
 *   JIRA_PROJECT=PRDMP
 *   BB_WORKSPACE=mutuamm
 *   BB_REPO=mutuactivos
 *
 * Se cargan como variables de entorno al abrir la sesión, así que los comandos del agente
 * (acli, scripts de Bitbucket…) las ven igual que con la factoría de tmux.
 *
 * Por seguridad, un repo solo puede fijar las variables permitidas: las de
 * "variablesProyecto" en equipo.json, o por defecto JIRA_PROJECT, BB_WORKSPACE, BB_REPO, AGENTS_LABEL,
 * GH_REPO y EQUIPO_COMUNES (qué ficheros _*.md de la factoría usa este proyecto).
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_DIR_NAME } from "@earendil-works/pi-coding-agent";

export const FICHERO_PROYECTO = "proyecto.env";
export const VARIABLES_POR_DEFECTO = [
	"JIRA_PROJECT",
	"BB_WORKSPACE",
	"BB_REPO",
	"GITHUB_REPO",
	"GH_REPO",
	"AGENTS_LABEL",
	"EQUIPO_COMUNES",
];

export function parseEnv(texto: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const bruta of texto.split(/\r?\n/)) {
		const linea = bruta.trim();
		if (!linea || linea.startsWith("#")) continue;
		const m = linea.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
		if (!m) continue;
		let valor = m[2].trim();
		if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) {
			valor = valor.slice(1, -1);
		} else {
			valor = valor.replace(/\s+#.*$/, "");
		}
		out[m[1]] = valor;
	}
	return out;
}

export interface DatosProyecto {
	fichero: string;
	aplicadas: Record<string, string>;
	rechazadas: string[];
}

/** Sustituye ${VAR} y $VAR con el entorno (p. ej. AGENTS_LABEL=agentes-${EQUIPO_USUARIO}). */
export function expande(valor: string, entorno: Record<string, string | undefined>): string {
	return valor.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g, (_m, a, b) => entorno[a ?? b] ?? "");
}

export function leeProyecto(raiz: string, permitidas: string[]): DatosProyecto | undefined {
	const fichero = join(raiz, CONFIG_DIR_NAME, FICHERO_PROYECTO);
	if (!existsSync(fichero)) return undefined;
	const todas = parseEnv(readFileSync(fichero, "utf-8"));
	const ok = new Set(permitidas);
	const aplicadas: Record<string, string> = {};
	const rechazadas: string[] = [];
	for (const [k, v] of Object.entries(todas)) {
		if (ok.has(k)) aplicadas[k] = expande(v, { ...process.env, ...aplicadas });
		else rechazadas.push(k);
	}
	return { fichero, aplicadas, rechazadas };
}
