#!/usr/bin/env bash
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
ROOT="${GIT_PRACTICE_DIR:-$HOME/git-practice}"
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

setup_1(){ # Your first repository and commits
  newdir q1
  printf '# My Project\n' > README.md
  printf 'console.log("hello");\n' > app.js
  git config --global user.name >/dev/null || echo "Tip: set your identity first: git config --global user.name 'Your Name'"
}
check_1(){
  cd "$ROOT/q1" 2>/dev/null || { echo "Run: bash practice.sh setup 1"; exit 1; }
  t "The folder is a Git repository" '[ -d .git ]'
  t "main has exactly 2 commits" '[ "$(git rev-list --count main)" = 2 ]'
  t "The first commit contains only README.md" '[ "$(git ls-tree --name-only main~1)" = "README.md" ]'
  t "The second commit adds app.js" '[ "$(git diff --name-only main~1 main)" = "app.js" ]'
  t "Working tree is clean" '[ -d .git ] && [ -z "$(git status --porcelain)" ]'
}

setup_2(){ # Status, diff and restore: choosing what to commit
  newdir q2 && newrepo
  printf '<h1>My site</h1>\n<p>Welcome!</p>\n' > index.html
  printf '{\n  "debug": false\n}\n' > config.json
  printf 'Ideas for later\n' > notes.txt
  cm "Initial site"
  printf '<h1>My portfolio</h1>\n<p>Welcome!</p>\n' > index.html
  printf '{\n  "debug": true\n}\n' > config.json
  git add config.json
  printf 'asdfasdf scratch junk\n' >> notes.txt
}
check_2(){
  cd "$ROOT/q2" 2>/dev/null || { echo "Run: bash practice.sh setup 2"; exit 1; }
  t "Last commit message is Update homepage" '[ "$(git log -1 --format=%s)" = "Update homepage" ]'
  t "That commit changes index.html only" '[ "$(git diff --name-only HEAD~1 HEAD)" = "index.html" ] && [ "$(git log -1 --format=%s HEAD~1)" = "Initial site" ]'
  t "config.json is not staged" 'git diff --cached --quiet -- config.json'
  t "config.json still has your edit" 'grep -q "\"debug\": true" config.json'
  t "notes.txt matches the committed version" 'git diff --quiet -- notes.txt'
}

setup_3(){ # Exploring history and tagging releases
  newdir q3 && newrepo
  printf '0.1.0\n' > version.txt; printf '# Shop\n' > README.md; cm "Create project"
  printf '<form>login</form>\n' > login.html; cm "Add login page"
  printf '<form>signup</form>\n' > signup.html; cm "Add signup form"
  printf '<form>signup (validated)</form>\n' > signup.html; cm "Fix signup validation"
  printf '1.0.0\n' > version.txt; cm "Bump version to 1.0.0"
  printf '<div>dashboard</div>\n' > dashboard.html; cm "Start 2.0 dashboard"
}
check_3(){
  cd "$ROOT/q3" 2>/dev/null || { echo "Run: bash practice.sh setup 3"; exit 1; }
  t "Tag v1.0 is annotated" '[ "$(git cat-file -t v1.0)" = tag ]'
  t "v1.0 points to Bump version to 1.0.0" '[ "$(git rev-parse v1.0^{commit})" = "$(git rev-parse main~1)" ]'
  t "v0.1 is a lightweight tag on the first commit" '[ "$(git cat-file -t v0.1)" = commit ] && [ "$(git rev-parse v0.1)" = "$(git rev-list --max-parents=0 main)" ]'
  t "Still on main with 6 commits" '[ "$(git branch --show-current)" = main ] && [ "$(git rev-list --count main)" = 6 ]'
}

