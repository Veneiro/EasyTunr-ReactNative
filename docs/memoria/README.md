# Material para la memoria del TFG

Documentos de trabajo que se van completando a la vez que el proyecto y que luego se pasan a la memoria. Cada uno indica a qué capítulo alimenta (estructura en [TFG_PLANNING.md §6](../TFG_PLANNING.md#6-estructura-propuesta-de-la-memoria)).

| Documento | Contenido | Capítulo de la memoria |
|-----------|-----------|------------------------|
| [requisitos.md](requisitos.md) | Actores, requisitos funcionales y no funcionales, casos de uso | 4. Análisis |
| [arquitectura.md](arquitectura.md) | Componentes, despliegue, flujo de una conversión, modelo de datos y API | 5. Diseño |
| [decisiones.md](decisiones.md) | Registro de decisiones técnicas (contexto, alternativas, motivo, consecuencias) | 3. Metodología · 5. Diseño |
| [experimentos.md](experimentos.md) | Pruebas y mediciones con su método y sus datos | 2. Estado del arte · 8. Evaluación |
| [diseno-interfaz.md](diseno-interfaz.md) | Rediseño de la interfaz: problemas de la actual, sistema visual (colores con su contraste), navegación, inventario de pantallas, viabilidad de las secciones nuevas y plan por fases. Bocetos y capturas en [docs/diseno/](../diseno/README.md) | 4. Análisis · 5. Diseño · 8. Evaluación |

## Cómo mantenerlos
- **Cuándo:** al cerrar una tarea del planning, actualizar el documento afectado en el mismo commit (requisito nuevo, decisión tomada, experimento hecho).
- **Datos, no opiniones:** los experimentos llevan fecha, versión de lo probado, entrada, método y números, para poder repetirlos y citarlos.
- **Estado de cada cosa:** un requisito o componente que aún no existe se marca como *pendiente*. En la memoria hay que distinguir lo hecho de lo planificado.
- **Diagramas:** en Mermaid, dentro de los propios `.md` (GitHub los dibuja). Para la memoria se exportan a imagen.
