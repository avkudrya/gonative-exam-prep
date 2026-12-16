#!/usr/bin/env bash
# Remote helper for ssh gonative (XE-16 explanations for the ordering items without any, docs/phase-4/P4.25-xe16-ordering-explanations.md;
# copy of worksheet-generator scripts/pl-inventory/ops.sh with the pinned files of this export):
#   setup              lean checkout /home/gonativealex/deploy-ops/xe15-pl-<8 serving> of the serving commit
#   php <evidence>     run the PHP script from stdin in the checkout, save stdout to <checkout>.evidence/<evidence>
#   remove             delete the checkout, keep .evidence
# Every step re-checks that the checkout still equals the serving commit. Read-only use only: no artisan mode.
# PHP 8.4 (Remi php84) with the GoAPI CLI profile, as deploy.sh.
set -euo pipefail
umask 077
export GIT_TERMINAL_PROMPT=0
PHP=/opt/remi/php84/root/usr/bin/php
export PHP_INI_SCAN_DIR=:/etc/opt/remi/php84/goapi-cli.d
"$PHP" -r 'exit(PHP_VERSION_ID >= 80400 && PHP_VERSION_ID < 80500 ? 0 : 1);'
composer_path=$(command -v composer)
base=/var/www/goapi.mnemonicwords.app
serving=$(readlink -f "$base/current")
[[ "$serving" == "$base/releases/"* ]]
commit=$(git -C "$serving" rev-parse HEAD)
[[ "$commit" =~ ^[0-9a-f]{40}$ ]]
checkout="/home/gonativealex/deploy-ops/xe16-ordering-${commit:0:8}"
evidence="$checkout.evidence"
pinned=(bootstrap/app.php composer.lock config/database.php
    app/Enums/Edu/ContentStatus.php app/Models/Multi/Edu/Item.php app/Models/Multi/Edu/ItemExplanation.php
    app/Services/Edu/Ai/StepRunner.php app/Services/Edu/Semantics/ItemExplanations.php
    app/Services/Edu/Generation/ReferenceBuilder.php)

same_code() {
    [[ "$(git -C "$checkout" rev-parse HEAD)" == "$commit" ]]
    for file in "${pinned[@]}"; do
        cmp "$checkout/$file" "$serving/$file"
    done
}

case "${1:-}" in
setup)
    mkdir "$checkout"
    mkdir -p "$evidence"
    cd "$checkout"
    git init -q
    git remote add origin github-goapi:avkudrya/MultiAdmin.git
    git fetch -q --depth 1 origin "$commit"
    git checkout -q --detach FETCH_HEAD
    same_code
    ln -s "$base/shared/.env" .env
    mkdir -p storage/{logs,framework/{cache/data,sessions,views}}
    "$PHP" "$composer_path" install --no-dev --no-scripts --no-interaction --no-progress >&2
    "$PHP" "$composer_path" check-platform-reqs --no-dev >&2
    "$PHP" artisan package:discover >&2
    { printf 'commit %s\nserving %s\nphp %s\n' "$commit" "$serving" "$("$PHP" -r 'echo PHP_VERSION;')"; for f in "${pinned[@]}"; do sha256sum "$f"; done; } > "$evidence/checkout.txt"
    cat "$evidence/checkout.txt"
    ;;
php)
    name=${2:?evidence name}
    [[ "$name" =~ ^[a-z0-9.-]+$ && ! -e "$evidence/$name" ]]
    same_code
    cd "$checkout"
    "$PHP" -d memory_limit=3G < /dev/stdin > "$evidence/$name"
    cat "$evidence/$name"
    ;;
remove)
    [[ -d "$checkout" ]]
    rm -rf -- "$checkout"
    ls -la "$evidence"
    ;;
*)
    echo "usage: setup | php <evidence> | remove" >&2
    exit 2
    ;;
esac