setup_4(){ # .gitignore and untracking files
  newdir q4 && newrepo
  mkdir -p src node_modules/express node_modules/react
  printf 'console.log("app")\n' > src/index.js
  printf '{ "name": "shop" }\n' > package.json
  printf 'API_KEY=sk_live_123\n' > .env
  cm "Initial commit"
  printf 'module.exports = {}\n' > src/util.js
  printf '// express\n' > node_modules/express/index.js
  printf '// react\n' > node_modules/react/index.js
  printf 'GET / 200\n' > server.log
  printf 'debug on\n' > debug.log
}
check_4(){
  cd "$ROOT/q4" 2>/dev/null || { echo "Run: bash practice.sh setup 4"; exit 1; }
  t ".gitignore is committed" 'git cat-file -e HEAD:.gitignore'
  t "node_modules and logs are ignored" 'git check-ignore -q node_modules/express/index.js && git check-ignore -q server.log && git check-ignore -q debug.log'
  t ".env is no longer tracked" '! git ls-files --error-unmatch .env'
  t ".env still exists on disk" '[ -f .env ]'
  t "src/util.js is committed" 'git cat-file -e HEAD:src/util.js'
  t "Done in one commit after Initial commit" '[ "$(git rev-list --count HEAD)" = 2 ]'
  t "Working tree is clean" '[ -z "$(git status --porcelain)" ]'
}

setup_5(){ # Creating and switching branches
  newdir q5 && newrepo
  printf '<h1>Home</h1>\n' > index.html; cm "Create homepage"
  printf 'body { margin: 0 }\n' > style.css; cm "Add styles"
  git tag start-point
}
check_5(){
  cd "$ROOT/q5" 2>/dev/null || { echo "Run: bash practice.sh setup 5"; exit 1; }
  t "feature/login has a commit adding login.html" 'git cat-file -e feature/login:login.html && git merge-base --is-ancestor main feature/login'
  t "feature/navbar starts from main and has a commit" 'git merge-base --is-ancestor start-point feature/navbar && [ "$(git rev-parse feature/navbar)" != "$(git rev-parse start-point)" ]'
  t "feature/navbar does not contain login.html" '! git cat-file -e feature/navbar:login.html'
  t "main has not moved" '[ "$(git rev-parse main)" = "$(git rev-parse start-point)" ]'
  t "You are on main with a clean tree" '[ "$(git branch --show-current)" = main ] && [ -z "$(git status --porcelain)" ]'
}

setup_6(){ # Merging: fast-forward and three-way
  newdir q6 && newrepo
  printf '<h1>Home</h1>\n' > index.html; cm "Create site"
  printf '<h1>About</h1>\n' > about.html; cm "Add about page"
  git switch -q -c feature/search; printf 'function search() {}\n' > search.js; cm "Add search box"
  git switch -q main; git switch -q -c feature/footer; printf '<footer>(c) 2026</footer>\n' > footer.html; cm "Add footer"
  git switch -q main
  git tag -f search-tip feature/search >/dev/null; git tag -f footer-tip feature/footer >/dev/null
}
check_6(){
  cd "$ROOT/q6" 2>/dev/null || { echo "Run: bash practice.sh setup 6"; exit 1; }
  t "main contains both features" 'git merge-base --is-ancestor search-tip main && git merge-base --is-ancestor footer-tip main'
  t "feature/search was fast-forwarded" 'git rev-list --first-parent main | grep -q "$(git rev-parse search-tip)"'
  t "A merge commit joins feature/footer" '[ "$(git rev-list --merges main | wc -l | tr -d " ")" -ge 1 ]'
  t "Both feature branches deleted" '! git show-ref --verify -q refs/heads/feature/search && ! git show-ref --verify -q refs/heads/feature/footer'
  t "On main with a clean tree" '[ "$(git branch --show-current)" = main ] && [ -z "$(git status --porcelain)" ]'
}

