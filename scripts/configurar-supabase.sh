#!/usr/bin/env bash
# Escribe las credenciales de Supabase en .env.local sin tocar nada más.
# La clave se pide de forma oculta: no aparece en pantalla ni queda en el
# historial del terminal.
set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -f .env.local ]; then
  echo "No encuentro .env.local. ¿Estás en Landing-LCDE?" >&2
  exit 1
fi

URL="https://vmksqgwpbzbtvgafvzgc.supabase.co"

printf 'Pega la secret key de Supabase (sb_secret_...) y aprieta Enter.\n'
printf 'No se va a ver mientras escribes, es normal: '
read -r -s KEY
printf '\n'

case "$KEY" in
  sb_secret_*|eyJ*) ;;
  "") echo "No pegaste nada. Cancelado." >&2; exit 1 ;;
  *)  echo "Eso no parece una secret key (debería empezar con sb_secret_). Cancelado." >&2; exit 1 ;;
esac

cp .env.local ".env.local.respaldo-$(date +%Y%m%d-%H%M%S)"

URL="$URL" KEY="$KEY" python3 - <<'PY'
import os, re, pathlib

ruta = pathlib.Path('.env.local')
texto = ruta.read_text()

for var, valor in (('NEXT_PUBLIC_SUPABASE_URL', os.environ['URL']),
                   ('SUPABASE_SERVICE_ROLE_KEY', os.environ['KEY'])):
    patron = re.compile(rf'^{var}=.*$', re.MULTILINE)
    if patron.search(texto):
        texto = patron.sub(lambda _: f'{var}={valor}', texto)
    else:
        texto = texto.rstrip('\n') + f'\n{var}={valor}\n'

ruta.write_text(texto)
PY

unset KEY

echo
echo "Listo. .env.local quedó así (valores ocultos):"
sed 's/=.*/=<definido>/' .env.local
echo
echo "Se guardó un respaldo del archivo anterior por si acaso."
