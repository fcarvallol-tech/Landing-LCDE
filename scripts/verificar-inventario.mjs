/**
 * Verificación de la base: inventario por componentes (docs/14 §Verificación,
 * migración 006) y columnas de pago genéricas (migración 007).
 *
 * Corre las migraciones contra un Postgres DESECHABLE y prueba los 4 casos del
 * doc, más idempotencia, permisos y una ráfaga de webhooks en paralelo. El
 * resultado de la última corrida está en docs/09-verificacion.md.
 *
 * ⚠ NUNCA contra Supabase de producción: borra y crea la base `lcde_verificacion`.
 *
 * Cómo correrlo (Postgres 15+ local, cualquiera sirve):
 *   npm i --no-save pg
 *   PG_URL=postgres://postgres:postgres@localhost:5432/postgres \
 *     node scripts/verificar-inventario.mjs
 *
 * Para simular la base que ya está en producción usa las migraciones 001-004
 * tal como estaban en el commit c4de643, antes de este cambio.
 */
import pg from 'pg'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const REPO = process.env.LCDE_REPO ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIG = path.join(REPO, 'supabase/migrations')
const { evaluarCarrito } = await import(path.join(REPO, 'src/lib/inventario.ts'))

const PG_URL = process.env.PG_URL
if (!PG_URL) { console.error('Falta PG_URL (un Postgres desechable, nunca producción).'); process.exit(2) }
const BASE = 'lcde_verificacion'
const admin = new pg.Client({ connectionString: PG_URL })
await admin.connect()
await admin.query(`drop database if exists ${BASE}`)
await admin.query(`create database ${BASE}`)
await admin.end()
const urlBase = new URL(PG_URL); urlBase.pathname = '/' + BASE
const nueva = async () => { const c = new pg.Client({ connectionString: urlBase.toString() }); await c.connect(); return c }
const db = await nueva()
const q = async (sql, p) => (await db.query(sql, p)).rows
let fallas = 0
const ok = (cond, txt) => { console.log(`${cond ? '  ✔' : '  ✘'} ${txt}`); if (!cond) fallas++ }

// Roles y privilegios por defecto como en Supabase.
await db.query(`
  do $$ begin
    if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
    if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
  end $$;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`)

const archivos = fs.readdirSync(MIG).filter(f => f.endsWith('.sql')).sort()
const correr = async (lista, etiqueta) => {
  for (const f of lista) {
    try { await db.query(fs.readFileSync(path.join(MIG, f), 'utf8')) }
    catch (e) { ok(false, `${etiqueta}: ${f} falló: ${e.message}`); return false }
  }
  return true
}

console.log('\n── Migraciones')
console.log('  archivos:', archivos.join(', '))
// Simular la base de producción: 001-004 tal como están en git (HEAD, con stock
// por producto y el seed viejo) + 005 tal como lo dejó la ronda anterior.
const VIEJAS = fs.mkdtempSync(path.join(os.tmpdir(), 'lcde-viejas-'))
for (const f of ['001_esquema', '002_funciones', '003_seed', '004_campana']) {
  fs.writeFileSync(path.join(VIEJAS, `${f}.sql`),
    execFileSync('git', ['show', `c4de643:supabase/migrations/${f}.sql`], { cwd: REPO }))
}
const correrDe = async (dir, lista, etiqueta) => {
  for (const f of lista) {
    try { await db.query(fs.readFileSync(path.join(dir, f), 'utf8')) }
    catch (e) { ok(false, `${etiqueta}: ${f} falló: ${e.message}`); return false }
  }
  return true
}
const v005 = `revoke execute on function public.descontar_stock(text, integer) from public, anon, authenticated;
revoke execute on function public.confirmar_pago(uuid, text, integer) from public, anon, authenticated;
revoke execute on function public.devolver_stock(uuid) from public, anon, authenticated;
grant execute on function public.descontar_stock(text, integer) to service_role;
grant execute on function public.confirmar_pago(uuid, text, integer) to service_role;
grant execute on function public.devolver_stock(uuid) to service_role;`
ok(await correrDe(VIEJAS, fs.readdirSync(VIEJAS).sort(), 'base vieja') && (await db.query(v005), true), 'Base "como producción": 001-005 de la versión anterior')
ok((await q(`select count(*)::int n from productos where stock > 0`))[0].n === 5, 'Esa base tiene 5 productos con stock propio (modelo viejo)')
// Pedidos históricos con ids de Mercado Pago, para ver que 007 los conserva.
const historicos = await q(`insert into pedidos (nombre,email,telefono,comuna,direccion,subtotal,costo_envio,total,acepta_terminos,estado,mp_preference_id,mp_payment_id)
  values ('Antiguo 1','a@ejemplo.cl','+56900000001','Providencia','Calle 1',29990,0,29990,true,'pagado','pref-111','1111111111'),
         ('Antiguo 2','b@ejemplo.cl','+56900000002','Las Condes','Calle 2',15990,3990,19980,true,'pendiente','pref-222',null),
         ('Antiguo 3','c@ejemplo.cl','+56900000003','Vitacura','Calle 3',15990,3990,19980,true,'pendiente',null,null)
  returning id, mp_preference_id, mp_payment_id`)
