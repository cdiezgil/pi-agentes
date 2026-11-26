## Alcance de ficheros

El programador solo puede modificar los ficheros que el analista autoriza. El sistema bloquea cualquier otro cambio.

- **Analista:** en la tarea (Jira o issue de GitHub), añade un bloque de código con lenguaje `alcance` y la lista mínima de ficheros o patrones (`*`, `**`, `carpeta/`), relativos a la raíz del repositorio. Incluye los tests. Si hay varios programadores, cada subtarea lleva su propio bloque, sin ficheros en común.

  ```alcance
  src/modulo/fichero.ts
  src/modulo/sub/**
  test/modulo/*.test.ts
  ```

- **Programador:** antes de editar, carga el alcance con `/alcance issue <CLAVE o número>` (o escribe `[issue: <CLAVE o número>]` en tu primer mensaje). Si necesitas tocar algo fuera, no lo hagas: explícalo en la tarea para que el analista amplíe el alcance.
- **Resto de roles:** no modificáis ficheros del repositorio.
