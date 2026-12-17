# Roadmap · Pirámide de Skills

**Actualizado:** 16 de diciembre de 2026. Basado en los pedidos y verificaciones registrados; no es una nueva prueba de la plataforma.

**Cómo leerlo:** «Logrado» significa construido; las pruebas pendientes están separadas. El orden propuesto abajo es una recomendación, no una fecha comprometida.

## Carga masiva y permisos exclusivos · 16 de diciembre

- [ ] Carga masiva de documentos de Bets: asignar persona, revisar extracción, guardar borradores sin seguimiento ni Slack, evitar duplicados, retomar e iniciar con el líder.
- [ ] Valentina es la única administradora: Reporting, Usuarios, configuración, Bandeja, ciclos, calibración, Top Talent y gestión de Bets. Tomás y Maico conservan lectura global, sin gestionar Bets.
- [ ] Verificar reglas, permisos en la base y pantallas; mantener pendiente el recorrido con sesión real si no puede obtenerse.

## Reporting · 16 de diciembre

- [x] Segmento «Reporting» solo para superadmins: movimientos de calificación entre ciclos (Below→Meets, Meets→Below, etc.), distribución por skill, tabla por equipo, avance del ciclo, señales de talento y Bets (tasa de éxito, por tipo y motivo de cada cierre). Filtros por ciclo y por equipo. Cálculos probados; se comprobó en el navegador que un líder no lo ve.
- [x] Cierre de Bet: resultado «Cerrado con éxito / sin éxito» y motivo obligatorio con la pregunta según el resultado.
- [x] Lectura de documentos de Bet ajustada al formato real de Workana (Ficha, por qué, lo que ya funciona, habilidades foco, objetivos, recorrido, acompañamiento); probada con el documento compartido por Valentina.
- [x] Los check-ins del documento reemplazan el calendario automático; sin fechas propias se mantiene el automático. Probado con el documento real y con una apertura/edición que se deshizo al terminar, sin datos guardados.
- [ ] Ver la pantalla desde la sesión de Valentina: no se pudo abrir con su usuario desde estas herramientas.
- [ ] Los movimientos entre ciclos se llenan recién al abrir el segundo ciclo; hoy solo existe Q4 2026 y ningún Bet cerrado.

## Ajustes de conversación · 15 de diciembre

- [x] Bandeja de entrada de People: propuestas de Bets y evaluaciones listas para calibrar, con contador y acceso a las revisiones existentes. Reglas y ruta probadas; el navegador confirmó el bloqueo sin sesión. No se pudo comprobar desde la sesión de Valentina porque el ingreso administrado externamente no permite obtenerla desde estas herramientas.

- [x] Renombrar «Mi evaluación» a «Mi conversación».
- [x] Reapertura individual de la versión final por superadmin, con confirmación y conservación de evaluación/conversación; no reinicia el ciclo ni envía Slack.
- [ ] Verificar la reapertura de Nicholet desde la sesión de Valentina: no se modificaron sus datos automáticamente.

## Cambios de Bets · 15 de diciembre

- [x] Objetivos sin pesos obligatorios e importación de skills como foco; probado con un documento ficticio.
- [x] Plan de acción fechado + check-ins fijos y próximo check visible.
- [x] Recordatorios programados en Slack para líder y People, con cancelación al cambiar el plan o cerrar. Prueba aislada de programación/cancelación en Slack correcta; falta el recorrido autenticado.
- [ ] Verificar el recorrido completo como Valentina/Maico: no se pudo obtener una sesión desde las herramientas en este proyecto. El acceso sin sesión redirige al ingreso; pruebas automáticas y comprobación de IA correctas.

## 1. Lo que ya se logró

