#!/usr/bin/env bash
# Validación de las pantallas al terminar el bucle y sus rondas de corrección (HU-CAL-08, ADR 0093 del harness). Cuando
# el bucle para con «done», diverger-bucle.yml espera a que staging sirva el último commit de la rama base y llama a
# diverger-recorrido.yml: generar el recorrido, recorrer staging, diagnosticar lo que falla y decidir qué hacer. Este script es cada paso de esos jobs:
#
#   recorrido.sh staging      Espera el despliegue en staging del último commit de la rama base y da su URL y su sha.
#                             Mira también su CI (harness#1359): si falla, relanza una vez los jobs fallidos y, si
#                             vuelve a fallar, deja en fallo-ci.json los jobs y su log y da ci=fallido, sin esperar más.
#                             Sin modelo; con el GITHUB_TOKEN del job, que lee despliegues y relanza ejecuciones.
#   recorrido.sh plan         El plan de pruebas manuales de la iniciativa, con plan_pruebas del núcleo y sin modelo.
#   recorrido.sh escribir     Genera el recorrido sin modelo, con generar-recorrido.mjs de diverger-quality, desde el plan
#                             de pruebas y el contrato de pantallas (harness#1342). Sin ninguna clave ni token.
#   recorrido.sh recorrer     Recorre staging con recorrer.mjs, sin modelo, con los tokens de las cuentas de validación.
#   recorrido.sh diagnosticar El agente diagnosticador-recorrido clasifica cada comprobación que falla. Paso con la clave
#                             de Anthropic: sin token de GitHub ni de GCP.
#   recorrido.sh decidir      correcciones.py del núcleo decide, sin modelo: corregir o terminar. Con CI_FALLIDO=fallido,
#                             desde fallo-ci.json: la tarea de reparación del CI, COR-R<ronda>-CI (harness#1359).
#                             Actualiza run.json del bucle y escribe las tareas de corrección.
#   recorrido.sh corregir     Abre la PR de las tareas de corrección desde plan/<iniciativa>-<id del bucle>, con la
#                             identidad del harness. Al integrarse, diverger-plan.yml relanza el bucle. Sin modelo.
#
# Los workers nunca ven el recorrido: el script, su resultado y el diagnóstico solo van a artefactos de la ejecución del
# bucle, y la tarea de corrección lleva la comprobación, la causa y su evidencia sin el código del recorrido.
set -uo pipefail

fallar() { echo "::error::$1"; exit 1; }
resumen() { [ -z "${GITHUB_STEP_SUMMARY:-}" ] || printf '%s\n' "$@" >> "$GITHUB_STEP_SUMMARY"; }
salida() { [ -z "${GITHUB_OUTPUT:-}" ] || printf '%s\n' "$@" >> "$GITHUB_OUTPUT"; }

# Los pasos con la clave de Anthropic: el PATH es fijo, con el Claude Code y el node que instaló el job, y sin ningún
# token de GitHub ni de GCP en el entorno (como bucle-analisis.sh, harness#497).
# jq se busca antes, en el PATH del runner, porque después solo quedan esas carpetas.
aislar() {
  [ -n "${CLAUDE_BIN:-}" ] && [ -x "$CLAUDE_BIN/claude" ] || fallar "No está Claude Code en ${CLAUDE_BIN:-?}"
  local node_bin
  node_bin=$(dirname "$(command -v node)") || fallar "No está node"
  JQ=$(command -v jq) || fallar "No está jq"
  export PATH="$CLAUDE_BIN:$node_bin:/usr/bin:/bin"
  unset GH_TOKEN GITHUB_TOKEN ACTIONS_ID_TOKEN_REQUEST_TOKEN ACTIONS_ID_TOKEN_REQUEST_URL ACTIONS_RUNTIME_TOKEN \
    GOOGLE_APPLICATION_CREDENTIALS CLOUDSDK_AUTH_CREDENTIAL_FILE_OVERRIDE GOOGLE_GHA_CREDS_PATH
}

