#!/usr/bin/env bash
# Genera ADMIN_PASSWORD y ADMIN_SESSION_SECRET de verdad y los deja
# en .env.local. La contraseña se muestra UNA vez, para guardarla.
set -eu

cd "$(dirname "$0")/.."
[ -f .env.local ] || { echo "No encuentro .env.local. ¿Estás en Landing-LCDE?" >&2; exit 1; }

cp .env.local ".env.local.respaldo-$(date +%Y%m%d-%H%M%S)"

# Todo en python3: sin tuberías, sin SIGPIPE, y `secrets` es el
# generador criptográfico de la biblioteca estándar.
python3 - <<'PY'
import pathlib, re, secrets

# Sin O/0, l/1/I: son las que se copian mal a mano.
ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
password = ''.join(secrets.choice(ALFABETO) for _ in range(24))
secreto = secrets.token_urlsafe(48)

ruta = pathlib.Path('.env.local')
texto = ruta.read_text()
for var, valor in (('ADMIN_PASSWORD', password),
                   ('ADMIN_SESSION_SECRET', secreto)):
    patron = re.compile(rf'^{var}=.*$', re.MULTILINE)
    linea = f'{var}={valor}'
    texto = patron.sub(lambda _: linea, texto) if patron.search(texto) \
            else texto.rstrip('\n') + f'\n{linea}\n'
ruta.write_text(texto)

print()
print('─' * 56)
print('  Tu contraseña del panel /admin:')
print()
print(f'      {password}')
print()
print('  Guárdala AHORA en tu gestor de contraseñas.')
print('  No se vuelve a mostrar. Si la pierdes, corre este')
print('  script de nuevo y se genera otra.')
print('─' * 56)
print()
print('El secreto de sesión también quedó escrito. Ese no lo')
print('necesitas conocer: lo usa el servidor para firmar la')
print('cookie y nada más.')
PY
