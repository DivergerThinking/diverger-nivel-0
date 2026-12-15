#!/usr/bin/env bash
# Revoca un token de instalación de la GitHub App en cuanto su paso lo ha usado (W10 de EN-SEC-03, harness#1245). El
# job del worker pide dos antes de que corra el modelo, el de lectura del harness y el de los Projects; sin revocarlos,
# vivirían hasta el final del job, también mientras corre el modelo. Así, ningún token de la App vive mientras el
# modelo trabaja: el que escribe contenido y PR se pide después.
#
# Entradas: TOKEN en el entorno (vacío si no se pudo pedir: no hay nada que revocar). Si GitHub no lo revoca tras los
# reintentos, falla: el modelo no debe correr con el token vivo.
set -uo pipefail

if [ -z "${TOKEN:-}" ]; then
  echo "No hay token que revocar."
  exit 0
fi
if curl -sSf --retry 3 --retry-all-errors -o /dev/null -X DELETE \
    -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" \
    -H "X-GitHub-Api-Version: 2022-11-28" "${GITHUB_API_URL:-https://api.github.com}/installation/token"; then
  echo "Token revocado."
  exit 0
fi
echo "::error::GitHub no ha revocado el token de la App: el modelo no corre con él vivo"
exit 1