setup_7(){ # Resolving a merge conflict
  newdir q7 && newrepo
  printf '<html>\n<h1>Welcome</h1>\n<p>Learn Git by doing.</p>\n</html>\n' > index.html; cm "Create homepage"
  git switch -q -c update-title
  printf '<html>\n<h1>Hello, Git learners</h1>\n<p>Learn Git by doing.</p>\n</html>\n' > index.html
  printf '<h1>About us</h1>\n' > about.html; cm "Friendlier title and about page"
  git switch -q main
  printf '<html>\n<h1>Welcome to our site</h1>\n<p>Learn Git by doing.</p>\n</html>\n' > index.html; cm "Update title"
}
check_7(){
  cd "$ROOT/q7" 2>/dev/null || { echo "Run: bash practice.sh setup 7"; exit 1; }
  t "Merge finished" '! git rev-parse -q --verify MERGE_HEAD'
  t "main has a merge commit including update-title" '[ "$(git rev-list --parents -n1 main | wc -w | tr -d " ")" = 3 ] && git merge-base --is-ancestor update-title main'
  t "No conflict markers left" '! git show main:index.html | grep -qE "^(<<<<<<<|=======|>>>>>>>)"'
  t "Headline is <h1>Welcome, Git learners</h1>" 'git show main:index.html | grep -qx "<h1>Welcome, Git learners</h1>"'
  t "about.html is there" 'git cat-file -e main:about.html'
  t "Working tree is clean" '[ -z "$(git status --porcelain)" ]'
}

setup_8(){ # Undoing commits: reset, amend and revert
  newdir q8 && newrepo
  printf '# Weather app\n' > README.md; printf 'app()\n' > app.js; cm "Create app"
  printf 'track()\n' > analytics.js; cm "Add broken analytics"
  git tag analytics-commit
  printf '# Weather app\nShows the forcast.\n' > README.md; cm "Update README"
  printf '# Weather app\nShows the forecast.\n' > README.md; cm "Fix typpo in README"
  printf 'try()\n' > experiment.js; cm "WIP: experiment"
}
check_8(){
  cd "$ROOT/q8" 2>/dev/null || { echo "Run: bash practice.sh setup 8"; exit 1; }
  t "WIP: experiment is gone" '! git log --format=%s main | grep -q "WIP: experiment" && [ ! -f experiment.js ]'
  t "Message fixed to Fix typo in README" 'git log --format=%s main | grep -qx "Fix typo in README" && ! git log --format=%s main | grep -q typpo'
  t "Add broken analytics still in history" 'git merge-base --is-ancestor analytics-commit main'
  t "Reverted, analytics.js gone" 'git log --format=%s main | grep -q "^Revert \"Add broken analytics\"" && ! git cat-file -e main:analytics.js'
  t "Working tree is clean" '[ -z "$(git status --porcelain)" ]'
}

setup_9(){ # Stash: putting unfinished work aside
  newdir q9 && newrepo
  printf 'function getName(user) { return user.name }\n' > bug.js; printf 'renderHome()\n' > app.js; cm "Create app"
  git tag main-start
  git switch -q -c feature/profile
  printf 'renderHome()\nrenderProfile()\n' > app.js; cm "Start profile page"
  git tag feature-start
  printf 'renderHome()\nrenderProfile()\nrenderAvatar() // half done\n' > app.js
}
check_9(){
  cd "$ROOT/q9" 2>/dev/null || { echo "Run: bash practice.sh setup 9"; exit 1; }
  t "main has a new commit Fix crash" '[ "$(git log -1 --format=%s main)" = "Fix crash" ] && [ "$(git rev-parse main~1)" = "$(git rev-parse main-start)" ]'
  t "bug.js changed in that commit" '! git diff --quiet main-start main -- bug.js'
  t "Back on feature/profile, branch unchanged" '[ "$(git branch --show-current)" = feature/profile ] && [ "$(git rev-parse HEAD)" = "$(git rev-parse feature-start)" ]'
  t "Unfinished work restored" 'grep -q "renderAvatar" app.js'
  t "Stash is empty" '[ -z "$(git stash list)" ]'
}

