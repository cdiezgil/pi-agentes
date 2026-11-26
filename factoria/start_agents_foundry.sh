#!/bin/bash
# Factoría de 5 agentes en tmux, con pi-equipo.
# Cambios respecto a la versión anterior:
#   - el modelo, el razonamiento y los prompts (rol + _*.md comunes) salen de agents/equipo.json
#   - pi-equipo aplica el rol a partir de POOL_ROL y controla el alcance del programador
SESSION_NAME="pi_multiavent_factory"
POOL_DIR="$(cd "$(dirname "$0")" && pwd)"
AGENTS_DIR="$POOL_DIR/agents"

export PATH="$HOME/.azure-cli-env/bin:$PATH"
export JIRA_PROJECT="${JIRA_PROJECT:-PRDMP}"
export AGENTS_LABEL="${AGENTS_LABEL:-agentes}"
export BB_WORKSPACE="${BB_WORKSPACE:-mutuamm}"

command -v acli >/dev/null || { echo "[-] Falta la CLI 'acli' (Atlassian CLI)"; exit 1; }
acli jira auth status >/dev/null 2>&1 || { echo "[-] 'acli' no está autenticado en Jira (acli jira auth login)"; exit 1; }
[ -s "$HOME/.bitbucket_token" ] || { echo "[-] Falta ~/.bitbucket_token"; exit 1; }
command -v az >/dev/null || { echo "[-] Falta Azure CLI ('az')"; exit 1; }
[ -f "$AGENTS_DIR/equipo.json" ] || { echo "[-] Falta $AGENTS_DIR/equipo.json"; exit 1; }

lanzar() {
    local panel="$1" rol="$2"
    tmux set-option -p -t "$panel" @rol "$rol"
    tmux select-pane -t "$panel" -T "$rol"
    tmux send-keys -t "$panel" "cd '$POOL_DIR' && export JIRA_PROJECT='$JIRA_PROJECT' AGENTS_LABEL='$AGENTS_LABEL' BB_WORKSPACE='$BB_WORKSPACE' POOL_DIR='$POOL_DIR' POOL_ROL='$rol' POOL_TMUX_SESSION='$SESSION_NAME' PI_EQUIPO_DIR='$AGENTS_DIR' PATH='$HOME/.azure-cli-env/bin:$AGENTS_DIR':\"\$PATH\" && pi" C-m
}

if tmux has-session -t "$SESSION_NAME" 2>/dev/null; then
    echo "[+] Conectando a la sesión existente de tmux: '$SESSION_NAME'..."
    sleep 1
    tmux attach-session -t "$SESSION_NAME"
    exit 0
fi

echo "[+] Creando factoría de 5 agentes multi-panel en tmux..."
tmux new-session -d -s "$SESSION_NAME" -n "Pipeline-Agentes"
tmux rename-window -t "$SESSION_NAME:0" "Multi-Agent-Core"
lanzar "$SESSION_NAME:0" coordinador
tmux split-window -v -t "$SESSION_NAME:0"
lanzar "$SESSION_NAME:0.1" analista
tmux split-window -v -t "$SESSION_NAME:0.1"
lanzar "$SESSION_NAME:0.2" programador
tmux split-window -v -t "$SESSION_NAME:0.2"
tmux split-window -h -t "$SESSION_NAME:0.3"
lanzar "$SESSION_NAME:0.3" cyber
lanzar "$SESSION_NAME:0.4" qa
tmux select-layout -t "$SESSION_NAME:0" tiled
tmux select-layout -t "$SESSION_NAME:0" main-horizontal
tmux set-option -w -t "$SESSION_NAME:0" pane-border-status top
tmux set-option -w -t "$SESSION_NAME:0" pane-border-format " #{@rol} "
tmux attach-session -t "$SESSION_NAME"