ok(await correr(['006_inventario_componentes.sql'], '006'), '006 corre sobre la base existente')
ok(await correr(['006_inventario_componentes.sql'], '006 bis'), '006 se puede volver a correr (idempotente)')
ok(await correr(['007_pasarela_generica.sql'], '007'), '007 corre sobre la base existente')
ok(await correr(['007_pasarela_generica.sql'], '007 bis'), '007 se puede volver a correr (idempotente)')
ok(await correr(['006_inventario_componentes.sql'], '006 después de 007'), '006 se puede volver a correr después de 007')
ok(await correr(['005_permisos_funciones.sql'], '005 después de 007'), '005 se puede volver a correr después de 007')
await q(`update componentes set stock = 7 where id = 'bolso'`)
ok(await correr(archivos, 'cadena completa'), 'La cadena completa 001→006 se puede volver a correr encima')
ok((await q(`select stock from componentes where id='bolso'`))[0].stock === 7, 'Volver a correr NO pisa el stock que Felipe ajustó (bolso sigue en 7)')

console.log('\n── Migración 007: columnas de pago sin el nombre de la pasarela')
const columnas = (await q(`select column_name from information_schema.columns where table_name='pedidos'`)).map(c => c.column_name)
ok(!columnas.some(c => c.startsWith('mp_')), `pedidos ya no tiene columnas mp_* (${columnas.filter(c => /pago|cobro|pasarela/.test(c)).join(', ')})`)
const migrados = await q(`select id, pasarela, cobro_id, pago_id from pedidos where id = any($1) order by nombre`, [historicos.map(h => h.id)])
console.log('   ', JSON.stringify(migrados.map(({ id, ...resto }) => resto)))
ok(historicos.every(h => { const d = migrados.find(x => x.id === h.id); return d.cobro_id === h.mp_preference_id && d.pago_id === h.mp_payment_id }),
   'Los ids de los pedidos históricos se conservaron tal cual')
ok(migrados[0].pasarela === 'mercadopago' && migrados[1].pasarela === 'mercadopago' && migrados[2].pasarela === null,
   'pasarela = mercadopago donde había algo de MP; null en el pedido que nunca llegó a la pasarela')
const indices = (await q(`select indexname, indexdef from pg_indexes where tablename='pedidos'`))
ok(indices.some(i => i.indexname === 'pedidos_pago_unico' && i.indexdef.includes('(pasarela, pago_id)')) && !indices.some(i => i.indexname === 'pedidos_mp_payment_id_unico'),
   'Índice único por (pasarela, pago_id); el de mp_payment_id ya no está')
ok((await q(`select to_regprocedure('public.confirmar_pago(uuid, text, integer)') r`))[0].r === null &&
   (await q(`select to_regprocedure('public.confirmar_pago(uuid, text, text, integer)') r`))[0].r !== null,
   'Solo existe confirmar_pago(uuid, text, text, integer)')
let sinPasarela
try { await q(`update pedidos set pasarela = null where id = $1`, [migrados[0].id]); sinPasarela = 'aceptado' } catch (e) { sinPasarela = e.message }
ok(sinPasarela.includes('pedidos_pago_con_pasarela'), `Un pago_id sin pasarela se rechaza (${sinPasarela})`)

console.log('\n── Esquema y seguridad')
const tablas = await q(`select c.relname, c.relrowsecurity rls,
  (select count(*)::int from pg_policies p where p.schemaname='public' and p.tablename=c.relname) politicas
  from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' order by 1`)