setup_10(){ # Remotes: publishing your repository on GitHub
  newdir q10 && newrepo
  printf '# Portfolio\n' > README.md; cm "Create portfolio"
  printf '<h1>Projects</h1>\n' > projects.html; cm "Add projects page"
  printf 'body { font-family: sans-serif }\n' > style.css; cm "Add styles"
  URL=$(bare q10-portfolio)
  say "Your stand-in GitHub repository URL is: $URL"
}
check_10(){
  cd "$ROOT/q10" 2>/dev/null || { echo "Run: bash practice.sh setup 10"; exit 1; }
  t "Remote origin is set" 'git remote get-url origin | grep -q q10-portfolio'
  t "main pushed and tracking origin/main" '[ "$(git rev-parse main)" = "$(git ls-remote origin refs/heads/main | cut -f1)" ] && [ "$(git rev-parse --abbrev-ref main@{upstream})" = origin/main ]'
  t "feature/contact pushed with contact.html" 'git ls-remote --exit-code --heads origin feature/contact && git cat-file -e feature/contact:contact.html'
  t "feature/contact tracks origin/feature/contact" '[ "$(git rev-parse --abbrev-ref feature/contact@{upstream})" = origin/feature/contact ]'
}

setup_11(){ # Fetch, pull and a rejected push
  newdir q11
  URL=$(bare q11-team-app)
  seed="$(mktemp -d)"; git clone -q "$URL" "$seed/s" 2>/dev/null
  ( cd "$seed/s" && git config user.name Learner && git config user.email learner@example.com && git switch -q -c main 2>/dev/null; printf '# Team app\n' > README.md && printf '<h1>Home</h1>\n' > index.html && git add -A && git commit -q -m "Create app" && git push -q origin main ); rm -rf "$seed"
  git clone -q "$URL" . && git config user.name "Learner" && git config user.email "learner@example.com"
  as_teammate "$URL" pricing.html '<h1>Pricing</h1>' "Add pricing page"
  printf '<form>contact</form>\n' > contact.html; cm "Add contact form"
}
check_11(){
  cd "$ROOT/q11" 2>/dev/null || { echo "Run: bash practice.sh setup 11"; exit 1; }
  git fetch -q
  t "Ana's commit is on GitHub" 'git log --format=%s origin/main | grep -qx "Add pricing page"'
  t "Your contact form is on GitHub" 'git cat-file -e origin/main:contact.html'
  t "Local main matches GitHub" '[ "$(git rev-parse main)" = "$(git rev-parse origin/main)" ]'
  t "Clean, nothing in progress" '[ -z "$(git status --porcelain)" ] && ! git rev-parse -q --verify MERGE_HEAD && [ ! -d .git/rebase-merge ]'
}

setup_12(){ # Issues and pull requests: the GitHub flow
  command -v gh >/dev/null || { echo "Install the GitHub CLI first: brew install gh && gh auth login"; exit 1; }
  gh auth status >/dev/null 2>&1 || { echo "Log in first: gh auth login"; exit 1; }
  newdir q12 && newrepo
  printf '# Notes app\n' > README.md; printf 'body { color: #222 }\n' > style.css; cm "Create notes app"
  gh repo create git-practice-pr --private --source=. --remote=origin --push
  gh issue create --title "Add dark mode" --body "Night owls want a dark theme."
}
check_12(){
  cd "$ROOT/q12" 2>/dev/null || { echo "Run: bash practice.sh setup 12"; exit 1; }
  t "A PR from feature/dark-mode was merged" '[ "$(gh pr list --state merged --head feature/dark-mode --json number --jq length)" -ge 1 ]'
  t "Issue #1 is closed" '[ "$(gh issue view 1 --json state --jq .state)" = CLOSED ]'
  t "Branch deleted on GitHub" '! git ls-remote --exit-code --heads origin feature/dark-mode'
  t "Local main is up to date and has dark.css" 'git fetch -q && [ "$(git rev-parse main)" = "$(git rev-parse origin/main)" ] && git cat-file -e main:dark.css'
}