# jq -r sin retornos de carro: el jq de Windows los pone al final de cada línea.
jqr() { "${JQ:-jq}" -r "$@" | tr -d '\r'; }

# Un coste en USD como número; 0 si no lo es.
numero() { [[ "${1:-}" =~ ^[0-9]+(\.[0-9]+)?$ ]] && printf '%s' "$1" || printf '0'; }

# El CI de la rama base sigue fallando tras relanzarlo (harness#1359): fallo-ci.json con el commit, la ejecución, el
# mensaje del commit (de él sale la tarea que lo integró) y cada job que falla con el final de su log. El log sale de
# código que escribieron los workers: el núcleo lo acota y lo sanea, y el worker lo lee como dato.
ci_fallido() {
  local id=$1 sha=$2 destino="${CI_FALLO:-${RUNNER_TEMP:-/tmp}/ci/fallo-ci.json}" jobs mensaje nombres registro jid nombre
  mkdir -p "$(dirname "$destino")"
  registro=$(mktemp)
  jobs=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$id/jobs?filter=latest&per_page=100" \
    --jq '.jobs[] | select(.conclusion == "failure" or .conclusion == "timed_out") | "\(.id) \(.name)"' | head -n 3) || jobs=""
  mensaje=$(gh api "repos/$GITHUB_REPOSITORY/commits/$sha" --jq '.commit.message' | head -c 2000) || mensaje=""
  "${JQ:-jq}" -n --arg sha "$sha" --arg url "${GITHUB_SERVER_URL:-https://github.com}/$GITHUB_REPOSITORY/actions/runs/$id" \
    --arg mensaje "$mensaje" '{sha: $sha, url: $url, intentos: 2, mensaje: $mensaje, jobs: []}' > "$destino"
  nombres=""
  while read -r jid nombre; do
    [[ "$jid" =~ ^[0-9]+$ ]] || continue
    gh api "repos/$GITHUB_REPOSITORY/actions/jobs/$jid/logs" 2>/dev/null | tail -n 400 | head -c 60000 > "$registro" || true
    "${JQ:-jq}" --arg n "$nombre" --rawfile l "$registro" '.jobs += [{nombre: $n, log: $l}]' "$destino" > "$destino.tmp" \
      && mv "$destino.tmp" "$destino"
    nombres="${nombres:+$nombres, }$nombre"
  done <<< "$jobs"
  rm -f "$registro"
  echo "::warning::El CI de $sha vuelve a fallar al relanzarlo (${nombres:-sin jobs}): se pide una tarea de reparación"
  resumen "## Validación de las pantallas" "" \
    "Sin validación de las pantallas: el CI de \`$sha\` en $GITHUB_REF_NAME falla y vuelve a fallar al relanzarlo (${nombres:-no se sabe qué job}), así que no se despliega. Se pide una tarea de reparación del CI."
  salida "sha=$sha" "ci=fallido"
}

