## Tareas y código en GitHub

Usa siempre la CLI `gh`. El repositorio es `$GH_REPO`: `gh` lo usa automáticamente, así que no hace falta pasar `-R`.

- **Tareas:** issues de GitHub con la etiqueta `$AGENTS_LABEL`. Para leer una, `gh issue view <N> --comments`. Para comentar, `gh issue comment <N> --body-file <fichero>`. Usa siempre un fichero para textos largos o con Markdown.
- **Estado:** una sola etiqueta `estado:*` por issue: `estado:analisis` → `estado:desarrollo` → `estado:validacion` → `estado:listo`, o `estado:dependiente-humano`. Para cambiarla: `gh issue edit <N> --remove-label <anterior> --add-label <nueva>`.
- **Vueltas:** cada ronda entre programador y validadores deja en el issue un comentario `Vuelta N/3`.
- **Ramas y PR:** rama `issue-<N>-<resumen-corto>`. El PR se crea con `gh pr create --fill` e incluye `Closes #<N>` en la descripción. Para revisar: `gh pr diff <PR>` y `gh pr review <PR> --comment|--approve|--request-changes --body-file <fichero>`.
- **Referencias:** cita siempre el issue (`#N`) y el PR en tus comentarios para que el resto de roles los encuentren.