setup_13(){ # Rebase and cherry-pick
  newdir q13 && newrepo
  printf 'app()\n' > app.js; printf 'header v1\n' > header.html; printf 'function utils(x) { return x.value }\n' > utils.js; cm "Create app"
  git switch -q -c feature/cart
  printf 'class Cart {}\n' > cart.js; cm "Add cart model"
  printf 'renderCart()\n' > cart-view.js; cm "Add cart view"
  git switch -q main; printf 'header v2\n' > header.html; cm "Update header"; git tag update-header
  git switch -q -c experimental
  printf 'layout v2\n' > layout.css; cm "Try new layout"
  printf 'function utils(x) { return x ? x.value : null }\n' > utils.js; cm "Fix null check in utils"
  printf 'layout v3\n' > layout.css; cm "More layout experiments"
  git tag experimental-start
  git switch -q main
}
check_13(){
  cd "$ROOT/q13" 2>/dev/null || { echo "Run: bash practice.sh setup 13"; exit 1; }
  t "feature/cart starts from Update header" 'git merge-base --is-ancestor update-header feature/cart'
  t "feature/cart history is straight" '[ -z "$(git rev-list --merges feature/cart)" ]'
  t "Cart files kept" 'git cat-file -e feature/cart:cart.js && git cat-file -e feature/cart:cart-view.js'
  t "main has the null-check fix" '[ "$(git log -1 --format=%s main)" = "Fix null check in utils" ] && git show main:utils.js | grep -q "x ? x.value : null"'
  t "No layout.css on main" '! git cat-file -e main:layout.css'
  t "experimental untouched" '[ "$(git rev-parse experimental)" = "$(git rev-parse experimental-start)" ]'
  t "Clean, nothing in progress" '[ -z "$(git status --porcelain)" ] && [ ! -d .git/rebase-merge ] && [ ! -d .git/rebase-apply ]'
}

setup_14(){ # Forks and keeping them in sync
  newdir q14
  UP=$(bare q14-upstream)
  seed="$(mktemp -d)"; git clone -q "$UP" "$seed/s" 2>/dev/null
  ( cd "$seed/s" && git config user.name Octo && git config user.email octo@example.com && git switch -q -c main 2>/dev/null; printf '# Awesome Git\n- Pro Git book\n' > README.md && git add -A && git commit -q -m "Create list" && printf -- '- Learn Git Branching\n' >> README.md && git commit -qam "Add tutorials" && git push -q origin main ); rm -rf "$seed"
  git clone -q --bare "$UP" "$ROOT/remotes/q14-fork.git"
  git clone -q "$ROOT/remotes/q14-fork.git" . && git config user.name "Learner" && git config user.email "learner@example.com"
  as_teammate "$UP" CHEATSHEET.md '- Git cheat sheet' "Add cheat sheets"
  as_teammate "$UP" CLIENTS.md '- GUI clients' "Add GUI clients"
  say "upstream (the original) URL: $UP"
}
check_14(){
  cd "$ROOT/q14" 2>/dev/null || { echo "Run: bash practice.sh setup 14"; exit 1; }
  t "Remote upstream is set" 'git remote get-url upstream | grep -q q14-upstream'
  t "origin is still your fork" 'git remote get-url origin | grep -q q14-fork'
  t "Local main includes upstream commits" 'git fetch -q upstream && git merge-base --is-ancestor upstream/main main'
  t "Your fork is updated" 'git fetch -q origin && [ "$(git rev-parse main)" = "$(git rev-parse origin/main)" ]'
}