- [x] **Plataforma y marca:** nueve pantallas iniciales, identidad oficial de Workana, logo, ícono, colores y tipografías; primera versión publicada.
- [x] **Ingreso y permisos:** ingreso por email y contraseña o link, cambio de contraseña, datos guardados y acceso por rol y equipo; «Ver como…» para superadmins. Valentina confirmó el ingreso por link y se probaron accesos de Tomás, Maico y Matías.
- [x] **Personas reales:** carga inicial de 48 personas con equipo, puesto, nivel, líder y acceso; reemplazo de datos ficticios, corrección del correo de Edu y 15 personas marcadas como «Por abrir» en Bets en esa carga. Cargar la planilla no envió invitaciones.
- [x] **Piloto:** Valentina, Tomás y Maico como superadmins; Matías con cuenta de líder y permiso de talento; «Prueba Finance» le reporta a Matías.
- [x] **Evaluación del líder:** calificación por skill y evidencias/ejemplos obligatorios para justificar cada calificación.
- [x] **Conversación y devolución:** guardar notas y acuerdos y compartir la devolución; la persona puede verla en «Mi evaluación» después de compartirla.
- [x] **Resumen con IA:** subir o pegar una transcripción, incluida una exportada desde Fathom; resumen editable de lo que funciona, mejoras, decisiones, desarrollo y acuerdos. Se enfoca en una sola persona y habla con la voz directa del líder; no guarda ni comparte automáticamente.
- [x] **Ciclo simplificado:** evaluación del líder → conversación 1:1 → devolución compartida. La autoevaluación está oculta y en pausa; los registros anteriores se conservan.
- [x] **Bets:** underperformance, crecimiento y nueva contratación; motivos, objetivos hard sin pesos obligatorios, plan fechado, responsables, check-ins, decisión, cierre, extensión, historial y auditoría. Underperformance: máximo total de 90 días; crecimiento: 90 días.
- [x] **Propuestas del líder:** líder con permiso de talento propone para su equipo; People revisa, ajusta y confirma o descarta. El seguimiento empieza al confirmar. Se probó como Matías y Maico con «Prueba Finance» y después se eliminaron los Bets de prueba.
- [x] **Confidencialidad y calendario:** la persona evaluada no ve su Bet ni al simular su acceso; descarga de calendario con actualizaciones y cancelaciones, solo para líder y People; avisos dentro de la plataforma y fecha de prueba para superadmins.
- [x] **Slack de la plataforma:** conexión de bot «Pyra», no la cuenta personal de Valentina. Avisos de propuestas de Bet solo a Valentina; minuta de feedback al colaborador y su líder, con confirmación de envío o de quién no pudo recibirla. Se envió una prueba real a Valentina y se encontró a Matías por correo.
- [x] **Prueba de feedback en Finance:** los avisos de «Prueba Finance» se redirigen al Slack de Valentina, sin cambiar su identidad ni su ingreso. Falta probar la devolución completa con Matías.
- [x] **Administración de personas:** desde «Usuarios», superadmins editan equipo, líder, puesto, nivel y rol. Se probaron cambios y restricciones y se restauró la persona de prueba.
- [x] **Administración de ciclos:** desde «Ciclo», superadmins cierran, reabren y abren un ciclo nuevo con nombre propio. Cerrado queda en solo lectura; al abrir otro, lo anterior pasa al historial y el nuevo empieza en blanco. Cerrar y reabrir se probó; abrir uno nuevo todavía no. Bets y Top Talent son independientes del ciclo.

- [x] **Privacidad de la evaluación:** la persona evaluada no ve calificaciones ni evidencias, ni en la plataforma ni en Slack; recibe sus «skills foco a trabajar», el resumen por secciones y los acuerdos. El resumen con IA se escribe en primera persona del líder, concreto y sin relleno. Falta verlo con una sesión de colaborador.

- [x] **Carga de Bets desde un documento:** al proponer o abrir un Bet se sube un Word (.docx) o se pega el texto y la IA completa el formulario para revisar; el documento no se guarda. Probado con un documento ficticio.

- **Calibración con People:** el líder arma el borrador y lo marca «Listo para calibrar»; People marca «Calibrada» tras el people review (aviso al líder por plataforma y Slack); el líder ajusta, guarda la versión final y recién ahí se habilita la 1:1.

## 2. Próximos pasos recomendados