for (const t of tablas) ok(t.rls && t.politicas === 0, `${t.relname}: RLS activo, ${t.politicas} políticas`)
ok((await q(`select count(*)::int n from information_schema.columns where table_name='productos' and column_name='stock'`))[0].n === 0, 'productos.stock ya no existe')
ok((await q(`select to_regprocedure('public.descontar_stock(text, integer)') r`))[0].r === null, 'descontar_stock(text, integer) eliminada')
ok((await q(`select count(*)::int n from producto_componentes`))[0].n === 9, '9 filas de receta')
const vista = await q(`select reloptions from pg_class where relname='v_disponibilidad'`)
ok(String(vista[0].reloptions).includes('security_invoker=true'), 'v_disponibilidad es security_invoker')
for (const f of ['descontar_pedido(uuid)', 'devolver_stock(uuid)', 'confirmar_pago(uuid, text, text, integer)']) {
  const r = await q(`select p.prosecdef def, p.proacl::text acl from pg_proc p where p.oid = to_regprocedure('public.${f}')`)
  const acl = r[0].acl
  ok(!r[0].def && acl.includes('service_role=X') && !/(^|[{,])=X/.test(acl) && !acl.includes('anon=') && !acl.includes('authenticated='),
     `${f}: security invoker, ejecuta solo service_role (${acl})`)
}
for (const rol of ['anon', 'authenticated']) {
  for (const obj of ['componentes', 'producto_componentes', 'v_disponibilidad']) {
    await q('begin'); await q(`set local role ${rol}`)
    let resultado
    try { const filas = await q(`select * from ${obj}`); resultado = `${filas.length} filas` } catch (e) { resultado = `error: ${e.message}` }
    await q('rollback')
    ok(resultado.startsWith('error') || resultado === '0 filas', `${rol} lee ${obj} → ${resultado}`)
  }
  await q('begin'); await q(`set local role ${rol}`)
  let r; try { await q(`select descontar_pedido(gen_random_uuid())`); r = 'se ejecutó' } catch (e) { r = `error: ${e.message}` }
  await q('rollback')
  ok(r.includes('permission denied'), `${rol} llama descontar_pedido → ${r}`)
}
await q('begin'); await q(`set local role service_role`)
const comoService = await q(`select * from v_disponibilidad`)
await q('rollback')
ok(comoService.length === 5, `service_role lee v_disponibilidad → ${comoService.length} filas`)

// ── utilidades
const fijar = (j, b, r) => q(`update componentes set stock = case id when 'juego' then $1::int when 'bolso' then $2::int when 'reloj' then $3::int end`, [j, b, r])
const stock = async () => Object.fromEntries((await q(`select id, stock from componentes`)).map(f => [f.id, f.stock]))
const disp = async () => Object.fromEntries((await q(`select id, disponible from v_disponibilidad`)).map(f => [f.id, f.disponible]))
const PRECIO = { tradicional: 15990, cm: 29990, im: 39990, gm: 49990, reloj: 24990 }
const crearPedido = async (items) => {
  const total = items.reduce((a, [id, n]) => a + PRECIO[id] * n, 0)
  const [{ id }] = await q(`insert into pedidos (nombre,email,telefono,comuna,direccion,subtotal,costo_envio,total,acepta_terminos)
    values ('Prueba','p@ejemplo.cl','+56900000000','Providencia','Calle 1',$1,0,$1,true) returning id`, [total])
  for (const [pid, n] of items) await q(`insert into pedido_items (pedido_id, producto_id, nombre, precio_unit, cantidad) values ($1,$2,$2,$3,$4)`, [id, pid, PRECIO[pid], n])
  return { id, total }
}
const carritoServidor = async (items) => {
  // Mismas tres lecturas que verificarDisponibilidad() en src/lib/datos.ts.
  const ids = [...new Set(items.map(i => i.id))]
  const productos = await q(`select id, activo from productos where id = any($1)`, [ids])
  const recetas = await q(`select producto_id, componente_id, cantidad from producto_componentes where producto_id = any($1)`, [ids])
  const comps = await q(`select id, stock from componentes`)
  return evaluarCarrito(items, recetas, Object.fromEntries(comps.map(c => [c.id, c.stock])),
    new Set(productos.filter(p => p.activo !== false).map(p => p.id)))
}

console.log('\n── Caso 1: v_disponibilidad con juego=3, bolso=0, reloj=5')
await fijar(3, 0, 5)
const d1 = await disp()
console.log('  ', JSON.stringify(d1))
ok(JSON.stringify(d1) === JSON.stringify({ cm: 0, gm: 0, im: 3, reloj: 5, tradicional: 3 }) ||
   (d1.tradicional === 3 && d1.cm === 0 && d1.im === 3 && d1.gm === 0 && d1.reloj === 5),
   'tradicional 3, cm 0, im 3, gm 0, reloj 5')

console.log('\n── Caso 2: carrito 1 Portátil + 1 Desafío con juego=1')
await fijar(1, 5, 5)
const d2 = await disp()
const viejo = [['cm', 1], ['im', 1]].every(([id, n]) => d2[id] >= n)
console.log(`   disponibilidad por producto: cm ${d2.cm}, im ${d2.im} → validación línea por línea ${viejo ? 'lo DEJARÍA PASAR' : 'lo rechaza'}`)
const ev = await carritoServidor([{ id: 'cm', cantidad: 1 }, { id: 'im', cantidad: 1 }])
console.log('   evaluarCarrito →', JSON.stringify(ev))
ok(!ev.ok && ev.componentes.length === 1 && ev.componentes[0].id === 'juego' && ev.componentes[0].necesita === 2 && ev.componentes[0].hay === 1,
   'Rechazado: necesita 2 juegos, hay 1')
const ev2 = await carritoServidor([{ id: 'cm', cantidad: 1 }, { id: 'reloj', cantidad: 1 }])
ok(ev2.ok, 'Control: 1 Portátil + 1 reloj con juego=1 sí pasa')
const ev3 = await carritoServidor([{ id: 'gm', cantidad: 2 }, { id: 'reloj', cantidad: 4 }])
ok(!ev3.ok && ev3.componentes.map(c => `${c.id}:${c.necesita}/${c.hay}`).join() === 'juego:2/1,reloj:6/5',
   `2 Completo + 4 relojes con juego=1, reloj=5 → faltan ${ev3.componentes.map(c => `${c.id} ${c.necesita}/${c.hay}`).join(', ')}`)
await q(`update productos set activo=false where id='tradicional'`)
const ev4 = await carritoServidor([{ id: 'tradicional', cantidad: 1 }])
ok(!ev4.ok && ev4.noDisponibles.includes('tradicional'), 'Producto desactivado → rechazado')
await q(`update productos set activo=true where id='tradicional'`)
// Y si igual llegara a pagarse (p. ej. el stock cambió después del checkout):
const p2 = await crearPedido([['cm', 1], ['im', 1]])
const r2 = (await q(`select confirmar_pago($1, 'mercadopago', 'pago-caso2', $2) r`, [p2.id, p2.total]))[0].r
const s2 = await stock()
const n2 = (await q(`select estado, notas_internas from pedidos where id=$1`, [p2.id]))[0]
ok(r2 === 'pagado_sin_stock' && s2.juego === 1 && s2.bolso === 5 && s2.reloj === 5,
   `confirmar_pago del mismo carrito → ${r2}; stock intacto ${JSON.stringify(s2)}`)
console.log('   nota interna:', n2.notas_internas)

console.log('\n── Caso 3: dos descontar_pedido simultáneos sobre el último juego')
await fijar(1, 5, 5)
const pa = await crearPedido([['tradicional', 1]]), pb = await crearPedido([['im', 1]])
const c1 = await nueva(), c2 = await nueva()
await c1.query('begin'); await c2.query('begin')
await c1.query('select descontar_pedido($1)', [pa.id])           // toma el bloqueo del juego
let c2termino = false
const promesa2 = c2.query('select descontar_pedido($1)', [pb.id]).then(() => 'descontó', e => `falló: ${e.message} (${e.detail})`).finally(() => { c2termino = true })
await new Promise(r => setTimeout(r, 300))
ok(!c2termino, 'La segunda llamada queda esperando el bloqueo de la primera')
await c1.query('commit')
const res2 = await promesa2
await c2.query('rollback')
console.log('   segunda llamada:', res2)
const s3 = await stock()
ok(res2.startsWith('falló: sin_stock') && s3.juego === 0 && s3.reloj === 5,
   `Una descuenta, la otra falla limpio con sin_stock; stock ${JSON.stringify(s3)}, nada negativo`)

// Ráfaga: muchos webhooks de verdad en paralelo, con carritos cruzados.
const RONDAS = 30
let deadlocks = 0, negativos = 0, conservado = 0
for (let ronda = 0; ronda < RONDAS; ronda++) {
  await fijar(3, 2, 3)
  const mezclas = [[['gm', 1]], [['cm', 1], ['reloj', 1]], [['im', 1]], [['reloj', 2]], [['tradicional', 1], ['gm', 1]], [['cm', 2]]]
  const pedidos = []
  for (const m of mezclas) pedidos.push({ ...(await crearPedido(m)), m })
  const conexiones = await Promise.all(pedidos.map(() => nueva()))
  const resultados = await Promise.all(pedidos.map((p, i) =>
    conexiones[i].query(`select confirmar_pago($1, 'mercadopago', $2, $3) r`, [p.id, `rafaga-${ronda}-${i}`, p.total]).then(x => x.rows[0].r, e => { if (e.code === '40P01') deadlocks++; return 'error:' + e.code })))
  await Promise.all(conexiones.map(c => c.end()))
  const s = await stock()
  if (Object.values(s).some(v => v < 0)) negativos++
  const receta = { tradicional: { juego: 1 }, cm: { juego: 1, bolso: 1 }, im: { juego: 1, reloj: 1 }, gm: { juego: 1, bolso: 1, reloj: 1 }, reloj: { reloj: 1 } }
  const esperado = { juego: 3, bolso: 2, reloj: 3 }
  pedidos.forEach((p, i) => { if (resultados[i] === 'pagado') for (const [pid, n] of p.m) for (const [c, k] of Object.entries(receta[pid])) esperado[c] -= n * k })
  if (JSON.stringify(esperado) === JSON.stringify({ juego: s.juego, bolso: s.bolso, reloj: s.reloj })) conservado++
}
ok(deadlocks === 0, `${RONDAS} rondas de 6 confirmar_pago en paralelo: ${deadlocks} deadlocks`)
ok(negativos === 0, `Stock negativo en ${negativos} de ${RONDAS} rondas`)
ok(conservado === RONDAS, `Stock final = inicial − lo de los pedidos pagados en ${conservado} de ${RONDAS} rondas`)

console.log('\n── Caso 4: devolver_stock restaura los tres componentes')
await fijar(9, 6, 8)
const antes = await stock()
const p4 = await crearPedido([['gm', 2], ['tradicional', 1], ['reloj', 1]])
const r4 = (await q(`select confirmar_pago($1, 'mercadopago', 'pago-caso4', $2) r`, [p4.id, p4.total]))[0].r
const durante = await stock()
await q(`select devolver_stock($1)`, [p4.id])
const despues = await stock()
console.log(`   antes ${JSON.stringify(antes)} → pagado (${r4}) ${JSON.stringify(durante)} → devuelto ${JSON.stringify(despues)}`)
ok(r4 === 'pagado' && durante.juego === 6 && durante.bolso === 4 && durante.reloj === 5, 'El pago descontó 3 juegos, 2 bolsos y 3 relojes')
ok(JSON.stringify(antes) === JSON.stringify(despues), 'devolver_stock dejó los tres componentes en sus valores previos')
ok((await q(`select confirmar_pago($1, 'mercadopago', 'pago-caso4', $2) r`, [p4.id, p4.total]))[0].r === 'ya_procesado' &&
   JSON.stringify(await stock()) === JSON.stringify(despues), 'Webhook repetido → ya_procesado, sin segundo descuento')

console.log('\n── Idempotencia por (pasarela, pago_id)')
await fijar(10, 10, 10)
const pa1 = await crearPedido([['tradicional', 1]]), pa2 = await crearPedido([['tradicional', 1]]), pa3 = await crearPedido([['tradicional', 1]])
const rMismo = (await q(`select confirmar_pago($1, 'mercadopago', '999', $2) r`, [pa1.id, pa1.total]))[0].r
const rMismoBis = (await q(`select confirmar_pago($1, 'mercadopago', '999', $2) r`, [pa1.id, pa1.total]))[0].r
const rOtroPedido = (await q(`select confirmar_pago($1, 'mercadopago', '999', $2) r`, [pa2.id, pa2.total]))[0].r
const rOtraPasarela = (await q(`select confirmar_pago($1, 'otra', '999', $2) r`, [pa3.id, pa3.total]))[0].r
ok(rMismo === 'pagado' && rMismoBis === 'ya_procesado', `Mismo pago dos veces → ${rMismo}, ${rMismoBis}`)
ok(rOtroPedido === 'pago_de_otro_pedido', `El mismo pago de la misma pasarela en otro pedido → ${rOtroPedido}`)
ok(rOtraPasarela === 'pagado', `El mismo número de pago en OTRA pasarela no choca → ${rOtraPasarela}`)
ok((await stock()).juego === 8, 'Se descontaron 2 juegos (pa1 y pa3), no 3 ni 4')
let nulo
try { await q(`select confirmar_pago($1, null, '1', 1)`, [pa2.id]); nulo = 'aceptado' } catch (e) { nulo = `${e.code} ${e.message}` }
ok(nulo.startsWith('22004'), `Sin pasarela → error, no "pagado_sin_stock" (${nulo})`)
ok((await q(`select estado from pedidos where id=$1`, [pa2.id]))[0].estado === 'pendiente', 'Y el pedido sigue pendiente')

await db.end()
fs.rmSync(VIEJAS, { recursive: true, force: true })
console.log(fallas === 0 ? '\nTODO OK' : `\n${fallas} FALLAS`)
process.exit(fallas ? 1 : 0)