setup_15(){ # Getting help, configuring Git and creating aliases
  newdir q15 && git init -q -b main
  printf '<h1>Team site</h1>\n' > index.html; printf 'body { margin: 0 }\n' > style.css
  git add -A && git -c user.name=Sam -c user.email=sam@example.com commit -q -m "Create team site"
  printf '<h1>Team site</h1><p>Welcome!</p>\n' > index.html; printf '<h1>About us</h1>\n' > about.html
}
check_15(){
  cd "$ROOT/q15" 2>/dev/null || { echo "Run: bash practice.sh setup 15"; exit 1; }
  t "Global user.name and user.email are set" '[ -n "$(git config --global user.name)" ] && [ -n "$(git config --global user.email)" ]'
  t "This repository has its own user.email, different from the global one" 'L=$(git config --local user.email) && [ -n "$L" ] && [ "$L" != "$(git config --global user.email)" ]'
  t "Global aliases br and st" '[ "$(git config --global alias.br)" = branch ] && [ "$(git config --global alias.st)" = status ]'
  t "Global alias ac" 'git config --global alias.ac | grep -Eq "^!git add -A && git commit -m *$"'
  t "Last commit is Update homepage, with the local email" '[ "$(git log -1 --format=%s)" = "Update homepage" ] && [ "$(git log -1 --format=%ae)" = "$(git config --local user.email)" ]'
  t "Everything committed, including about.html" '[ -z "$(git status --porcelain)" ] && git cat-file -e HEAD:about.html'
}

setup_16(){ # Staging with precision: dry runs, unstaging and partial commits
  newdir q16 && newrepo
  printf 'function login() { return false }\n' > app.js; printf 'body { color: black }\n' > style.css; printf '# Shop\n' > README.md; cm "Create shop"
  printf 'function login() { return true }\n' > app.js; printf 'body { color: #222 }\n' > style.css; printf 'remember: ask Ana about prices\n' > notes.txt
}
check_16(){
  cd "$ROOT/q16" 2>/dev/null || { echo "Run: bash practice.sh setup 16"; exit 1; }
  t '"Fix login bug" changes only app.js' 'C=$(git log --format=%H --grep="^Fix login bug$" -n1) && [ -n "$C" ] && [ "$(git diff-tree --no-commit-id --name-only -r $C)" = app.js ]'
  t '"Tweak styles" is the latest commit and changes only style.css' '[ "$(git log -1 --format=%s)" = "Tweak styles" ] && [ "$(git diff-tree --no-commit-id --name-only -r HEAD)" = style.css ]'
  t "notes.txt is untracked and nothing else is pending" '[ "$(git status --porcelain)" = "?? notes.txt" ]'
}

setup_17(){ # Rewinding commits, renaming and removing files
  newdir q17 && newrepo
  printf '<h1>Home</h1>\n' > index.html; printf '<h1>About</h1>\n' > about.htm; printf 'PNG-old-logo\n' > old-logo.png; cm "Create site"
  printf '<form>Contact us</form>\n' > contact.html; cm "Add contact form"
  printf "console.log('debug')\n" > debug.js; cm "WIP: debug logging"
}
check_17(){
  cd "$ROOT/q17" 2>/dev/null || { echo "Run: bash practice.sh setup 17"; exit 1; }
  t "History is Create site, Add contact page, Rename about page and remove old logo" '[ "$(git log --format=%s | paste -sd "|" -)" = "Rename about page and remove old logo|Add contact page|Create site" ]'
  t "debug.js is gone" '[ ! -e debug.js ]'
  t '"Add contact page" adds contact.html' '[ "$(git diff-tree --no-commit-id --name-only -r HEAD~1)" = contact.html ]'
  t "about.html replaces about.htm, old-logo.png removed" 'git cat-file -e HEAD:about.html && ! git cat-file -e HEAD:about.htm 2>/dev/null && ! git cat-file -e HEAD:old-logo.png 2>/dev/null'
  t "Working tree is clean" '[ -z "$(git status --porcelain)" ]'
}

