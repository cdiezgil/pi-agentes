# pi-equipo

Extensión de Pi para trabajar con un equipo de agentes: **coordinador, analista, programador, validación cyber y revisión de código**. Cada hilo (en T3 Code o en la terminal) tiene su rol, con su propio system prompt y sus herramientas, y el programador solo puede tocar los ficheros que deja el analista.

## Qué hace

- **`/rol <nombre>`**: cambia el system prompt y las herramientas de la sesión. El rol se recuerda al reanudar la sesión.
- **Alcance de ficheros**: un rol con `escritura: alcance` (el programador) solo puede editar los ficheros que casen con la lista del analista. Los roles con `escritura: ninguna` (coordinador, analista, cyber, revisor) no pueden modificar ficheros.
- **Doble control**:
  1. Bloquea `edit` y `write` fuera de lo permitido, antes de que se ejecuten.
  2. Al terminar cada respuesta, revisa `git status`. Si el agente ha cambiado algo prohibido por otra vía (por ejemplo con `bash`), le obliga a deshacerlo. Si no lo consigue tras 2 intentos, te avisa.
- Ningún rol puede reescribir su propio alcance (`.pi/alcance.txt`).

## Instalación

Necesitas Pi 1.4 o superior.

```bash
# Descomprime la carpeta, por ejemplo en ~/pi-equipo, y después:
pi install ~/pi-equipo
```

Esto la añade a `~/.pi/agent/settings.json` para todos tus proyectos. Para comprobarlo, ejecuta `pi` y escribe `/rol`: debe listar los cinco roles.

En el MacBook del trabajo no necesita nada más: no usa brew, no pide `sudo` y no descarga nada de npm.

## Uso

### Elegir el rol de un hilo

Hay varias formas. Usa la que te venga mejor:

| Dónde | Cómo |
|---|---|
| En la sesión (terminal o T3 Code) | `/rol analista` |
| Al principio de un mensaje (ideal para webhooks y `delegate_task` de T3) | `[rol: analista] Analiza el issue #42` |
| Al arrancar Pi | `pi --rol programador` o `PI_ROL=programador pi` |
| Quitar el rol | `/rol ninguno` |
| Ver el rol actual y los disponibles | `/rol` |

### El alcance

El analista lo deja en el issue con un bloque así (se usa el último que aparezca):

````markdown
```alcance
src/pagos/**
tests/pagos/*.test.ts
```
````

Patrones: `*` (dentro de una carpeta), `**` (cualquier profundidad), `?`, y `carpeta/` (todo lo que haya dentro). Las rutas son relativas a la raíz del repo.

En el hilo del programador:

- `/alcance issue 42`: lo descarga con `gh` y lo guarda en `.pi/alcance.txt` del worktree.
- O pon `[issue: 42]` en el mensaje (`[rol: programador] [issue: 42] Implementa el issue`) y se carga solo si aún no hay alcance.
- `/alcance`: muestra el alcance actual. `/alcance limpiar`: lo borra. `/alcance fichero spec.md`: lo lee de un fichero.

**Jira (trabajo):** define cómo obtener el texto del ticket con una variable de entorno, donde `{id}` se sustituye por la clave del ticket. Por ejemplo, con jira-cli:

```bash
export PI_ALCANCE_CMD='jira issue view {id} --plain --comments 50'
```

Ponla en `~/.zshrc` y después usa `/alcance issue PROJ-123` o `[issue: PROJ-123]`.

## Con tu factoría (Jira + Bitbucket + Azure Foundry)

Si ya tienes una carpeta `agents/` con un `.md` por rol y convenciones comunes (`_jira.md`, `_bitbucket.md`…), pi-equipo la usa tal cual. Apunta `PI_EQUIPO_DIR` a esa carpeta y pasa a ocurrir esto:

- Cada `<rol>.md` es un rol. Los ficheros que empiezan por `_` se añaden a **todos** los roles, igual que hacían los `--append-system-prompt`.
- `agents/equipo.json` fija por rol el modelo, el razonamiento y qué puede escribir (sustituye a `modelo_de_rol()` del script). Tienes uno listo en `factoria/equipo.json`.
- Los roles de serie del paquete no se cargan: solo los tuyos.
- Con una clave de Jira (`PRDMP-123`), `/alcance issue PRDMP-123` usa `acli` directamente y lee el bloque de código `alcance` de la descripción o de los comentarios.
- La comprobación con git ignora `graphify-out/` y lo que añadas a `"ignorar"`.

### Datos de cada proyecto: `.pi/proyecto.env`

Los prompts son los mismos para todos los proyectos, pero la clave de Jira y el repo de Bitbucket cambian. Cada repo lleva un `.pi/proyecto.env`:

```bash
JIRA_PROJECT=PRDMP
BB_WORKSPACE=mutuamm
BB_REPO=mutuactivos
```

pi-equipo los carga como variables de entorno al abrir la sesión, así que `acli` y tus scripts los ven igual que con tmux. También se añaden al system prompt. Por seguridad, un repo solo puede fijar `JIRA_PROJECT`, `BB_WORKSPACE`, `BB_REPO`, `GH_REPO`, `AGENTS_LABEL` y `EQUIPO_COMUNES`.

