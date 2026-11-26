#!/bin/bash
# Arranca T3 Code con el mismo entorno que la factoría de tmux, para que cada hilo
# de Pi que lance T3 tenga Azure Foundry (az), Jira (acli), Bitbucket y pi-equipo.
# En cada hilo elige el rol con /rol <nombre> o con "[rol: <nombre>]" al empezar el mensaje.
POOL_DIR="$(cd "$(dirname "$0")" && pwd)"
AGENTS_DIR="$POOL_DIR/agents"

export PATH="$HOME/.azure-cli-env/bin:$AGENTS_DIR:$PATH"
# JIRA_PROJECT, BB_WORKSPACE… van en <repo>/.pi/proyecto.env de cada proyecto (pi-equipo los carga)
unset JIRA_PROJECT BB_WORKSPACE BB_REPO
export AGENTS_LABEL="${AGENTS_LABEL:-agentes}"
export PI_EQUIPO_DIR="$AGENTS_DIR"
unset POOL_ROL POOL_TMUX_SESSION   # en T3 el rol es por hilo y no hay paneles de tmux

# Certificados de la empresa para Node (lo que te funcionó antes). Ajusta si usaste el .pem:
export NODE_OPTIONS="${NODE_OPTIONS:---use-system-ca}"

command -v acli >/dev/null || { echo "[-] Falta la CLI 'acli' (Atlassian CLI)"; exit 1; }
acli jira auth status >/dev/null 2>&1 || { echo "[-] 'acli' no está autenticado en Jira (acli jira auth login)"; exit 1; }
[ -s "$HOME/.bitbucket_token" ] || { echo "[-] Falta ~/.bitbucket_token"; exit 1; }
command -v az >/dev/null || { echo "[-] Falta Azure CLI ('az')"; exit 1; }
az account show >/dev/null 2>&1 || echo "[!] 'az' no parece tener sesión (az login). Si Foundry usa az para el token, fallará."
[ -f "$AGENTS_DIR/equipo.json" ] || { echo "[-] Falta $AGENTS_DIR/equipo.json"; exit 1; }

# T3 arranca en la carpeta desde la que lo lanzas (y crea ahí el proyecto)
if command -v t3 >/dev/null; then exec t3 "$@"; else exec npx t3@latest "$@"; fi