modo="${1:-}"
case "$modo" in
  staging)
    : "${GITHUB_REPOSITORY:?}" "${GITHUB_REF_NAME:?}"
    espera="${ESPERA_S:-30}"
    tope="${TOPE_S:-2700}"
    if [ -z "${CUENTA_VALIDACION:-}" ] || [ -z "${CUENTA_EMPLEADO:-}" ]; then
      echo "::warning::Faltan las variables GCP_VALIDATION_SA y GCP_VALIDATION_EMPLEADO_SA: no se recorren las pantallas"
      resumen "## Validación de las pantallas" "" \
        "Sin validación de las pantallas: faltan las variables GCP_VALIDATION_SA y GCP_VALIDATION_EMPLEADO_SA del repositorio. Las pone el titular con \`.\\infra\\titular.ps1 validacion\` del harness."
      exit 0
    fi
    hay=$(gh api "repos/$GITHUB_REPOSITORY/deployments?environment=staging&per_page=1" --jq 'length') \
      || fallar "GitHub no ha dado los despliegues de staging"
    if [ "$hay" = 0 ]; then
      resumen "## Validación de las pantallas" "" "Sin validación de las pantallas: el repositorio no ha desplegado nunca en staging."
      exit 0
    fi
    inicio=$(date +%s)
    relanzado=""
    while :; do
      # El último commit de la rama base, cada vez: si se integra otro mientras tanto, se espera el suyo.
      sha=$(gh api "repos/$GITHUB_REPOSITORY/commits/$GITHUB_REF_NAME" --jq '.sha') || fallar "GitHub no ha dado el último commit de $GITHUB_REF_NAME"
      [[ "$sha" =~ ^[0-9a-f]{40}$ ]] || fallar "El último commit de $GITHUB_REF_NAME, «$sha», no es un sha"
      despliegue=$(gh api "repos/$GITHUB_REPOSITORY/deployments?environment=staging&sha=$sha&per_page=1" --jq '.[0].id // ""') \
        || fallar "GitHub no ha dado los despliegues de $sha"
      estado=""
      url=""
      if [ -n "$despliegue" ]; then
        [[ "$despliegue" =~ ^[0-9]+$ ]] || fallar "El despliegue «$despliegue» no es un número"
        linea=$(gh api "repos/$GITHUB_REPOSITORY/deployments/$despliegue/statuses?per_page=1" \
          --jq '.[0] | "\(.state // "") \(.environment_url // "")"') || fallar "GitHub no ha dado el estado del despliegue $despliegue"
        estado=${linea%% *}
        url=${linea#* }
      fi
      case "$estado" in
        success)
          [[ "$url" =~ ^https://[A-Za-z0-9.-]+/?$ ]] || fallar "La URL del despliegue de $sha, «$url», no es la de una aplicación"
          salida "sha=$sha" "url=${url%/}"
          echo "Staging sirve $sha en ${url%/}"
          exit 0 ;;
        failure|error)
          echo "::warning::El despliegue de $sha en staging ha fallado: no se recorren las pantallas"
          resumen "## Validación de las pantallas" "" "Sin validación de las pantallas: el despliegue de \`$sha\` en staging ha fallado."
          exit 0 ;;
      esac
      # El CI del commit (harness#1359): sin él en verde no hay despliegue que esperar. Se relanza una vez para descartar
      # un test inestable; si vuelve a fallar, no se espera al tope.
      ci=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/ci.yml/runs?event=push&branch=$GITHUB_REF_NAME&head_sha=$sha&per_page=1" \
        --jq '.workflow_runs[0] // empty | "\(.id) \(.status) \(.conclusion // "-") \(.run_attempt // 1)"' 2>/dev/null) || ci=""
      read -r ci_id ci_estado ci_fin ci_intento <<< "$ci"
      if [[ "${ci_id:-}" =~ ^[0-9]+$ && "${ci_estado:-}" = completed && "${ci_fin:-}" =~ ^(failure|timed_out)$ ]]; then
        if [[ "${ci_intento:-1}" =~ ^[0-9]+$ ]] && [ "${ci_intento:-1}" -ge 2 ]; then
          ci_fallido "$ci_id" "$sha"
          exit 0
        fi
        if [ "$relanzado" != "$ci_id" ]; then
          relanzado=$ci_id
          if gh run rerun "$ci_id" --failed -R "$GITHUB_REPOSITORY"; then
            echo "::warning::El CI de $sha ha fallado: se relanzan sus jobs fallidos una vez, por si es un test inestable"
          else
            ci_fallido "$ci_id" "$sha"
            exit 0
          fi
        fi
      fi
      if [ $(( $(date +%s) - inicio )) -ge "$tope" ]; then
        echo "::warning::Staging no sirve $sha después de $((tope / 60)) minutos: no se recorren las pantallas"
        resumen "## Validación de las pantallas" "" "Sin validación de las pantallas: staging no sirve \`$sha\` después de $((tope / 60)) minutos."
        exit 0
      fi
      echo "Esperando el despliegue de $sha en staging (${estado:-sin empezar})"
      sleep "$espera"
    done ;;

  plan)
    : "${APLICACION:?}" "${INICIATIVA:?}" "${NUCLEO:?}" "${TRABAJO:?}"
    mkdir -p "$TRABAJO/suite"
    # Sin pantallas.md no hay plan, y generar-recorrido.mjs lo dice sin necesitarlo.
    if python3 - "$NUCLEO/plugins/diverger/server" "$APLICACION" "$INICIATIVA" <<'PY'
import sys
sys.path.insert(0, sys.argv[1])
import plan_pruebas  # noqa: E402  (el núcleo, sin dependencias)
plan_pruebas.generar(sys.argv[2], sys.argv[3])
PY
    then
      cp "$APLICACION/.diverger/$INICIATIVA/plan-pruebas.json" "$TRABAJO/suite/plan-pruebas.json" || fallar "No está el plan de pruebas"
      echo "Plan de pruebas de $INICIATIVA con $(jq '.comprobaciones | length' "$TRABAJO/suite/plan-pruebas.json") comprobaciones"
    else
      rm -f "$TRABAJO/suite/plan-pruebas.json"
      echo "::warning::No se puede generar el plan de pruebas de $INICIATIVA"
    fi
    exit 0 ;;

  escribir)
    # El recorrido sale sin ningún modelo del plan de pruebas y del contrato de pantallas (harness#1342, ADR 0093): no
    # hace falta la clave de Anthropic, no cuesta nada y no se reescribe. Cada intento lo genera igual.
    : "${APLICACION:?}" "${NUCLEO:?}" "${TRABAJO:?}"
    suite="$TRABAJO/suite"
    mkdir -p "$suite"
    node "$NUCLEO/plugins/diverger-quality/recorrido/generar-recorrido.mjs" --proyecto "$APLICACION" \
      --plan "$suite/plan-pruebas.json" --salida "$suite" || fallar "No se ha podido generar el recorrido"
    echo 0 > "$suite/coste-escritura.txt"
    exit 0 ;;

  recorrer)
    : "${TRABAJO:?}" "${URL:?}" "${SHA:?}" "${INTENTO:?}" "${RECORRIDO:?}"
    mkdir -p "$TRABAJO/resultado"
    opciones=(--suite "$TRABAJO/suite" --url "$URL" --capturas "$TRABAJO/resultado/capturas"
      --resultado "$TRABAJO/resultado/resultado.json" --titulo "Recorrido de las pantallas (intento $INTENTO)" --commit "$SHA")
    # Al repetirlo, el resultado del primer recorrido: si staging sirve otro commit, recorrer.mjs lo dice.
    [ -f "$TRABAJO/anterior/resultado.json" ] && opciones+=(--anterior "$TRABAJO/anterior/resultado.json")
    node "$RECORRIDO/recorrer.mjs" "${opciones[@]}"
    codigo=$?
    # Que una comprobación falle (1), o que no haya recorrido (2, con su motivo en el resultado), lo decide el
    # diagnóstico: el job solo falla si no hay resultado.
    [ -f "$TRABAJO/resultado/resultado.json" ] || exit "$codigo"
    exit 0 ;;

  diagnosticar)
    : "${APLICACION:?}" "${NUCLEO:?}" "${TRABAJO:?}"
    mkdir -p "$TRABAJO/diagnostico"
    destino="$TRABAJO/diagnostico/diagnostico.json"
    no_disponible() {
      "${JQ:-jq}" -n --arg m "$1" '{disponible: false, motivo: $m}' > "$destino"
      resumen "### Diagnóstico" "" "Diagnóstico no disponible: $1."
      exit 0
    }
    if [ ! -f "$TRABAJO/suite/recorrido.mjs" ]; then
      # Sin recorrido, el motivo es el de generacion.json: sin pantallas, sin comprobaciones o un fallo del harness.
      motivo=$(jqr '.motivo // empty' "$TRABAJO/suite/generacion.json" 2>/dev/null)
      no_disponible "${motivo:-no hay el código del recorrido}"
    fi
    [ -f "$TRABAJO/resultado/resultado.json" ] || no_disponible "no hay resultado del recorrido"
    [ -n "${ANTHROPIC_API_KEY:-}" ] || no_disponible "sin ANTHROPIC_API_KEY en los secretos del repositorio"
    aislar
    node "$NUCLEO/plugins/diverger-quality/recorrido/diagnostico.mjs" --resultado "$TRABAJO/resultado/resultado.json" \
      --recorrido "$TRABAJO/suite/recorrido.mjs" --codigo "$APLICACION" --titulo "Recorrido de las pantallas" \
      --salida "$destino"
    [ -f "$destino" ] || no_disponible "diagnostico.mjs no ha dejado diagnóstico"
    exit 0 ;;

  decidir)
    : "${APLICACION:?}" "${NUCLEO:?}" "${TRABAJO:?}" "${INTENTO:?}" "${INICIATIVA:?}" "${BUCLE:?}"
    [ -f "$BUCLE/run.json" ] || fallar "No ha llegado el run.json del bucle (artefacto diverger-bucle-$INICIATIVA)"
    carpeta="$APLICACION/.diverger/$INICIATIVA"
    mkdir -p "$carpeta"
    cp "$BUCLE/run.json" "$carpeta/run.json"
    if [ "${CI_FALLIDO:-}" = fallido ]; then
      # El CI de la rama base sigue fallando (harness#1359): sin recorrido, la tarea de reparación desde fallo-ci.json.
      [ -f "$TRABAJO/ci/fallo-ci.json" ] || fallar "No ha llegado el fallo del CI (artefacto diverger-ci-$INICIATIVA)"
      opciones=(--project "$APLICACION" --initiative "$INICIATIVA" --ci "$TRABAJO/ci/fallo-ci.json"
        --salida "$TRABAJO/decision.json")
    else
      diagnostico="$TRABAJO/diagnostico/diagnostico.json"
      if [ ! -f "$diagnostico" ]; then
        mkdir -p "$TRABAJO/diagnostico"
        jq -n '{disponible: false, motivo: "no ha llegado el diagnóstico del recorrido"}' > "$diagnostico"
      fi
      opciones=(--project "$APLICACION" --initiative "$INICIATIVA" --diagnostico "$diagnostico"
        --coste-usd "$(numero "$(cat "$TRABAJO/suite/coste-escritura.txt" 2>/dev/null)")" --salida "$TRABAJO/decision.json")
      [ -f "$TRABAJO/suite/plan-pruebas.json" ] && opciones+=(--plan "$TRABAJO/suite/plan-pruebas.json")
    fi
    python3 "$NUCLEO/plugins/diverger/server/correcciones.py" "${opciones[@]}" || fallar "No se ha podido decidir la corrección"
    # El run.json con la ronda y el gasto vuelve al artefacto del bucle: el siguiente lanzamiento lo recupera.
    cp "$carpeta/run.json" "$BUCLE/run.json"
    siguiente=$(jqr '.siguiente' "$TRABAJO/decision.json")
    case "$siguiente" in
      corregir|terminar) ;;
      *) fallar "La decisión «$siguiente» no existe" ;;
    esac
    salida "siguiente=$siguiente"
    if [ "$siguiente" = terminar ]; then
      # El informe de la validación de toda la ejecución, con cada ronda.
      python3 - "$NUCLEO/plugins/diverger/server" "$carpeta/run.json" <<'PY' >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
