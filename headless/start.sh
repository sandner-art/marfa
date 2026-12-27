# start.sh <run> <task> <mode>
D=$(cd "$(dirname "$0")" && pwd); R="${RUNS:-$D/../runs}/$1"; [ -e "$R/result.json" ] && { echo "$1 already has a result"; exit 1; }; mkdir -p "$R"; setsid nohup node "$D/run.js" "$R" $2 $3 > "$R/log.txt" 2>&1 < /dev/null &