| Orden | Pendiente | Qué falta / de quién depende |
| --- | --- | --- |
| 1 | **Publicar los últimos cambios de personas y ciclos** | Son los cambios más recientes; en la última respuesta seguían pendientes de publicación. No se publica nada por este pedido de roadmap. |
| 2 | **Completar el piloto con Matías** | Probar evaluación → conversación → compartir; confirmar que la minuta llega a Valentina y Matías por Slack y que se ve el resultado guardado. También probar propuesta → aviso solo a Valentina → revisión de People. |
| 3 | **Alinear con la guía de People Review** | Falta que Valentina adjunte la guía; después adaptar los campos y textos a ese proceso. |
| 4 | **Construir la pantalla de carga masiva** | Subir planilla desde la plataforma, revisar altas, cambios y errores antes de confirmar y descargar un modelo. La primera carga ya se hizo, pero esta pantalla del Prompt 3 no está construida. |
| 5 | **Construir la consulta de ciclos anteriores** | Los datos se archivan, pero todavía no hay una pantalla para leer evaluaciones y conversaciones de ciclos pasados. |
| 6 | **Agregar ingreso con Google** | Elegido para más adelante; pendiente de configurar Google en Supabase e implementarlo y probarlo en la plataforma. |

## 3. Construido, pero falta validar de punta a punta

- [ ] **Feedback y Slack:** guardar una conversación con resumen de IA, volver a abrirla, compartirla y confirmar ambos mensajes reales. La prueba aislada del bot no reemplaza este recorrido.
- [ ] **Vista del colaborador:** comprobar con una sesión de colaborador que ve la devolución compartida y no la conversación antes de compartirla.
- [ ] **Bets completos:** terminar un Bet de prueba con check-ins, modificación del plan, decisión, cierre/extensión e historial; revisar también la descarga, actualización y cancelación del calendario. Propuesta y confirmación sí se probaron en pantalla.
- [ ] **Simulación completa:** revisar lectura, guardado y límites al usar «Ver como…», especialmente en conversación y Bets. Hay pruebas de permisos, pero no está registrada la verificación completa de todos esos recorridos.
- [ ] **Nuevo ciclo:** probar la apertura y comprobar que lo anterior queda archivado y el nuevo empieza vacío. No se hizo para no mover las evaluaciones reales; requiere coordinar una prueba segura o el cambio real de ciclo.

- **Calibración:** falta que Valentina pruebe «Marcar calibrada» desde su sesión y confirme que a Matías le llega el aviso por Slack.

## 4. Decisiones y dependencias abiertas

- [ ] **«Nueva posición»:** definir si es un cambio de rol de alguien ya cargado o una persona que todavía no ingresó. Hoy las propuestas son para personas existentes; no hay un flujo específico para dar de alta a alguien desde la propuesta.
- [ ] **Momento del aviso de Bet:** hoy el aviso real se dispara cuando el líder **propone**. Si también se quiere un aviso al **confirmar/abrir** el Bet, falta definirlo y construirlo; no son el mismo evento.
- [ ] **Protección contra contraseñas filtradas:** pendiente de activación por quien administra el Supabase externo y de un nuevo escaneo para confirmarla. La última revisión indicó que requiere plan Pro o superior; no se marcó como resuelta.

La última revisión registrada reportó otras dos advertencias de seguridad además de la anterior; no se resolvieron ni se reevaluaron en este pedido. No se cambian ni se ignoran sin un pedido específico.

## 5. En pausa o fuera del alcance actual

- **Autoevaluación:** pausada por decisión de Valentina; no es una tarea pendiente de reactivación.
- **Recordatorios de ciclo:** siguen en pausa. Los checks de Bets se programan en Slack hasta 120 días; para fechas posteriores hace falta volver a guardar el plan cuando entren en esa ventana o acordar otra forma de programación.
- **Recordatorios por email:** en pausa porque se eligió Slack.
- **Conexión directa con Fathom:** no se eligió; se usa subir o pegar la transcripción exportada.
- **Integración directa con Google Calendar:** no forma parte de lo construido; requiere aprobación de IT. Hoy se descarga un archivo de calendario.

**Recomendación:** primero publicar y completar el piloto con Matías; después priorizar la guía de People Review, la carga masiva y la consulta del historial. Resolver la protección de contraseñas en paralelo, sin reactivar lo que quedó en pausa.
