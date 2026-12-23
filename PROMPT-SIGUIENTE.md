Lee docs/16-revision-legal.md y docs/17-revision-conversion.md antes de empezar.

Implementa solo lo que NO requiere una decisión de Felipe. Lo de Navidad y las
fotos quedan fuera: dependen de él.

1. TÉRMINOS §7 — defecto legal. Quita la condición "siempre que no hayamos
   dispuesto expresamente lo contrario" del derecho a retracto. Desde la Ley
   21.398 el vendedor NO puede excluir el retracto en venta de productos, así que
   esa frase es incorrecta y se lee como cláusula abusiva. Deja la afirmación
   limpia del derecho de 10 días.

2. TÉRMINOS §8 — presenta los 3 días de cambio sin costo como una cortesía
   adicional y voluntaria, después de la garantía legal de 6 meses, no antes ni
   como condición. Hoy la redacción puede hacer creer que al cuarto día se pierden
   los derechos.

3. PRIVACIDAD §10 — agrega los derechos de PORTABILIDAD y BLOQUEO, que exige la
   Ley 21.719 (vigente desde el 1 de diciembre de 2026). Reemplaza "te
   responderemos a la brevedad" por el plazo legal: 30 días corridos,
   prorrogables una vez por otros 30, y 2 días hábiles para el bloqueo temporal.

4. PRIVACIDAD §6 — en transferencias internacionales, nombra la garantía bajo la
   cual se hacen (cláusulas contractuales de los proveedores), no solo que ocurren.

5. PRIVACIDAD §9 — el aviso de brechas debe mencionar que también se notifica a
   la Agencia de Protección de Datos, sin dilaciones indebidas.

6. PRIVACIDAD §11 — usa el umbral de 14 años, que es el que fija la ley para el
   consentimiento parental, en vez de "menores de edad" en general.

7. SUGERENCIA DE DESPACHO GRATIS — el argumento está mal, no la lógica. Hoy en el
   Pack Portátil dice "Te faltan $10.000 para el despacho gratis. Súmale el reloj
   y te llevas el despacho gratis — + $24.990": pide gastar $24.990 para ahorrar
   $3.990.
   - Lidera con el producto, no con el ahorro.
   - Si lo que falta para el despacho gratis es MAYOR que el costo del despacho,
     no menciones el despacho gratis: vende el complemento por lo que es.
   - Mantén intacta la lógica de qué producto sugerir (src/lib/sugerencia.ts).

8. IMAGEN DE COMPARTIR (OG) — hoy /og sirve una imagen sin texto, sin logo y sin
   precio: solo el tablero. Es lo que se ve al compartir el link por WhatsApp,
   que va a ser el canal principal de venta esta semana. Revisa por qué la ruta
   dinámica no está sirviendo el contenido con texto y haz que la imagen incluya
   el nombre de la tienda, el precio desde y la zona de entrega.

No toques precios, comunas, inventario por componentes ni la integración de Flow.
Haz commit al terminar, sin push.
