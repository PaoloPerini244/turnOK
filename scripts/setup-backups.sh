#!/usr/bin/env bash
# Prepara los backups cifrados en Cloudflare R2 (🚀 Deploy › Backups). Se corre una vez desde la
# raíz del repo, con R2 activado en Cloudflare, wrangler, gh y age (brew install age) listos.
# Se puede repetir: no cambia la clave de age ni las reglas ya creadas.
#
# 1. Crea el bucket con bloqueo de 14 días (nadie puede borrar ni pisar un backup, ni con la
#    credencial del nocturno) y vencimiento a los 15 días.
# 2. Genera la clave de age en .backup-age.key (ignorada por git): la pública va a una variable
#    del repo y la privada solo al environment «restore-drill». Guardá una copia fuera de la PC:
#    sin ella los backups no se pueden abrir.
# 3. Carga los tokens de R2 (se crean a mano en el panel, ver abajo) en cada environment.
#
# Uso: scripts/setup-backups.sh
set -euo pipefail

BUCKET=turnok-backups
CLOUDFLARE_ACCOUNT_ID=222a4696e49c94ba3f41e7db6a639396
NEON_PROJECT_ID=hidden-mud-46917444
REPO=PaoloPerini244/turnOK
KEY_FILE="$PWD/.backup-age.key"
WRANGLER="$PWD/apps/cron-worker/node_modules/.bin/wrangler"

umask 077
# Fuera de apps/cron-worker para que wrangler no lea el wrangler.jsonc del Worker.
wr() { (cd /tmp && CLOUDFLARE_ACCOUNT_ID=$CLOUDFLARE_ACCOUNT_ID "$WRANGLER" "$@"); }

wr r2 bucket create "$BUCKET" || true
wr r2 bucket lock add "$BUCKET" retener-14-dias backups/ --retention-days 14 --force || true
wr r2 bucket lifecycle add "$BUCKET" vencer-15-dias backups/ --expire-days 15 --force || true

[ -f "$KEY_FILE" ] || age-keygen -o "$KEY_FILE" 2> /dev/null
gh variable set BACKUP_AGE_RECIPIENT --repo "$REPO" --body "$(age-keygen -y "$KEY_FILE")"
gh variable set BACKUP_R2_BUCKET --repo "$REPO" --body "$BUCKET"
gh variable set BACKUP_R2_ENDPOINT --repo "$REPO" --body "https://$CLOUDFLARE_ACCOUNT_ID.r2.cloudflarestorage.com"

# El ensayo de restauración va en su propio environment: el deploy no ve la clave privada.
# Solo desde main, como production: una rama cualquiera no puede leer sus secretos.
gh api -X PUT "repos/$REPO/environments/restore-drill" --input - > /dev/null <<'EOF'
{ "deployment_branch_policy": { "protected_branches": false, "custom_branch_policies": true } }
EOF
gh api -X POST "repos/$REPO/environments/restore-drill/deployment-branch-policies" \
  -f name=main -f type=branch > /dev/null 2>&1 || true
gh variable set NEON_PROJECT_ID --repo "$REPO" --env restore-drill --body "$NEON_PROJECT_ID"
gh secret set BACKUP_AGE_KEY --repo "$REPO" --env restore-drill < "$KEY_FILE"

ask() { local value; read -r -s -p "$1: " value; echo >&2; printf '%s' "$value"; }
cat <<EOF

Tokens de R2 (panel de Cloudflare › R2 › Manage API tokens › Create Account API token),
los dos limitados al bucket $BUCKET:
  · nocturno: permiso «Object Read & Write»
  · ensayo:   permiso «Object Read only»
Dejá vacío lo que ya cargaste antes.
EOF
# Por la entrada estándar: el valor no aparece en la lista de procesos.
set_secret() { [ -z "$3" ] || printf '%s' "$3" | gh secret set "$1" --repo "$REPO" --env "$2"; }
set_secret BACKUP_R2_WRITE_ACCESS_KEY_ID production "$(ask 'Nocturno · Access Key ID')"
set_secret BACKUP_R2_WRITE_SECRET_ACCESS_KEY production "$(ask 'Nocturno · Secret Access Key')"
set_secret BACKUP_R2_READ_ACCESS_KEY_ID restore-drill "$(ask 'Ensayo · Access Key ID')"
set_secret BACKUP_R2_READ_SECRET_ACCESS_KEY restore-drill "$(ask 'Ensayo · Secret Access Key')"
set_secret NEON_API_KEY restore-drill "$(ask 'Ensayo · API key de Neon (la misma de production)')"

echo "Listo. Guardá $KEY_FILE en tu gestor de contraseñas."