setup_18(){ # Inspecting a repository: blame, diff, ls-tree and friends
  newdir q18
  URL=$(bare q18-shop)
  tmp="$(mktemp -d)"; git clone -q "$URL" "$tmp/s" 2>/dev/null; cd "$tmp/s" || exit 1; git checkout -q -b main
  as(){ git -c user.name="$1" -c user.email="$(echo "$1" | tr A-Z a-z)@example.com" commit -q -m "$2"; }
  printf 'const shop = "Shop";\nconst currency = "EUR";\nconst taxRate = 0.2;\n' > config.js; printf '# Shop\n' > README.md
  printf '%s\n' '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#0a5cff"/></svg>' > logo.svg
  git add -A && as Ana "Create shop"
  printf 'const shop = "Shop";\nconst currency = "USD";\nconst taxRate = 0.2;\n' > config.js; git add -A && as Ben "Switch to dollars"
  printf 'const shop = "Shop";\nconst currency = "USD";\nconst taxRate = 0.21;\n' > config.js; printf 'export const cart = [];\n' > cart.js; git add -A && as Cara "Update tax rate and add cart"
  git push -q origin main
  git checkout -q -b feature/api; printf 'export const get = (u) => fetch(u);\n' > api.js; git add -A && as Dev "Add API client"; git push -q origin feature/api
  git checkout -q main; git checkout -q -b hotfix/checkout-total; printf 'export const cart = [];\nexport const total = c => c.reduce((a, b) => a + b, 0);\n' > cart.js; git add -A && as Ana "Fix checkout total"; git push -q origin hotfix/checkout-total
  cd "$ROOT/q18" && rm -rf "$tmp"
  git clone -q "$URL" . && git config user.name "Learner" && git config user.email "learner@example.com"
}
check_18(){
  cd "$ROOT/q18" 2>/dev/null || { echo "Run: bash practice.sh setup 18"; exit 1; }
  A(){ sed -n "$1p" answers.txt 2>/dev/null | tr A-Z a-z; }
  t "Answer 1: who last changed line 2 of config.js" 'A 1 | grep -q "$(git blame --porcelain -L 2,2 config.js | sed -n "s/^author //p" | tr A-Z a-z)"'
  t "Answer 2: the file feature/api adds" 'A 2 | grep -q "$(git diff --name-only main origin/feature/api)"'
  t "Answer 3: size of logo.svg on main" 'A 3 | grep -qw "$(git cat-file -s main:logo.svg)"'
  t "Answer 4: the hotfix branch" 'A 4 | grep -q "$(git branch -r | sed -n "s|^ *origin/\(hotfix/.*\)|\1|p" | tr A-Z a-z)"'
  t "answers.txt is not committed" '! git cat-file -e HEAD:answers.txt 2>/dev/null'
}

setup_19(){ # Starting a project from scratch and pushing it to GitHub
  newdir q19
  URL=$(bare q19-remote_start)
  say "Your stand-in GitHub URL (use it instead of https://github.com/you/remote_start.git): $URL"
}
check_19(){
  cd "$ROOT/q19" 2>/dev/null || { echo "Run: bash practice.sh setup 19"; exit 1; }
  t "A repository with a main branch and no master" '[ -d .git ] && git rev-parse -q --verify refs/heads/main >/dev/null && ! git rev-parse -q --verify refs/heads/master >/dev/null'
  t 'First commit is "first commit" with README.md' '[ "$(git log --reverse --format=%s main | head -1)" = "first commit" ] && git show "$(git rev-list --max-parents=0 main)":README.md | grep -q "remote_start"'
  t "origin is set and main tracks origin/main" 'git remote get-url origin | grep -q q19-remote_start && [ "$(git rev-parse --abbrev-ref main@{upstream})" = origin/main ]'
  t "The remote has at least two commits and matches main" '[ "$(git rev-list --count main)" -ge 2 ] && [ "$(git rev-parse main)" = "$(git ls-remote origin refs/heads/main | cut -f1)" ]'
}

