#!/usr/bin/env bash
# probe_gitbook_redirects.sh - ask the live GitBook site where old URLs go.
#
# Plain bash + curl, GET requests only, nothing is written outside a temp dir.
# Run it while GitBook still serves docs.kiln.app; the answers disappear when
# the GitBook space is decommissioned.
#
#   bash probe_gitbook_redirects.sh | tee probe-results.tsv
#
# Env overrides:
#   BASE=https://docs.kiln.app  host to probe. Do NOT use docs.kiln.tech: it
#                               domain-redirects every path and says nothing
#                               about the path itself.
#   DELAY=1                     seconds to sleep between URLs
#   TIMEOUT=20                  per-request curl --max-time (seconds)
#   REDIRECTS_CSV=path          take the alias-generated list from your current
#                               site/redirects.csv instead of the embedded
#                               snapshot (the CSV is being edited; the snapshot
#                               has 32 such rows)
#
# stdout: lines starting '#' are comments; every other line is TAB-separated:
#   RESULT tag path status1 location1 final_status final_url final_title flag
#     status1/location1  first response, redirects NOT followed (%{redirect_url})
#     final_*            after following the whole chain (curl -L, 10 hops max)
#     flag  OK        200 served directly at the old path, no redirect
#           REDIRECT  redirected, and the chain ends in a real page (200)
#           NOT-FOUND final status 404/410
#           SOFT404   200, but the page title equals the title of a path that
#                     cannot exist (control) or says "not found"/"404"
#           SOFT404-HOME  redirected to the home page "/" (treat as not found)
#           ERROR     network failure, timeout, or unexpected status
#   tags: control, positive (sanity checks), history, alias-generated, root-alias
# progress goes to stderr.

set -u
BASE="${BASE:-https://docs.kiln.app}"
DELAY="${DELAY:-1}"
TIMEOUT="${TIMEOUT:-20}"
UA="redirect-inventory-probe/1 (one-off pre-migration check)"
TAB="$(printf '\t')"
command -v curl >/dev/null 2>&1 || { echo "curl is required" >&2; exit 2; }
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

# tag=history: the 30 historical URL paths that are neither in the live sitemap
# nor covered by redirects.csv (template dead ends and /docs/multi-turn-tasks
# included on purpose; a 404 is an answer).
HISTORY_PATHS='/SUMMARY
/basics/collaboration
/basics/editor
/basics/fine-tuning-guide
/basics/images-and-media
/basics/integrations
/basics/interactive-blocks
/basics/markdown
/basics/models-and-ai-providers
/basics/openapi
/basics/organizing-datasets
/basics/privacy
/basics/rest-api
/basics/reviewing-and-rating-data
/basics/synthetic-data-generation
/docs/documents-and-search-rag/evaluating-rag-with-q-and-a-data-gen
/docs/evaluations/evaluate-appropriate-tool-use
/docs/evaluations/evaluate-rag-accuracy-q-and-a-evals
/docs/evaluations/evaluate-search-rag-with-q-and-a-data
/docs/evaluators
/docs/guide-train-your-own-reasoning-model
/docs/kiln-datamodel
/docs/multi-turn-tasks
/docs/python-library-quickstart
/docs/reasoning-thinking-and-chain-of-thought
/docs/rest-api
/docs/tools-and-mcp/running-tools-as-tasks
/getting-started/publish-your-docs
/getting-started/python-library-quickstart
/getting-started/quickstart'

# tag=alias-generated: every old_path whose source is alias-generated. Both slash
# forms are probed separately, as the cutover runbook requires. (The earlier
# count of 34 included the automatic-prompt-optimizer pair, now `manual` rows.)
ALIAS_PATHS='/docs/fine-tuning-guide
/docs/fine-tuning-guide/
/docs/guide-train-a-reasoning-model
/docs/guide-train-a-reasoning-model/
/docs/fine-tuning-for-tool-use
/docs/fine-tuning-for-tool-use/
/docs/evaluations
/docs/evaluations/
/docs/specifications
/docs/specifications/
/docs/judge-types
/docs/judge-types/
/docs/llm-judges
/docs/llm-judges/
/docs/code-judges
/docs/code-judges/
/docs/evaluate-rag-accuracy-q-and-a-evals
/docs/evaluate-rag-accuracy-q-and-a-evals/
/docs/evaluate-appropriate-tool-use
/docs/evaluate-appropriate-tool-use/
/docs/code-tools
/docs/code-tools/
/docs/connect-to-existing-agents
/docs/connect-to-existing-agents/
/docs/prompt-generators
/docs/prompt-generators/
/docs/synthetic-data-guides
/docs/synthetic-data-guides/
/docs/generating-synthetic-data
/docs/generating-synthetic-data/
/docs/automatic-git-sync
/docs/automatic-git-sync/'

# tag=root-alias: the runbook's check for a flat alias at the site root.
ROOT_ALIAS_PATHS='/fine-tuning-guide'

