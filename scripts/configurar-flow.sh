#!/usr/bin/env bash
# Escribe las credenciales de Flow en .env.local sin que pasen por pantalla
# ni queden en el historial del terminal.
#
# Las saca de: dashboard.flow.cl > Integraciones > API.
set -eu

cd "$(dirname "$0")/.."
[ -f .env.local ] || { echo "No encuentro .env.local. ¿Estás en Landing-LCDE?" >&2; exit 1; }

printf 'Pega la API Key de Flow y aprieta Enter (no se va a ver): '
read -r -s FLOW_API_KEY; printf '\n'
printf 'Pega la Secret Key de Flow y aprieta Enter (no se va a ver): '
read -r -s FLOW_SECRET_KEY; printf '\n'

[ -n "$FLOW_API_KEY" ] && [ -n "$FLOW_SECRET_KEY" ] || {
  echo "Falta una de las dos. Cancelado, no se tocó nada." >&2; exit 1; }

cp .env.local ".env.local.respaldo-$(date +%Y%m%d-%H%M%S)"

FLOW_API_KEY="$FLOW_API_KEY" FLOW_SECRET_KEY="$FLOW_SECRET_KEY" python3 - <<'PY'
import os, pathlib, re

ruta = pathlib.Path('.env.local')
texto = ruta.read_text()

valores = {
    'FLOW_API_KEY': os.environ['FLOW_API_KEY'],
    'FLOW_SECRET_KEY': os.environ['FLOW_SECRET_KEY'],
    # sandbox mientras probamos; se cambia a 'produccion' para cobrar de verdad
    'FLOW_ENTORNO': 'sandbox',
}

for var, valor in valores.items():
    patron = re.compile(rf'^{var}=.*$', re.MULTILINE)
    linea = f'{var}={valor}'
    texto = patron.sub(lambda _: linea, texto) if patron.search(texto) \
            else texto.rstrip('\n') + f'\n{linea}\n'

ruta.write_text(texto)
PY

unset FLOW_API_KEY FLOW_SECRET_KEY

echo
echo "Listo. Quedaron escritas FLOW_API_KEY, FLOW_SECRET_KEY y FLOW_ENTORNO=sandbox."
echo "Variables en .env.local (valores ocultos):"
sed 's/=.*/=<definido>/' .env.local
