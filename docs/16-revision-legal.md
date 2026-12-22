# 16 — Revisión legal de los textos del sitio

_22 de diciembre de 2026. Revisión preparatoria, no asesoría legal: Claude no es
abogado. El objetivo es que el abogado llegue a una lista corta y concreta en vez
de leer todo desde cero._

Fuentes verificadas: Ley 19.496 (consumidor, con las modificaciones de la
**Ley 21.398 "Pro Consumidor"**) y **Ley 21.719** de protección de datos
personales, **vigente desde el 1 de diciembre de 2026**.

---

## Lo primero: el contexto cambió hace tres semanas

**La Ley 21.719 entró en vigencia el 1 de diciembre de 2026.** La tienda no va a
lanzar bajo el régimen antiguo de la Ley 19.628, sino bajo el nuevo, que es
mucho más exigente y tiene multas de hasta 20.000 UTM.

Hay un alivio para empresas pequeñas: durante los **primeros 12 meses** de
vigencia, la Agencia puede sancionar a las pymes con **amonestación escrita en
vez de multa** —aunque queda anotada en un registro público—. Eso da margen,
pero no exime.

La buena noticia es que la política de privacidad actual está **sorprendentemente
bien alineada** con la ley nueva: ya distingue bases de licitud, separa el
consentimiento de marketing del de los términos, declara plazos de conservación y
reconoce las transferencias internacionales. Falta poco.

---

## HALLAZGO CRÍTICO — Términos, sección 7

El texto actual dice:

> "...tienes derecho a poner término unilateralmente al contrato dentro del plazo
> de 10 días contados desde la recepción del producto, **siempre que no hayamos
> dispuesto expresamente lo contrario**."

**Esa última frase refleja la ley anterior a 2021 y hoy es incorrecta.**

Desde la Ley 21.398, un vendedor **ya no puede excluir el derecho a retracto en la
venta de productos con solo declararlo**. Solo aplican las excepciones legales
—bienes que no se pueden devolver, que se deterioran o vencen rápido, hechos a
medida del cliente, o de uso personal—, y ninguna de ellas cubre un tablero de
ajedrez.

Mantener la frase es doblemente malo: es jurídicamente falso, y se lee como una
reserva de un derecho que el proveedor no tiene, lo que puede calificarse como
cláusula abusiva.

**Corrección sugerida:** eliminar la condición y afirmar el derecho de forma
limpia. Algo como: *"Tratándose de una compra por medios electrónicos, tienes
derecho a poner término unilateralmente al contrato dentro de los 10 días
contados desde la recepción del producto."*

---

## HALLAZGO CRÍTICO — El correo de confirmación no está configurado

Esto no es un problema de redacción, es un problema técnico con consecuencia
legal directa.

El **artículo 12 A** exige enviar al consumidor una confirmación escrita del
contrato. **Si no se envía, el plazo de retracto deja de ser 10 días y pasa a ser
90.**

Hoy `RESEND_API_KEY` está vacía: el sitio no envía ningún correo. Si se publica
así y alguien compra, cada venta queda con tres meses de retracto en vez de diez
días.

**Acción:** configurar Resend **antes** de aceptar el primer pago real. No es
opcional ni cosmético.

---

## Términos — lo que falta

### 1. Identificación del vendedor (sección 1)

Hoy dice solo "La Casa del Estratega, tienda dedicada a la venta de artículos de
ajedrez en Santiago de Chile". Falta la identificación formal: **razón social o
nombre completo del titular, RUT y domicilio**.

Es lo que permite al consumidor saber a quién le está comprando y contra quién
reclamar. Además es señal de confianza: una tienda que publica su RUT se ve
distinta de una que no.

*Para el abogado: confirmar el nivel de detalle exigible para una persona natural
con giro versus una sociedad.*

### 2. Artículo 32 — información previa a la compra

La norma exige informar, antes de pagar: los pasos del proceso de compra, **si el
contrato queda archivado y accesible** para el consumidor, y **cómo corregir
errores de datos antes de confirmar**. Los términos no lo dicen hoy.