title_of() {  # <title> of file $1, whitespace collapsed
  tr '\n\r\t' '   ' <"$1" 2>/dev/null | grep -o -i '<title[^>]*>[^<]*' | head -1 \
    | sed -e 's/<[^>]*>//' -e 's/  */ /g' -e 's/^ //' -e 's/ $//'
}

CONTROL_TITLE=""
N_ALL=0; N_OK=0; N_REDIRECT=0; N_NOTFOUND=0; N_SOFT=0; N_ERROR=0
LAST_TITLE=""; LAST_SF=""

probe() {  # $1=tag $2=path
  tag="$1"; path="$2"
  first="$(curl -sS -m "$TIMEOUT" -A "$UA" -o /dev/null \
           -w '%{http_code}\t%{redirect_url}' "$BASE$path" 2>/dev/null)" || first="000${TAB}"
  s1="${first%%${TAB}*}"; loc1="${first#*${TAB}}"
  : >"$TMP/body"
  final="$(curl -sS -L --max-redirs 10 -m "$TIMEOUT" --max-filesize 3000000 -A "$UA" \
           -o "$TMP/body" -w '%{http_code}\t%{url_effective}' "$BASE$path" 2>/dev/null)" \
           || final="000${TAB}$BASE$path"
  sf="${final%%${TAB}*}"; uf="${final#*${TAB}}"
  title=""; [ "$sf" = 200 ] && title="$(title_of "$TMP/body")"
  fpath="$(printf '%s' "$uf" | sed -E 's#^https?://[^/]+##; s#[?].*$##')"
  if [ "$s1" = 000 ] || [ "$sf" = 000 ]; then flag=ERROR
  elif [ "$sf" = 404 ] || [ "$sf" = 410 ]; then flag=NOT-FOUND
  elif [ "$sf" = 200 ]; then
    if [ "$tag" != control ] && [ -n "$title" ] && [ "$title" = "$CONTROL_TITLE" ]; then flag=SOFT404
    elif printf '%s' "$title" | grep -qiE 'not found|404'; then flag=SOFT404
    elif [ "$fpath" = / ] && [ "$path" != / ]; then flag=SOFT404-HOME
    elif [ "$s1" = 200 ]; then flag=OK
    else flag=REDIRECT; fi
  else flag=ERROR; fi
  printf 'RESULT\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$tag" "$path" "$s1" "$loc1" "$sf" "$uf" "$title" "$flag"
  echo "[$tag] $path  $s1 -> $sf  $flag" >&2
  LAST_TITLE="$title"; LAST_SF="$sf"
  N_ALL=$((N_ALL+1))
  case "$flag" in
    OK) N_OK=$((N_OK+1));; REDIRECT) N_REDIRECT=$((N_REDIRECT+1));;
    NOT-FOUND) N_NOTFOUND=$((N_NOTFOUND+1));; SOFT404*) N_SOFT=$((N_SOFT+1));;
    *) N_ERROR=$((N_ERROR+1));;
  esac
  sleep "$DELAY"
}

echo "# probe_gitbook_redirects base=$BASE date=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "# RESULT<TAB>tag<TAB>path<TAB>status1<TAB>location1<TAB>final_status<TAB>final_url<TAB>final_title<TAB>flag"

# Controls. A path that cannot exist gives GitBook's own not-found status/title;
# any probed URL ending 200 with that same title is a soft-404.
probe control "/docs/zz-probe-control-$$-$RANDOM"
CONTROL_TITLE="$LAST_TITLE"
echo "# control: final_status=$LAST_SF title='$CONTROL_TITLE'"
[ "$LAST_SF" = 200 ] && echo "# WARNING: a nonexistent path answered 200 - GitBook soft-404s site-wide; rely on the flag column, not the status"
[ -z "$CONTROL_TITLE" ] && echo "# NOTE: control returned no <title>; soft-404 detection falls back to 'not found'/'404' in the title and redirect-to-home"
# Sanity: a page that must exist. If this is not 200 the host/network is wrong.
probe positive /docs/quickstart
[ "$LAST_SF" = 200 ] || echo "# WARNING: /docs/quickstart did not return 200 - results below are not trustworthy"

if [ -n "${REDIRECTS_CSV:-}" ]; then
  ALIAS_PATHS="$(awk -F, '$4=="alias-generated"{print $1}' "$REDIRECTS_CSV")"
fi
while IFS= read -r p; do [ -n "$p" ] && probe history "$p"; done <<EOT
$HISTORY_PATHS
EOT
while IFS= read -r p; do [ -n "$p" ] && probe alias-generated "$p"; done <<EOT
$ALIAS_PATHS
EOT
while IFS= read -r p; do [ -n "$p" ] && probe root-alias "$p"; done <<EOT
$ROOT_ALIAS_PATHS
EOT

echo "# SUMMARY total=$N_ALL ok=$N_OK redirect=$N_REDIRECT not-found=$N_NOTFOUND soft404=$N_SOFT error=$N_ERROR"
echo "# (total includes the 2 control/positive probes)"