`EQUIPO_COMUNES` elige qué convenciones de la factoría usa el proyecto, y así el mismo equipo sirve para GitHub o para Jira:
`EQUIPO_COMUNES=_github.md,_alcance.md` o `EQUIPO_COMUNES=_jira.md,_github.md,_alcance.md`. En `factoria/proyecto.env.ejemplo` tienes las tres combinaciones. Para permitir otras, añade `"variablesProyecto": [...]` a `equipo.json`.

### Varias personas en el mismo repo

Cada persona tiene su propio equipo de agentes y su propia etiqueta. En el `proyecto.env` del repo (el mismo para todos):

```bash
AGENTS_LABEL=agentes-${EQUIPO_USUARIO}
```

pi-equipo rellena `EQUIPO_USUARIO` con tu usuario de GitHub (`gh api user`), o con el que fijes en `~/.zshenv`. Así cada coordinador solo ve las tareas de su humano y le asigna a él los PR validados. Los valores de `proyecto.env` admiten `${VAR}` y `$VAR`.

### Estructura recomendada

```
~/Projects/factoria/           una para todos los proyectos
├── start_t3_foundry.sh
└── agents/                    roles, _*.md comunes, equipo.json

~/Projects/<proyecto>/         cada repo, solo lo suyo
├── AGENTS.md, DESIGN.md       Pi los lee solo
└── .pi/proyecto.env           clave de Jira, workspace y repo de Bitbucket
```

En la carpeta `factoria/`:

| Fichero | Para qué |
|---|---|
| `equipo.json` | Cópialo a `agents/`. Mismos modelos y razonamiento que tu `modelo_de_rol()` |
| `_github.md` | Cópialo a `agents/`. Convenciones para issues y PRs con `gh` |
| `_alcance.md` | Cópialo a `agents/`. Explica a todos los roles cómo funciona el bloque `alcance` |
| `start_agents_foundry.sh` | Tu script de tmux, simplificado: ahora solo lanza `pi` con `POOL_ROL` y `PI_EQUIPO_DIR` |
| `start_t3_foundry.sh` | Arranca T3 Code con el mismo entorno (az, acli, Bitbucket, certificados) |
| `proyecto.env.ejemplo` | Plantilla del `.pi/proyecto.env` de cada repo |

## Personalizar los roles

Los roles son ficheros Markdown con frontmatter. Se buscan en este orden, y el último gana:

1. `roles/` de este paquete (los de serie)
2. `~/.pi/agent/roles/`: **tus versiones**. Copia aquí el que quieras cambiar y edítalo.
3. `<proyecto>/.pi/roles/`: roles de un proyecto concreto (solo si el proyecto es de confianza)

```markdown
---
descripcion: Revisa la seguridad del PR
herramientas: read, grep, find, ls, bash
escritura: ninguna          # libre | alcance | ninguna
modo: anadir                # anadir (se suma al prompt de Pi) | reemplazar (es el prompt entero)
alcance: AGENTS.md, docs/**  # opcional: alcance fijo (con escritura: alcance)
modelo: anthropic/claude-sonnet-4-5   # opcional
razonamiento: high          # opcional: off, minimal, low, medium, high, xhigh, max
---
Aquí va el system prompt del rol.
```

- **`modo: anadir`** (recomendado) conserva las instrucciones de Pi sobre las herramientas, `AGENTS.md` y las skills, y añade tu rol encima.
- **`modo: reemplazar`** usa tu texto como system prompt completo. Es lo más parecido a lo que tienes en tmux, pero pierdes lo que Pi añade.
- **`alcance`** da a un rol un alcance fijo. Por ejemplo, el coordinador puede tocar siempre `AGENTS.md`, `DESIGN.md` y `docs/**`, y nada más. Un rol con alcance fijo usa solo ese y nunca el que se cargue de un issue.
- **`modelo`** es útil en casa para que cada rol use una suscripción distinta. Si T3 Code elige el modelo del hilo, déjalo vacío para que no se pisen.

El nombre del rol es el nombre del fichero (`cyber.md` → `/rol cyber`). Puedes crear todos los que quieras.

## Los estados del flujo (roles de serie)

Los roles de serie usan estas etiquetas de GitHub. Si usas otras, cámbialas en los prompts:

`estado:analisis` → `estado:desarrollo` → `estado:validacion` → `estado:listo`, y `estado:dependiente-humano` cuando se llega a 3 vueltas o al analista le falta contexto.

## Límites conocidos

- El control con `git status` solo detecta ficheros **nuevos o que no estaban ya modificados** al empezar el mensaje. Usa un worktree limpio por issue, que es lo que hace T3 Code.
- La extensión protege lo que hace Pi. No sustituye a los modos de permiso de T3 Code ni es una frontera de seguridad: un comando de `bash` puede hacer cualquier cosa hasta que llega la comprobación final. Para los validadores, usa el modo Supervised de T3.
- Los roles de proyecto (`.pi/roles/`) solo se cargan si el proyecto es de confianza para Pi.

## Pruebas

```bash
npm install --ignore-scripts
npm run check                                          # tipos
node --experimental-strip-types test/alcance.test.ts   # patrones y parsers
node --experimental-strip-types test/integracion.ts    # sesión real de Pi con un modelo falso
```