### 3. La ventana de 3 días (sección 8)

El texto ofrece cambio sin costo si se avisa "dentro de los primeros 3 días". Está
salvado por el "sin perjuicio de lo anterior" que menciona la garantía legal de 6
meses, pero la redacción puede confundir al consumidor y hacerle creer que pierde
sus derechos al cuarto día.

**Sugerencia:** presentar los 3 días explícitamente como una **cortesía adicional
y voluntaria**, no como un requisito, dejando primero la garantía legal.

### 4. Verificado y correcto

- Garantía legal de **6 meses**: correcto (Ley 21.398).
- Que el consumidor elija entre reparación, reposición o devolución: correcto, ya
  no existe el "triple llamado".
- Precios finales con IVA, en pesos: correcto (art. 30).
- Devolución del dinero en 10 días: **más favorable que la ley**, que permite
  hasta 45. Se puede mantener, pero es una obligación autoimpuesta: conviene que
  Felipe sepa que se está comprometiendo a más de lo exigido.
- Retiro sin costo dentro de la zona de cobertura: más favorable que la ley.

---

## Privacidad — lo que falta para la Ley 21.719

### 1. Faltan dos derechos (sección 10)

La política lista acceso, rectificación, eliminación y oposición. La ley nueva
agrega **portabilidad** y **bloqueo**. Hay que incorporarlos.

### 2. Falta el plazo de respuesta

Hoy dice "te responderemos a la brevedad". La ley fija **30 días corridos**,
prorrogables una vez por otros 30, y **2 días hábiles** para el bloqueo temporal.
Conviene decirlo: es un compromiso verificable y protege en caso de reclamo.

### 3. Transferencias internacionales (sección 6)

La política reconoce que hay proveedores fuera de Chile, pero no dice **con qué
garantía** se hace esa transferencia. La ley exige un país con nivel adecuado,
cláusulas contractuales u otra garantía. Hay que nombrarla.

### 4. Notificación de brechas (sección 9)

Dice que se le avisará al afectado. La ley exige **avisar también a la Agencia de
Protección de Datos**, sin dilaciones indebidas, y **llevar un registro** de esas
comunicaciones.

### 5. Menores (sección 11)

La ley fija el umbral de consentimiento parental en **14 años**, no en la mayoría
de edad. Conviene usar esa cifra.

### 6. Fuera del sitio: contratos con encargados

La ley exige contrato con contenido mínimo con cada proveedor que trate datos por
encargo: **Flow, Supabase, Vercel y Resend**. Los cuatro publican un DPA estándar
(Data Processing Addendum). Hay que aceptarlos o firmarlos y guardar copia. Es
trámite, no negociación, pero si la Agencia pregunta hay que poder mostrarlos.

### 7. Pendiente que dejó Claude Code

En privacidad se quitó la frase sobre el rol del procesador de pagos porque
estaba escrita sobre Mercado Pago. Hay que reponerla referida a Flow, y agregar
su **razón social**, que no está confirmada.

---

## Resumen para el abogado

| # | Qué | Urgencia |
|---|---|---|
| 1 | Quitar la condición de exclusión del retracto (Términos §7) | **Bloquea el lanzamiento** |
| 2 | Configurar el correo de confirmación, o el retracto pasa a 90 días | **Bloquea el lanzamiento** |
| 3 | Agregar razón social, RUT y domicilio (Términos §1) | Alta |
| 4 | Agregar portabilidad y bloqueo, y el plazo de 30 días (Privacidad §10) | Alta |
| 5 | Información del art. 32 antes de pagar | Media |
| 6 | Garantía de las transferencias internacionales (Privacidad §6) | Media |
| 7 | Aviso de brechas a la Agencia y su registro (Privacidad §9) | Media |
| 8 | Umbral de 14 años para menores (Privacidad §11) | Baja |
| 9 | Replantear los 3 días como cortesía (Términos §8) | Baja |
| 10 | Firmar los DPA de Flow, Supabase, Vercel y Resend | Trámite |
