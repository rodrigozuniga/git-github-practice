// Regenerates practice.sh from questions.js:  node build-practice.js
const fs = require('fs');
const path = require('path');
require('./sim.js');
const Q = require('./questions.js');

const header = String.raw`#!/usr/bin/env bash
# Git & GitHub practice: real-repository versions of the exercises.
# Generated from questions.js by build-practice.js. Do not edit by hand.
#
#   bash practice.sh list          show the exercises
#   bash practice.sh setup 7       create ~/git-practice/q7 (wipes any previous q7)
#   bash practice.sh check 7       check your work in ~/git-practice/q7
#
# Exercises 10, 11, 14, 18 and 19 use local "bare" repositories in ~/git-practice/remotes
# as stand-ins for GitHub. Exercises 12 and 20 use your real GitHub account via the gh CLI.
# Exercise 15 changes your global Git config (use your own name and email).
# Set GIT_PRACTICE_DIR to use a different folder.
set -u
ROOT="${"$"}{GIT_PRACTICE_DIR:-$HOME/git-practice}"
FAILED=0
say(){ printf '\033[1m%s\033[0m\n' "$*"; }
newdir(){ rm -rf "$ROOT/$1" "$ROOT/remotes/$1-"*; mkdir -p "$ROOT/$1" "$ROOT/remotes"; cd "$ROOT/$1" || exit 1; }
newrepo(){ git init -q -b main; git config user.name "Learner"; git config user.email "learner@example.com"; }
cm(){ git add -A && git commit -q -m "$1"; }
bare(){ git init -q --bare -b main "$ROOT/remotes/$1.git"; echo "$ROOT/remotes/$1.git"; }
as_teammate(){ # url file content message
  local tmp; tmp="$(mktemp -d)"
  git clone -q "$1" "$tmp/t" && ( cd "$tmp/t" && git config user.name "Ana" && git config user.email "ana@example.com" \
    && printf '%s\n' "$3" > "$2" && git add -A && git commit -q -m "$4" && git push -q origin HEAD )
  rm -rf "$tmp"
}
t(){ if ( eval "$2" ) >/dev/null 2>&1; then printf '  \033[32m✓\033[0m %s\n' "$1"; else printf '  \033[31m✗\033[0m %s\n' "$1"; FAILED=1; fi; }
`.replace('${"$"}{', '${');

let body = '';
Q.forEach((q, i) => {
  const n = i + 1;
  body += `\nsetup_${n}(){ # ${q.title}\n${q.real.setup.split('\n').map(l => '  ' + l).join('\n')}\n}\n`;
  body += `check_${n}(){\n  cd "$ROOT/q${n}" 2>/dev/null || { echo "Run: bash practice.sh setup ${n}"; exit 1; }\n${q.real.check.split('\n').map(l => '  ' + l).join('\n')}\n}\n`;
});

const list = Q.map((q, i) => `  ${String(i + 1).padStart(2)}  ${q.title}`).join('\n');
const footer = `
usage(){ sed -n '2,13p' "$0" | sed 's/^# \\{0,1\\}//'; }
case "\${1:-}" in
  list) cat <<'EOF'
${list}
EOF
  ;;
  setup)
    n="\${2:-}"; declare -F "setup_$n" >/dev/null || { usage; exit 1; }
    ( "setup_$n" ) || exit 1
    say "Ready: cd $ROOT/q$n"
    echo "Then follow the task on the exercise page and run: bash $0 check $n" ;;
  check)
    n="\${2:-}"; declare -F "check_$n" >/dev/null || { usage; exit 1; }
    say "Checking exercise $n"
    "check_$n"
    if [ "$FAILED" = 0 ]; then say "All checks passed."; else say "Not there yet. Keep going!"; exit 1; fi ;;
  *) usage ;;
esac
`;

fs.writeFileSync(path.join(__dirname, 'practice.sh'), header + body + footer, { mode: 0o755 });
console.log('wrote practice.sh');