import json, sys
sys.path.insert(0, sys.argv[1])
import correcciones  # noqa: E402
sys.stdout.reconfigure(encoding="utf-8")
with open(sys.argv[2], encoding="utf-8") as fichero:
    print(correcciones.informe(json.load(fichero)), end="")
PY
    fi
    exit 0 ;;

  corregir)
    : "${APLICACION:?}" "${TRABAJO:?}" "${INICIATIVA:?}" "${GH_TOKEN:?}" "${APP:?}" "${GITHUB_REPOSITORY:?}" "${GITHUB_RUN_ID:?}"
    : "${LANZADO_POR:?}" "${LANZADO_POR_ID:?}" "${LANZADO_POR_NOMBRE:?}" "${BASE:?}"
    [[ "$LANZADO_POR" =~ ^[A-Za-z0-9][A-Za-z0-9-]{0,38}$ ]] || fallar "«$LANZADO_POR» no es una persona"
    [[ "$LANZADO_POR_ID" =~ ^[0-9]+$ ]] || fallar "El id de $LANZADO_POR no es un número"
    [[ "$GITHUB_RUN_ID" =~ ^[0-9]+$ ]] || fallar "El id de la ejecución no es un número"
    decision="$TRABAJO/decision.json"
    mapfile -t ficheros < <(jqr '.ficheros[]' "$decision")
    [ "${#ficheros[@]}" -gt 0 ] || fallar "La decisión es corregir, pero no hay ninguna tarea de corrección"
    for fichero in "${ficheros[@]}"; do
      [[ "$fichero" =~ ^\.diverger/${INICIATIVA}/tasks/COR-R[0-9]+-[A-Za-z0-9._-]+\.json$ ]] \
        || fallar "«$fichero» no es una tarea de corrección de $INICIATIVA"
    done
    ronda=$(jqr '.ronda' "$decision")
    [[ "$ronda" =~ ^[0-9]+$ ]] || fallar "La ronda «$ronda» no es un número"
    tareas=$(jqr '.tareas | join(",")' "$decision")
    origen=$(jqr '.origen // "recorrido"' "$decision")
    rama="plan/$INICIATIVA-$GITHUB_RUN_ID"
    repo="$GITHUB_REPOSITORY"
    cd "$APLICACION" || fallar "No está la aplicación"
    id=$(gh api "users/$APP%5Bbot%5D" -q .id) || fallar "No se encuentra el usuario de la App $APP"
    # La ejecución de la sesión, para que el bucle relanzado siga firmando con su identificador (harness#1137).
    ejecucion=$(jqr '.build.runId // empty' ".diverger/$INICIATIVA/run.json" 2>/dev/null)
    trailers=(--trailer "Diverger-Rol: Validación" --trailer "Diverger-Modelo: ninguno" --trailer "Diverger-Tarea: $tareas"
      --trailer "Diverger-Iniciado-por: $LANZADO_POR"
      --trailer "Co-authored-by: $LANZADO_POR_NOMBRE <$LANZADO_POR_ID+$LANZADO_POR@users.noreply.github.com>"
      --trailer "Diverger-Lanzar: $INICIATIVA")
    [[ "$ejecucion" =~ ^[0-9a-f]{8}$ ]] && trailers+=(--trailer "Diverger-Ejecucion: $ejecucion")
    if [ "$origen" = ci ]; then
      asunto="chore: tarea de reparación del CI de $INICIATIVA (ronda $ronda)"
      titulo="chore: reparación del CI de «$INICIATIVA» (ronda $ronda)"
    else
      asunto="chore: tareas de corrección de las pantallas de $INICIATIVA (ronda $ronda)"
      titulo="chore: correcciones de las pantallas de «$INICIATIVA» (ronda $ronda)"
    fi
    git checkout --quiet -b "$rama" || fallar "No se puede crear la rama $rama"
    git add -- "${ficheros[@]}" || fallar "No se pueden añadir las tareas de corrección"
    # Sin hooks del repositorio: el commit y el push no ejecutan nada del proyecto.
    git -c core.hooksPath=/dev/null -c user.name="$APP[bot]" -c user.email="$id+$APP[bot]@users.noreply.github.com" \
      commit --quiet -m "$asunto" "${trailers[@]}" \
      || fallar "No se ha podido hacer el commit de las tareas de corrección"
    git log -1 --format=%B
    git -c core.hooksPath=/dev/null push --quiet "https://x-access-token:$GH_TOKEN@github.com/$repo.git" "HEAD:refs/heads/$rama" \
      || fallar "GitHub ha rechazado el push de $rama"
    # Lo que dicen las líneas sale del diagnóstico, que escribió un modelo: va en un bloque de código con una valla más
    # larga que cualquier serie de comillas invertidas del texto, donde GitHub no avisa a nadie ni enlaza nada.
    bloque() { jq -Rrs '([scan("`+") | length] | max // 0) as $m | ("`" * ([3, $m + 1] | max)) as $v | "\($v)text\n\(sub("\n+$"; ""))\n\($v)"' | tr -d '\r'; }
    {
      if [ "$origen" = ci ]; then
      echo "Tarea de reparación del CI de la rama base de la iniciativa \`$INICIATIVA\`, ronda $ronda (harness#1359, ADR 0093 del harness)."
      echo
      echo "Al terminar el bucle, el CI de \`$BASE\` falló en el último commit y volvió a fallar al relanzar sus jobs fallidos, así que no es un test inestable que pase solo y la aplicación no se ha desplegado. Esta PR da de alta en \`pending\` una tarea de reparación con cada job que falla, sus tests y un extracto de su log. El worker la construye como cualquier otra tarea y lee el log como dato."
      echo
      echo "## Qué pasa al integrarla"
      echo
      echo "\`diverger-plan.yml\` relanza el bucle de \`$INICIATIVA\` (trailer \`Diverger-Lanzar\`), que construye la reparación. Cuando vuelve a terminar, se espera otra vez el CI y el despliegue y se recorre staging: como mucho hay 2 rondas de corrección, dentro del presupuesto de la ejecución."
      echo
      echo "## Lo que falla"
      else
      echo "Tareas de corrección de las pantallas de la iniciativa \`$INICIATIVA\`, ronda $ronda (HU-CAL-08, ADR 0093 del harness)."
      echo
      echo "Al terminar el bucle, el recorrido de navegador entró en staging y alguna comprobación falló porque a la aplicación le falta una pantalla o una acción, o hace otra cosa. Esta PR da de alta en \`pending\` una tarea de corrección por cada una, con la comprobación, la causa y su evidencia. Los workers las construyen como cualquier otra tarea, sin ver el recorrido."
      echo
      echo "## Qué pasa al integrarla"
      echo
      echo "\`diverger-plan.yml\` relanza el bucle de \`$INICIATIVA\` (trailer \`Diverger-Lanzar\`), que retoma la ejecución con las tareas nuevas. Cuando vuelve a terminar, se recorre staging otra vez: como mucho hay 2 rondas de corrección, dentro del presupuesto de la ejecución."
      echo
      echo "## Lo que dijo el diagnóstico"
      fi
      echo
      jqr '.lineas[]' "$decision" | bloque
      echo
      echo "Lanzado por @$LANZADO_POR. Bucle: $GITHUB_SERVER_URL/$repo/actions/runs/$GITHUB_RUN_ID"
    } > "$TRABAJO/pr.md"
    url=$(gh pr create -R "$repo" --base "$BASE" --head "$rama" \
      --title "$titulo" --body-file "$TRABAJO/pr.md") \
      || fallar "No se ha podido abrir la PR desde $rama"
    resumen "PR de las tareas de corrección: $url"
    echo "PR abierta: $url"
    # Auto-merge, como la del plan: se integra cuando pasan las comprobaciones y, si el ruleset lo pide, la aprobación.
    gh pr merge "$url" -R "$repo" --auto --merge --delete-branch \
      || echo "::warning::No se ha podido activar el auto-merge: alguien tiene que integrar $url"
    exit 0 ;;

  *)
    fallar "El modo «$modo» no existe: staging, plan, escribir, recorrer, diagnosticar, decidir o corregir" ;;
esac