setup_20(){ # The GitHub CLI: repositories, issues and pull requests from the terminal
  command -v gh >/dev/null || { echo "Install the GitHub CLI first: brew install gh && gh auth login"; exit 1; }
  gh auth status >/dev/null 2>&1 || { echo "Log in first: gh auth login"; exit 1; }
  for r in git-practice-bash git-practice-ghcli; do gh repo view "$r" >/dev/null 2>&1 && { echo "$r already exists on GitHub. Delete it first: gh repo delete $r"; exit 1; }; done
  newdir q20
  mkdir -p "$ROOT/q20-seed" && cd "$ROOT/q20-seed" && rm -rf .git ./* && newrepo
  printf '#!/bin/sh\ncp -r ~/docs /backup\necho "Bakup done"\n' > backup.sh; printf '# bash\nHandy shell scripts.\n' > README.md; cm "Add backup script"
  printf '#!/bin/sh\nrm -rf ~/tmp/*\n' > clean.sh; cm "Add clean script"
  gh repo create git-practice-bash --private --source=. --remote=origin --push
  gh issue create --title 'backup.sh prints "Bakup done"' --body 'Typo in the final message: it should say "Backup done".'
  cd "$ROOT" && rm -rf "$ROOT/q20-seed"
  say "Now: cd $ROOT/q20 and follow the task (clone git-practice-bash here)."
}
check_20(){
  cd "$ROOT/q20" 2>/dev/null || { echo "Run: bash practice.sh setup 20"; exit 1; }
  t "git-practice-ghcli exists on GitHub" 'gh repo view git-practice-ghcli >/dev/null'
  t "git-practice-bash is cloned here" 'git -C git-practice-bash remote get-url origin | grep -q git-practice-bash'
  t "A PR from fix-typo was squash-merged" 'cd git-practice-bash && [ "$(gh pr list --state merged --head fix-typo --json number --jq length)" -ge 1 ] && git fetch -q && [ "$(git rev-list --count --merges origin/main)" = 0 ]'
  t "backup.sh is fixed on main" 'cd git-practice-bash && git show origin/main:backup.sh | grep -q "Backup done"'
  t "Issue #1 is closed" 'cd git-practice-bash && [ "$(gh issue view 1 --json state --jq .state)" = CLOSED ]'
  t "fix-typo is deleted on GitHub and locally" 'cd git-practice-bash && ! git ls-remote --exit-code --heads origin fix-typo && ! git rev-parse -q --verify refs/heads/fix-typo'
}

usage(){ sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; }
case "${1:-}" in
  list) cat <<'EOF'
   1  Your first repository and commits
   2  Status, diff and restore: choosing what to commit
   3  Exploring history and tagging releases
   4  .gitignore and untracking files
   5  Creating and switching branches
   6  Merging: fast-forward and three-way
   7  Resolving a merge conflict
   8  Undoing commits: reset, amend and revert
   9  Stash: putting unfinished work aside
  10  Remotes: publishing your repository on GitHub
  11  Fetch, pull and a rejected push
  12  Issues and pull requests: the GitHub flow
  13  Rebase and cherry-pick
  14  Forks and keeping them in sync
  15  Getting help, configuring Git and creating aliases
  16  Staging with precision: dry runs, unstaging and partial commits
  17  Rewinding commits, renaming and removing files
  18  Inspecting a repository: blame, diff, ls-tree and friends
  19  Starting a project from scratch and pushing it to GitHub
  20  The GitHub CLI: repositories, issues and pull requests from the terminal
EOF
  ;;
  setup)
    n="${2:-}"; declare -F "setup_$n" >/dev/null || { usage; exit 1; }
    ( "setup_$n" ) || exit 1
    say "Ready: cd $ROOT/q$n"
    echo "Then follow the task on the exercise page and run: bash $0 check $n" ;;
  check)
    n="${2:-}"; declare -F "check_$n" >/dev/null || { usage; exit 1; }
    say "Checking exercise $n"
    "check_$n"
    if [ "$FAILED" = 0 ]; then say "All checks passed."; else say "Not there yet. Keep going!"; exit 1; fi ;;
  *) usage ;;
esac
