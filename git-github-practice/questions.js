/* Exercise data: concept, task, sample code, sandbox setup, automatic checks, hints, solution,
   and a matching real-repository setup/check (used to generate practice.sh). */
(function (G) {
'use strict';

const K = o => Object.keys(o || {});
const H = {
  tip: (s, b) => s.branches[b],
  hist: (s, ref) => { const id = s.resolve(ref || 'HEAD'); return id ? [...s.anc(id)].map(x => s.C[x]).sort((a, b) => b.seq - a.seq) : []; },
  msgs: (s, ref) => H.hist(s, ref).map(c => c.msg.split('\n')[0]),
  tree: (s, ref) => { const id = s.resolve(ref || 'HEAD'); return id ? s.C[id].tree : {}; },
  clean: s => { const c = s.changes(); return !s.op && !c.staged.length && !c.unstaged.length && !c.untracked.length && !c.conflicts.length; },
  changed: (s, id) => { const c = s.C[id]; if (!c) return []; const A = s.tree(c.parents[0]); return [...new Set(K(A).concat(K(c.tree)))].filter(p => A[p] !== c.tree[p]).sort(); },
  server: (s, key) => s.S[key],
  norm: m => String(m || '').trim().toLowerCase()
};

const Q = [];

/* 1 ─────────────────────────────────────────────── */
Q.push({
  id: 'first-commits', group: 'Basics', station: 'First commits',
  title: 'Your first repository and commits',
  concept: `
<p>A <b>repository</b> is a project folder that Git is watching. Running <code>git init</code> creates a hidden <code>.git</code> folder that holds the whole history.</p>
<p>Every change moves through <b>three areas</b>:</p>
<ol>
<li><b>Working directory</b>: the files you edit.</li>
<li><b>Staging area</b> (the "index"): the changes you have picked for the next snapshot, using <code>git add</code>.</li>
<li><b>Repository</b>: the permanent snapshots made by <code>git commit</code>. Each commit gets an ID (hash), an author, a message and a link to its parent.</li></ol>
<p>Staging lets you choose exactly what goes into each commit, so one commit can tell one clear story.</p>`,
  sample: `git init                       # start tracking this folder
git status                     # what changed? what is staged?
git add README.md              # stage one file
git add .                      # stage everything in this folder
git commit -m "Add README"     # save a snapshot with a message
git log --oneline              # list commits, newest first`,
  task: `
<p>This folder already has two files, <code>README.md</code> and <code>app.js</code>, but no repository yet.</p>
<ol><li>Turn the folder into a Git repository.</li>
<li>Make a first commit that contains <b>only</b> <code>README.md</code>.</li>
<li>Make a second commit that adds <code>app.js</code>.</li>
<li>Finish with a clean working tree (nothing left to commit).</li></ol>`,
  setup(s) { s.work = { 'README.md': '# My Project\n', 'app.js': 'console.log("hello");\n' }; },
  checks: [
    ['The folder is a Git repository', s => s.inited],
    ['main has exactly 2 commits', s => H.hist(s, 'main').length === 2],
    ['The first commit contains only README.md', s => { const h = H.hist(s, 'main'); return h.length >= 2 && K(h[h.length - 1].tree).join() === 'README.md'; }],
    ['The second commit adds app.js', s => { const h = H.hist(s, 'main'); return h.length >= 2 && H.changed(s, h[0].id).join() === 'app.js'; }],
    ['Working tree is clean', s => H.clean(s)]
  ],
  hints: [
    '<code>git add .</code> stages every file at once. Here you want to stage one file at a time: <code>git add README.md</code>.',
    'Run <code>git status</code> after each step. Files under "Changes to be committed" are the ones going into the next commit.',
    'Staged too much? <code>git restore --staged app.js</code> takes it out of the staging area without touching the file.'
  ],
  solution: `git init
git add README.md
git commit -m "Add README"
git add app.js
git commit -m "Add app"
git log --oneline`,
  explain: 'Staging one file before each commit gives you two small commits, each with a single purpose. <code>git log --oneline</code> should list them newest first.',
  real: {
    setup: String.raw`newdir q1
printf '# My Project\n' > README.md
printf 'console.log("hello");\n' > app.js
git config --global user.name >/dev/null || echo "Tip: set your identity first: git config --global user.name 'Your Name'"`,
    check: String.raw`t "The folder is a Git repository" '[ -d .git ]'
t "main has exactly 2 commits" '[ "$(git rev-list --count main)" = 2 ]'
t "The first commit contains only README.md" '[ "$(git ls-tree --name-only main~1)" = "README.md" ]'
t "The second commit adds app.js" '[ "$(git diff --name-only main~1 main)" = "app.js" ]'
t "Working tree is clean" '[ -d .git ] && [ -z "$(git status --porcelain)" ]'`
  }
});

/* 2 ─────────────────────────────────────────────── */
Q.push({
  id: 'status-diff-restore', group: 'Basics', station: 'Stage & restore',
  title: 'Status, diff and restore: choosing what to commit',
  concept: `
<p><code>git status</code> shows which area each change is in. <code>git diff</code> shows the actual lines:</p>
<ul><li><code>git diff</code>: changes you have <b>not</b> staged yet (working directory compared with staging area).</li>
<li><code>git diff --staged</code>: changes that <b>will</b> go into the next commit (staging area compared with the last commit).</li></ul>
<p><code>git restore</code> undoes changes before they are committed:</p>
<ul><li><code>git restore --staged file</code> <b>unstages</b> the file. Your edit stays in the file.</li>
<li><code>git restore file</code> <b>throws away</b> the edit in your working directory. This cannot be undone, so check with <code>git diff</code> first.</li></ul>`,
  sample: `git status -s                  # short status: M = modified, A = added, ?? = untracked
git diff                       # unstaged changes
git diff --staged              # staged changes
git restore --staged a.txt     # unstage, keep the edit
git restore a.txt              # discard the edit (careful!)`,
  task: `
<p>A teammate left this repository in a messy state:</p>
<ul><li><code>index.html</code> has a good edit that should be committed.</li>
<li><code>config.json</code> was <b>staged by mistake</b>. It turns on debug mode, so it must not be committed yet, but keep the edit in the file.</li>
<li><code>notes.txt</code> has scratch junk that should be thrown away.</li></ul>
<ol><li>Commit <b>only</b> the <code>index.html</code> change, with the message <code>Update homepage</code>.</li>
<li>Leave <code>config.json</code> modified but unstaged.</li>
<li>Restore <code>notes.txt</code> to its committed version.</li></ol>`,
  setup(s) {
    s.script(String.raw`git init
echo -e "<h1>My site</h1>\n<p>Welcome!</p>" > index.html
echo -e '{\n  "debug": false\n}' > config.json
echo "Ideas for later" > notes.txt
git add . && git commit -m "Initial site"
echo -e "<h1>My portfolio</h1>\n<p>Welcome!</p>" > index.html
echo -e '{\n  "debug": true\n}' > config.json
git add config.json
echo "asdfasdf scratch junk" >> notes.txt`);
    s.meta.base = s.resolve('HEAD');
  },
  checks: [
    ['The last commit message is "Update homepage"', s => H.norm(s.C[s.resolve('HEAD')].msg) === 'update homepage'],
    ['That commit changes index.html only, right after "Initial site"', s => { const id = s.resolve('HEAD'); return H.changed(s, id).join() === 'index.html' && s.C[id].parents[0] === s.meta.base; }],
    ['config.json is not staged', s => s.index['config.json'] === H.tree(s)['config.json']],
    ['config.json still contains your edit ("debug": true)', s => /"debug": true/.test(s.work['config.json'] || '')],
    ['notes.txt matches the committed version', s => s.work['notes.txt'] === H.tree(s)['notes.txt']]
  ],
  hints: [
    'Start with <code>git status</code>. <code>config.json</code> is already under "Changes to be committed", so if you commit now it goes in. Unstage it first.',
    '<code>git diff --staged</code> shows what would be committed right now. Run it again after each step.',
    'Order: <code>git restore --staged config.json</code>, then <code>git add index.html</code> and commit, then <code>git restore notes.txt</code>.'
  ],
  solution: `git status
git diff --staged                 # shows the debug change in config.json
git restore --staged config.json  # unstage it, the edit stays in the file
git add index.html
git commit -m "Update homepage"
git restore notes.txt             # throw away the scratch edit
git status                        # only config.json is left, unstaged`,
  explain: 'The staging area is a draft of your next commit. You can add to it and remove from it as often as you like before you commit.',
  real: {
    setup: String.raw`newdir q2 && newrepo
printf '<h1>My site</h1>\n<p>Welcome!</p>\n' > index.html
printf '{\n  "debug": false\n}\n' > config.json
printf 'Ideas for later\n' > notes.txt
cm "Initial site"
printf '<h1>My portfolio</h1>\n<p>Welcome!</p>\n' > index.html
printf '{\n  "debug": true\n}\n' > config.json
git add config.json
printf 'asdfasdf scratch junk\n' >> notes.txt`,
    check: String.raw`t "Last commit message is Update homepage" '[ "$(git log -1 --format=%s)" = "Update homepage" ]'
t "That commit changes index.html only" '[ "$(git diff --name-only HEAD~1 HEAD)" = "index.html" ] && [ "$(git log -1 --format=%s HEAD~1)" = "Initial site" ]'
t "config.json is not staged" 'git diff --cached --quiet -- config.json'
t "config.json still has your edit" 'grep -q "\"debug\": true" config.json'
t "notes.txt matches the committed version" 'git diff --quiet -- notes.txt'`
  }
});

/* 3 ─────────────────────────────────────────────── */
Q.push({
  id: 'history-tags', group: 'Basics', station: 'History & tags',
  title: 'Exploring history and tagging releases',
  concept: `
<p>Every commit has an ID such as <code>3f9a2c1</code>. You can also point at commits by position: <code>HEAD</code> is the commit you are on, <code>HEAD~1</code> is its parent, and <code>HEAD~3</code> is three commits back.</p>
<ul><li><code>git log --oneline</code> lists history. <code>git show &lt;id&gt;</code> shows one commit and its changes.</li>
<li>A <b>tag</b> is a permanent name for one commit, usually a release such as <code>v1.0</code>. Unlike a branch, a tag never moves.</li>
<li><b>Lightweight</b> tags are just a name. <b>Annotated</b> tags (<code>-a</code>) also store a message, an author and a date, and are the ones to use for releases.</li>
<li>Tags are not pushed automatically. Use <code>git push origin v1.0</code> or <code>git push --tags</code>.</li></ul>`,
  sample: `git log --oneline
git show HEAD~2                       # inspect the commit two steps back
git show HEAD:version.txt             # a file as it was in a commit
git tag v0.1 a1b2c3d                  # lightweight tag on a past commit
git tag -a v1.0 -m "First release"    # annotated tag on HEAD
git tag                               # list tags`,
  task: `
<p>This shop project has six commits. Before starting version 2.0, the team forgot to tag their releases.</p>
<ol><li>Find the commit where <code>version.txt</code> became <code>1.0.0</code>. Create an <b>annotated</b> tag <code>v1.0</code> on it with the message <code>Version 1.0</code>.</li>
<li>Create a <b>lightweight</b> tag <code>v0.1</code> on the very first commit.</li>
<li>Stay on <code>main</code> at its latest commit. Don't move any branch.</li></ol>`,
  setup(s) {
    s.script(String.raw`git init
echo "0.1.0" > version.txt
echo "# Shop" > README.md
git add . && git commit -m "Create project"
echo "<form>login</form>" > login.html
git add . && git commit -m "Add login page"
echo "<form>signup</form>" > signup.html
git add . && git commit -m "Add signup form"
echo "<form>signup (validated)</form>" > signup.html
git commit -am "Fix signup validation"
echo "1.0.0" > version.txt
git commit -am "Bump version to 1.0.0"
echo "<div>dashboard</div>" > dashboard.html
git add . && git commit -m "Start 2.0 dashboard"`);
    s.meta.v1 = s.resolve('HEAD~1'); s.meta.root = s.resolve('HEAD~5'); s.meta.tip = s.resolve('HEAD');
  },
  checks: [
    ['Tag v1.0 exists', s => !!s.tags['v1.0']],
    ['v1.0 is annotated', s => !!(s.tags['v1.0'] && s.tags['v1.0'].annotated)],
    ['v1.0 points to "Bump version to 1.0.0"', s => !!s.tags['v1.0'] && s.tags['v1.0'].id === s.meta.v1],
    ['v0.1 is a lightweight tag on the first commit', s => !!s.tags['v0.1'] && s.tags['v0.1'].id === s.meta.root && !s.tags['v0.1'].annotated],
    ['You are still on main at its latest commit', s => s.head.branch === 'main' && s.branches.main === s.meta.tip]
  ],
  hints: [
    '<code>git log --oneline</code> shows every message. Look for "Bump version". You can confirm with <code>git show &lt;id&gt;</code>.',
    'A tag can go on any commit: <code>git tag -a NAME &lt;commit&gt; -m "message"</code>. The commit can be an ID or a relative name like <code>HEAD~1</code>.',
    'The first commit is the last line of <code>git log --oneline</code>. With six commits that is also <code>HEAD~5</code>.'
  ],
  solution: `git log --oneline
git show HEAD~1                       # "Bump version to 1.0.0": version.txt -> 1.0.0
git tag -a v1.0 HEAD~1 -m "Version 1.0"
git tag v0.1 HEAD~5                   # the root commit "Create project"
git tag
git log --oneline                     # tags now appear next to their commits`,
  explain: 'Tagging never moves <code>HEAD</code> or any branch. It only adds a label, so your current work is untouched.',
  real: {
    setup: String.raw`newdir q3 && newrepo
printf '0.1.0\n' > version.txt; printf '# Shop\n' > README.md; cm "Create project"
printf '<form>login</form>\n' > login.html; cm "Add login page"
printf '<form>signup</form>\n' > signup.html; cm "Add signup form"
printf '<form>signup (validated)</form>\n' > signup.html; cm "Fix signup validation"
printf '1.0.0\n' > version.txt; cm "Bump version to 1.0.0"
printf '<div>dashboard</div>\n' > dashboard.html; cm "Start 2.0 dashboard"`,
    check: String.raw`t "Tag v1.0 is annotated" '[ "$(git cat-file -t v1.0)" = tag ]'
t "v1.0 points to Bump version to 1.0.0" '[ "$(git rev-parse v1.0^{commit})" = "$(git rev-parse main~1)" ]'
t "v0.1 is a lightweight tag on the first commit" '[ "$(git cat-file -t v0.1)" = commit ] && [ "$(git rev-parse v0.1)" = "$(git rev-list --max-parents=0 main)" ]'
t "Still on main with 6 commits" '[ "$(git branch --show-current)" = main ] && [ "$(git rev-list --count main)" = 6 ]'`
  }
});

/* 4 ─────────────────────────────────────────────── */
Q.push({
  id: 'gitignore', group: 'Basics', station: '.gitignore',
  title: '.gitignore and untracking files',
  concept: `
<p>Some files should never be committed: installed dependencies (<code>node_modules/</code>), build output, logs, and especially <b>secrets</b> such as <code>.env</code>.</p>
<p>A <code>.gitignore</code> file lists patterns, one per line. Git then ignores matching <b>untracked</b> files:</p>
<ul><li><code>node_modules/</code>: a whole folder (the trailing slash means "directory").</li>
<li><code>*.log</code>: any file ending in <code>.log</code>, in any folder.</li>
<li><code>.env</code>: one specific file. <code>!keep.log</code> re-includes a file that an earlier pattern excluded.</li></ul>
<p><b>The catch:</b> <code>.gitignore</code> has no effect on files that are already tracked. To stop tracking a committed file but keep it on disk, use <code>git rm --cached</code>. If a secret was ever pushed, also treat it as leaked and replace (rotate) it, because it is still in the history.</p>`,
  sample: `echo "node_modules/" > .gitignore     # > creates or overwrites the file
echo "*.log" >> .gitignore           # >> appends a line (quotes stop the shell expanding *)
cat .gitignore
git rm --cached .env                 # stop tracking, keep the file on disk
git status --ignored                 # (real git) also list ignored files`,
  task: `
<p>A Node.js project. Someone committed <code>.env</code> (with an API key!), and <code>git status</code> is full of dependency and log files.</p>
<ol><li>Create a <code>.gitignore</code> that ignores <code>node_modules/</code>, every <code>*.log</code> file, and <code>.env</code>.</li>
<li>Stop tracking <code>.env</code> without deleting your local copy.</li>
<li>In <b>one commit</b>, add <code>.gitignore</code>, the removal of <code>.env</code> from tracking, and the new file <code>src/util.js</code>.</li>
<li>End with a clean <code>git status</code>. Ignored files don't count.</li></ol>`,
  setup(s) {
    s.script(String.raw`git init
echo 'console.log("app")' > src/index.js
echo '{ "name": "shop" }' > package.json
echo "API_KEY=sk_live_123" > .env
git add . && git commit -m "Initial commit"
echo "module.exports = {}" > src/util.js
echo "// express" > node_modules/express/index.js
echo "// react" > node_modules/react/index.js
echo "GET / 200" > server.log
echo "debug on" > debug.log`);
    s.meta.base = s.resolve('HEAD');
  },
  checks: [
    ['.gitignore is committed', s => H.tree(s)['.gitignore'] !== undefined],
    ['node_modules/ is ignored and not committed', s => s.ignored('node_modules/express/index.js') && !K(H.tree(s)).some(p => p.startsWith('node_modules/'))],
    ['*.log files are ignored and not committed', s => s.ignored('server.log') && s.ignored('debug.log') && !K(H.tree(s)).some(p => p.endsWith('.log'))],
    ['.env is no longer tracked', s => s.index['.env'] === undefined && H.tree(s)['.env'] === undefined],
    ['.env still exists on disk', s => s.work['.env'] !== undefined],
    ['src/util.js is committed', s => H.tree(s)['src/util.js'] !== undefined],
    ['Everything was done in one new commit', s => s.C[s.resolve('HEAD')].parents[0] === s.meta.base],
    ['Working tree is clean', s => H.clean(s)]
  ],
  hints: [
    'Build the file one line at a time: <code>echo "node_modules/" > .gitignore</code>, then <code>echo "*.log" >> .gitignore</code> and <code>echo ".env" >> .gitignore</code>. Or open it in the editor with <code>nano .gitignore</code>.',
    'After creating <code>.gitignore</code>, run <code>git status</code>. The dependency and log files disappear, but <code>.env</code> is still tracked, so the ignore rule doesn\'t apply to it yet.',
    '<code>git rm --cached .env</code> stages the removal of <code>.env</code> and keeps the file on disk. Then <code>git add .</code> and commit once.'
  ],
  solution: `echo "node_modules/" > .gitignore
echo "*.log" >> .gitignore
echo ".env" >> .gitignore
git status                  # logs and node_modules are gone from the list
git rm --cached .env        # untrack it, keep the local file
git add .                   # stages .gitignore and src/util.js
git commit -m "Ignore dependencies, logs and secrets"
git status                  # clean
ls -a                       # .env is still on disk`,
  explain: 'The key secret is still in the first commit, so anyone with the repository can read it. In real life, revoke that key and issue a new one.',
  real: {
    setup: String.raw`newdir q4 && newrepo
mkdir -p src node_modules/express node_modules/react
printf 'console.log("app")\n' > src/index.js
printf '{ "name": "shop" }\n' > package.json
printf 'API_KEY=sk_live_123\n' > .env
cm "Initial commit"
printf 'module.exports = {}\n' > src/util.js
printf '// express\n' > node_modules/express/index.js
printf '// react\n' > node_modules/react/index.js
printf 'GET / 200\n' > server.log
printf 'debug on\n' > debug.log`,
    check: String.raw`t ".gitignore is committed" 'git cat-file -e HEAD:.gitignore'
t "node_modules and logs are ignored" 'git check-ignore -q node_modules/express/index.js && git check-ignore -q server.log && git check-ignore -q debug.log'
t ".env is no longer tracked" '! git ls-files --error-unmatch .env'
t ".env still exists on disk" '[ -f .env ]'
t "src/util.js is committed" 'git cat-file -e HEAD:src/util.js'
t "Done in one commit after Initial commit" '[ "$(git rev-list --count HEAD)" = 2 ]'
t "Working tree is clean" '[ -z "$(git status --porcelain)" ]'`
  }
});

/* 5 ─────────────────────────────────────────────── */
Q.push({
  id: 'branches', group: 'Branching', station: 'Branches',
  title: 'Creating and switching branches',
  concept: `
<p>A <b>branch</b> is a lightweight, movable label that points at a commit. When you commit, the branch you are on moves forward to the new commit. Other branches stay where they are.</p>
<p><b>HEAD</b> marks where you are: usually it points at a branch, such as <code>HEAD → main</code>.</p>
<p>Branches let you work on several things at once (a feature, a bug fix, an experiment) without mixing them. Creating one is almost free, so make one for every task.</p>
<p><code>git switch</code> is the modern command for moving between branches. You will also see the older <code>git checkout</code>, which does the same job and more.</p>`,
  sample: `git branch                       # list branches (* = current)
git switch -c feature/login      # create a branch and switch to it
git switch main                  # go back to main
git switch -c fix main           # create "fix" starting from main, wherever you are
git branch -d fix                # delete a branch that has been merged
git checkout -b feature/x        # older equivalent of switch -c`,
  task: `
<p>Two people are going to work in parallel on this website.</p>
<ol><li>Create the branch <code>feature/login</code> from <code>main</code>. Add a file <code>login.html</code> and commit it there.</li>
<li>Create a second branch <code>feature/navbar</code>, also starting from <b>main</b> (not from <code>feature/login</code>!). Make at least one commit on it, for example changing <code>index.html</code>.</li>
<li>Switch back to <code>main</code>. <code>main</code> itself must not change.</li></ol>
<p>Watch the commit graph: each branch should go off <code>main</code> on its own line.</p>`,
  setup(s) {
    s.script(String.raw`git init
echo "<h1>Home</h1>" > index.html
git add . && git commit -m "Create homepage"
echo "body { margin: 0 }" > style.css
git add . && git commit -m "Add styles"`);
    s.meta.main = s.resolve('main');
  },
  checks: [
    ['feature/login exists', s => !!s.branches['feature/login']],
    ['feature/login has a commit that adds login.html', s => { const t = s.branches['feature/login']; return !!t && t !== s.meta.main && s.isAnc(s.meta.main, t) && s.tree(t)['login.html'] !== undefined; }],
    ['feature/navbar starts from main and has its own commit', s => { const t = s.branches['feature/navbar']; return !!t && t !== s.meta.main && s.isAnc(s.meta.main, t); }],
    ['feature/navbar does not contain login.html', s => { const t = s.branches['feature/navbar']; return !!t && s.tree(t)['login.html'] === undefined; }],
    ['main has not moved', s => s.branches.main === s.meta.main],
    ['You are back on main with a clean tree', s => s.head.branch === 'main' && H.clean(s)]
  ],
  hints: [
    '<code>git switch -c feature/login</code> creates the branch at your current commit and moves you onto it.',
    'If you are still on <code>feature/login</code> when you create the second branch, it will start from there. Either switch to <code>main</code> first, or name the starting point: <code>git switch -c feature/navbar main</code>.',
    'Use <code>git log --oneline --all</code> or the graph to check where each branch points.'
  ],
  solution: `git switch -c feature/login
echo "<form>login</form>" > login.html
git add login.html
git commit -m "Add login page"
git switch -c feature/navbar main      # start from main, not from here
echo "<nav>Home | Login</nav>" >> index.html
git commit -am "Add navbar"
git switch main
git log --oneline --all`,
  explain: 'When you switch branches, Git rewrites your working directory to match that branch. <code>login.html</code> disappears on <code>main</code> and comes back on <code>feature/login</code>.',
  real: {
    setup: String.raw`newdir q5 && newrepo
printf '<h1>Home</h1>\n' > index.html; cm "Create homepage"
printf 'body { margin: 0 }\n' > style.css; cm "Add styles"
git tag start-point`,
    check: String.raw`t "feature/login has a commit adding login.html" 'git cat-file -e feature/login:login.html && git merge-base --is-ancestor main feature/login'
t "feature/navbar starts from main and has a commit" 'git merge-base --is-ancestor start-point feature/navbar && [ "$(git rev-parse feature/navbar)" != "$(git rev-parse start-point)" ]'
t "feature/navbar does not contain login.html" '! git cat-file -e feature/navbar:login.html'
t "main has not moved" '[ "$(git rev-parse main)" = "$(git rev-parse start-point)" ]'
t "You are on main with a clean tree" '[ "$(git branch --show-current)" = main ] && [ -z "$(git status --porcelain)" ]'`
  }
});

/* 6 ─────────────────────────────────────────────── */
Q.push({
  id: 'merging', group: 'Branching', station: 'Merging',
  title: 'Merging: fast-forward and three-way',
  concept: `
<p><code>git merge X</code> brings the commits from branch <code>X</code> into the branch you are on. There are two cases:</p>
<ul><li><b>Fast-forward</b>: your branch hasn't moved since <code>X</code> started, so Git just slides your branch label forward to <code>X</code>'s latest commit. No new commit is made and history stays a straight line.</li>
<li><b>Three-way merge</b>: both branches have new commits. Git compares both tips with their common ancestor and creates a <b>merge commit</b> with two parents.</li></ul>
<p><code>--no-ff</code> forces a merge commit even when a fast-forward is possible, which some teams use to record that a feature happened. When a branch is merged, delete it with <code>git branch -d</code>. Git refuses if the branch still has unmerged work.</p>`,
  sample: `git switch main
git merge feature/a          # fast-forward if possible
git merge feature/b          # creates a merge commit if both moved
git merge --no-ff feature/c  # always create a merge commit
git branch -d feature/a      # delete merged branches
git log --oneline --graph --all`,
  task: `
<p>Two finished features are waiting: <code>feature/search</code> and <code>feature/footer</code>. Both started from the latest <code>main</code>.</p>
<ol><li>On <code>main</code>, merge <code>feature/search</code> first. It should <b>fast-forward</b>.</li>
<li>Then merge <code>feature/footer</code>. Now <code>main</code> has moved, so Git has to create a <b>merge commit</b>.</li>
<li>Delete both feature branches.</li></ol>`,
  setup(s) {
    s.script(String.raw`git init
echo "<h1>Home</h1>" > index.html
git add . && git commit -m "Create site"
echo "<h1>About</h1>" > about.html
git add . && git commit -m "Add about page"
git switch -c feature/search
echo "function search() {}" > search.js
git add . && git commit -m "Add search box"
git switch main
git switch -c feature/footer
echo "<footer>(c) 2026</footer>" > footer.html
git add . && git commit -m "Add footer"
git switch main`);
    s.meta.search = s.branches['feature/search']; s.meta.footer = s.branches['feature/footer'];
  },
  checks: [
    ['main contains "Add search box"', s => s.isAnc(s.meta.search, s.branches.main)],
    ['feature/search was fast-forwarded (its commit sits directly on main)', s => !!s.branches.main && s.firstParents(s.branches.main).includes(s.meta.search)],
    ['main contains "Add footer"', s => s.isAnc(s.meta.footer, s.branches.main)],
    ['A merge commit joins feature/footer into main', s => H.hist(s, 'main').some(c => c.parents.length === 2 && c.parents[1] === s.meta.footer)],
    ['Both feature branches are deleted', s => !s.branches['feature/search'] && !s.branches['feature/footer']],
    ['You are on main with a clean tree', s => s.head.branch === 'main' && H.clean(s)]
  ],
  hints: [
    'Merge in the order given. <code>git merge feature/search</code> should print "Fast-forward".',
    'The second merge creates a merge commit with a default message. In this simulator it is accepted automatically, while real Git opens an editor unless you pass <code>-m</code>.',
    'Merged branches can be deleted safely with <code>git branch -d name</code> (lower-case d).'
  ],
  solution: `git merge feature/search        # Fast-forward
git merge feature/footer        # Merge made by the 'ort' strategy
git branch -d feature/search
git branch -d feature/footer
git log --oneline --graph`,
  explain: 'In the graph, the search commit sits on main\'s line, while the footer commit joins main through a merge commit that has two parents.',
  real: {
    setup: String.raw`newdir q6 && newrepo
printf '<h1>Home</h1>\n' > index.html; cm "Create site"
printf '<h1>About</h1>\n' > about.html; cm "Add about page"
git switch -q -c feature/search; printf 'function search() {}\n' > search.js; cm "Add search box"
git switch -q main; git switch -q -c feature/footer; printf '<footer>(c) 2026</footer>\n' > footer.html; cm "Add footer"
git switch -q main
git tag -f search-tip feature/search >/dev/null; git tag -f footer-tip feature/footer >/dev/null`,
    check: String.raw`t "main contains both features" 'git merge-base --is-ancestor search-tip main && git merge-base --is-ancestor footer-tip main'
t "feature/search was fast-forwarded" 'git rev-list --first-parent main | grep -q "$(git rev-parse search-tip)"'
t "A merge commit joins feature/footer" '[ "$(git rev-list --merges main | wc -l | tr -d " ")" -ge 1 ]'
t "Both feature branches deleted" '! git show-ref --verify -q refs/heads/feature/search && ! git show-ref --verify -q refs/heads/feature/footer'
t "On main with a clean tree" '[ "$(git branch --show-current)" = main ] && [ -z "$(git status --porcelain)" ]'`
  }
});

/* 7 ─────────────────────────────────────────────── */
Q.push({
  id: 'conflicts', group: 'Branching', station: 'Conflicts',
  title: 'Resolving a merge conflict',
  concept: `
<p>A <b>conflict</b> happens when both branches changed the <b>same lines</b> in different ways. Git can't guess which version is right, so it pauses the merge and writes both versions into the file between markers:</p>
<pre class="mini">&lt;&lt;&lt;&lt;&lt;&lt;&lt; HEAD
your branch's version
=======
the other branch's version
&gt;&gt;&gt;&gt;&gt;&gt;&gt; other-branch</pre>
<p>To resolve it:</p>
<ol><li>Edit the file so it reads the way you want, and delete all three marker lines.</li>
<li>Mark it as resolved with <code>git add file</code>.</li>
<li>Finish with <code>git commit</code>.</li></ol>
<p>Changes in other files, or in other parts of the same file, are merged automatically. If you want to start over, <code>git merge --abort</code> puts everything back.</p>`,
  sample: `git merge update-title     # CONFLICT (content): Merge conflict in index.html
git status                 # lists "both modified" files
nano index.html            # edit; remove <<<<<<< ======= >>>>>>> lines
git add index.html         # mark as resolved
git commit -m "Merge update-title"
git merge --abort          # (alternative) cancel the merge`,
  task: `
<p>On <code>main</code> the headline was changed to "Welcome to our site". On the branch <code>update-title</code> it was changed to "Hello, Git learners". That branch also adds <code>about.html</code>.</p>
<ol><li>Merge <code>update-title</code> into <code>main</code>.</li>
<li>Resolve the conflict in <code>index.html</code> so the headline line reads exactly:<br><code>&lt;h1&gt;Welcome, Git learners&lt;/h1&gt;</code><br>Keep the rest of the page.</li>
<li>Complete the merge.</li></ol>
<p>Type <code>nano index.html</code> to open the file in a small editor.</p>`,
  setup(s) {
    s.script(String.raw`git init
echo -e "<html>\n<h1>Welcome</h1>\n<p>Learn Git by doing.</p>\n</html>" > index.html
git add . && git commit -m "Create homepage"
git switch -c update-title
echo -e "<html>\n<h1>Hello, Git learners</h1>\n<p>Learn Git by doing.</p>\n</html>" > index.html
echo "<h1>About us</h1>" > about.html
git add . && git commit -m "Friendlier title and about page"
git switch main
echo -e "<html>\n<h1>Welcome to our site</h1>\n<p>Learn Git by doing.</p>\n</html>" > index.html
git commit -am "Update title"`);
    s.meta.branch = s.branches['update-title'];
  },
  checks: [
    ['The merge is finished (nothing in progress)', s => !s.op],
    ['main has a merge commit that includes update-title', s => { const c = s.C[s.branches.main]; return c.parents.length === 2 && s.isAnc(s.meta.branch, c.id); }],
    ['No conflict markers left in index.html', s => !/^(<{7}|={7}|>{7})/m.test(H.tree(s, 'main')['index.html'] || '')],
    ['The headline reads <h1>Welcome, Git learners</h1>', s => (H.tree(s, 'main')['index.html'] || '').split('\n').some(l => l.trim() === '<h1>Welcome, Git learners</h1>')],
    ['The rest of the page is kept', s => { const t = H.tree(s, 'main')['index.html'] || ''; return t.includes('<p>Learn Git by doing.</p>') && t.includes('<html>') && t.includes('</html>'); }],
    ['about.html from the branch is there', s => H.tree(s, 'main')['about.html'] !== undefined],
    ['Working tree is clean', s => H.clean(s)]
  ],
  hints: [
    'After <code>git merge update-title</code>, run <code>cat index.html</code> to see the markers. Only the headline is in conflict. <code>about.html</code> merged cleanly.',
    'In the editor, replace everything from <code>&lt;&lt;&lt;&lt;&lt;&lt;&lt;</code> to <code>&gt;&gt;&gt;&gt;&gt;&gt;&gt;</code> with the single line <code>&lt;h1&gt;Welcome, Git learners&lt;/h1&gt;</code>.',
    'Then <code>git add index.html</code> and <code>git commit</code>. In this simulator <code>git commit</code> without <code>-m</code> uses the default merge message.'
  ],
  solution: String.raw`git merge update-title
cat index.html
# Fix it in the editor:  nano index.html
# ...or rewrite it in one go:
echo -e "<html>\n<h1>Welcome, Git learners</h1>\n<p>Learn Git by doing.</p>\n</html>" > index.html
git add index.html
git commit -m "Merge update-title"
git log --oneline --graph`,
  explain: 'Resolving a conflict means deciding what the file should say. Sometimes that is your version, sometimes theirs, and often, as here, a mix of both.',
  real: {
    setup: String.raw`newdir q7 && newrepo
printf '<html>\n<h1>Welcome</h1>\n<p>Learn Git by doing.</p>\n</html>\n' > index.html; cm "Create homepage"
git switch -q -c update-title
printf '<html>\n<h1>Hello, Git learners</h1>\n<p>Learn Git by doing.</p>\n</html>\n' > index.html
printf '<h1>About us</h1>\n' > about.html; cm "Friendlier title and about page"
git switch -q main
printf '<html>\n<h1>Welcome to our site</h1>\n<p>Learn Git by doing.</p>\n</html>\n' > index.html; cm "Update title"`,
    check: String.raw`t "Merge finished" '! git rev-parse -q --verify MERGE_HEAD'
t "main has a merge commit including update-title" '[ "$(git rev-list --parents -n1 main | wc -w | tr -d " ")" = 3 ] && git merge-base --is-ancestor update-title main'
t "No conflict markers left" '! git show main:index.html | grep -qE "^(<<<<<<<|=======|>>>>>>>)"'
t "Headline is <h1>Welcome, Git learners</h1>" 'git show main:index.html | grep -qx "<h1>Welcome, Git learners</h1>"'
t "about.html is there" 'git cat-file -e main:about.html'
t "Working tree is clean" '[ -z "$(git status --porcelain)" ]'`
  }
});

/* 8 ─────────────────────────────────────────────── */
Q.push({
  id: 'undo', group: 'Undo & stash', station: 'Undoing',
  title: 'Undoing commits: reset, amend and revert',
  concept: `
<p>Git has several ways to undo, and the right one depends on whether the commit has already been <b>shared</b>:</p>
<ul><li><code>git commit --amend</code> replaces the <b>last</b> commit, for example to fix its message or add a forgotten file.</li>
<li><code>git reset &lt;commit&gt;</code> moves the branch back, so the later commits disappear from it. <code>--soft</code> keeps the changes staged, <code>--mixed</code> (the default) keeps them unstaged, and <code>--hard</code> throws them away.</li>
<li><code>git revert &lt;commit&gt;</code> adds a <b>new</b> commit that undoes an old one. History is kept, so it is safe on shared branches.</li></ul>
<p><b>Golden rule:</b> amend and reset <i>rewrite</i> history and give commits new IDs. Only use them on commits nobody else has pulled. For anything already pushed, use <code>revert</code>.</p>`,
  sample: `git commit --amend -m "Better message"   # rewrite the last commit
git reset --soft HEAD~1                  # undo last commit, keep changes staged
git reset --hard HEAD~1                  # undo last commit and discard it
git revert a1b2c3d                       # new commit that undoes a1b2c3d
git reflog                               # (real git) find "lost" commits after a reset`,
  task: `
<p>The history of <code>main</code> needs three repairs. All commits up to "Fix typpo in README" were already <b>pushed and shared</b>. The last one, "WIP: experiment", exists only on your laptop.</p>
<ol><li>Remove the commit "WIP: experiment" completely, including its file.</li>
<li>Now the latest commit is "Fix typpo in README". Change its message to <code>Fix typo in README</code>.</li>
<li>"Add broken analytics" is shared, so don't rewrite it. Undo it safely so that <code>analytics.js</code> is gone.</li></ol>
<p><small>Amending "Fix typpo" changes a commit that was pushed. In real life you would only do this if nobody had pulled it yet. Here it is for practice.</small></p>`,
  setup(s) {
    s.script(String.raw`git init
echo "# Weather app" > README.md
echo "app()" > app.js
git add . && git commit -m "Create app"
echo "track()" > analytics.js
git add . && git commit -m "Add broken analytics"
echo -e "# Weather app\nShows the forcast." > README.md
git commit -am "Update README"
echo -e "# Weather app\nShows the forecast." > README.md
git commit -am "Fix typpo in README"
echo "try()" > experiment.js
git add . && git commit -m "WIP: experiment"`);
    s.meta.analytics = s.resolve('HEAD~3');
  },
  checks: [
    ['"WIP: experiment" is gone (commit and file)', s => !H.msgs(s, 'main').includes('WIP: experiment') && s.work['experiment.js'] === undefined],
    ['The message now reads "Fix typo in README"', s => H.msgs(s, 'main').includes('Fix typo in README')],
    ['No "Fix typpo" commit is left on main', s => !H.msgs(s, 'main').some(m => /typpo/.test(m))],
    ['"Add broken analytics" is still in history (not rewritten)', s => s.isAnc(s.meta.analytics, s.branches.main)],
    ['A revert commit undoes it and analytics.js is gone', s => H.msgs(s, 'main').some(m => m.startsWith('Revert "Add broken analytics"')) && H.tree(s, 'main')['analytics.js'] === undefined],
    ['Working tree is clean', s => H.clean(s)]
  ],
  hints: [
    'Order matters: <code>--amend</code> always changes the <b>latest</b> commit, so remove the experiment first with <code>git reset --hard HEAD~1</code>.',
    '<code>git commit --amend -m "Fix typo in README"</code> replaces the last commit with a new one that has the corrected message.',
    'Find the ID of "Add broken analytics" with <code>git log --oneline</code>, then run <code>git revert &lt;id&gt;</code>.'
  ],
  solution: `git log --oneline
git reset --hard HEAD~1                      # drop "WIP: experiment" (local only)
git commit --amend -m "Fix typo in README"   # fix the latest message
git log --oneline                            # copy the id of "Add broken analytics"
git revert <id>                              # e.g. git revert HEAD~2
git log --oneline`,
  explain: 'After reverting, history shows both "Add broken analytics" and "Revert …". Teammates who already pulled the original can simply pull the revert, with no conflicts in their history.',
  real: {
    setup: String.raw`newdir q8 && newrepo
printf '# Weather app\n' > README.md; printf 'app()\n' > app.js; cm "Create app"
printf 'track()\n' > analytics.js; cm "Add broken analytics"
git tag analytics-commit
printf '# Weather app\nShows the forcast.\n' > README.md; cm "Update README"
printf '# Weather app\nShows the forecast.\n' > README.md; cm "Fix typpo in README"
printf 'try()\n' > experiment.js; cm "WIP: experiment"`,
    check: String.raw`t "WIP: experiment is gone" '! git log --format=%s main | grep -q "WIP: experiment" && [ ! -f experiment.js ]'
t "Message fixed to Fix typo in README" 'git log --format=%s main | grep -qx "Fix typo in README" && ! git log --format=%s main | grep -q typpo'
t "Add broken analytics still in history" 'git merge-base --is-ancestor analytics-commit main'
t "Reverted, analytics.js gone" 'git log --format=%s main | grep -q "^Revert \"Add broken analytics\"" && ! git cat-file -e main:analytics.js'
t "Working tree is clean" '[ -z "$(git status --porcelain)" ]'`
  }
});

/* 9 ─────────────────────────────────────────────── */
Q.push({
  id: 'stash', group: 'Undo & stash', station: 'Stash',
  title: 'Stash: putting unfinished work aside',
  concept: `
<p>Sometimes you are halfway through something when an urgent fix comes in. Git won't let you switch branches if your unfinished changes would be overwritten, and you don't want to commit half-done work.</p>
<p><code>git stash</code> saves your uncommitted changes on a stack and cleans your working directory. Later, <code>git stash pop</code> puts them back and removes them from the stack.</p>
<ul><li><code>git stash -u</code> also stashes untracked (new) files.</li>
<li><code>git stash list</code> shows the stack, <code>git stash apply</code> restores without removing, and <code>git stash drop</code> deletes an entry.</li>
<li><code>git stash push -m "msg"</code> gives the entry a name you can recognise later.</li></ul>`,
  sample: `git stash                     # save and clean the working directory
git stash -u -m "half-done"   # include new files, add a label
git stash list                # stash@{0}: On main: half-done
git stash pop                 # restore the latest entry and drop it
git stash apply stash@{1}     # restore a specific entry, keep it`,
  task: `
<p>You are on <code>feature/profile</code>, halfway through editing <code>app.js</code>. Production is crashing because of a bug in <code>bug.js</code> on <code>main</code>.</p>
<ol><li>Try <code>git switch main</code> and read the error.</li>
<li>Put your unfinished work aside, switch to <code>main</code>, fix <code>bug.js</code> (any change, for example <code>return user?.name</code>), and commit it as <code>Fix crash</code>.</li>
<li>Go back to <code>feature/profile</code> and restore your unfinished work. Leave the stash empty.</li></ol>`,
  setup(s) {
    s.script(String.raw`git init
echo "function getName(user) { return user.name }" > bug.js
echo "renderHome()" > app.js
git add . && git commit -m "Create app"
git switch -c feature/profile
echo -e "renderHome()\nrenderProfile()" > app.js
git commit -am "Start profile page"
echo -e "renderHome()\nrenderProfile()\nrenderAvatar() // half done" > app.js`);
    s.meta.wip = s.work['app.js']; s.meta.main = s.branches.main; s.meta.feat = s.branches['feature/profile'];
    s.meta.bug = s.tree(s.meta.main)['bug.js'];
  },
  checks: [
    ['main has a new commit "Fix crash"', s => { const c = s.C[s.branches.main]; return H.norm(c.msg) === 'fix crash' && c.parents[0] === s.meta.main; }],
    ['bug.js was changed in that commit', s => H.tree(s, 'main')['bug.js'] !== s.meta.bug],
    ['You are back on feature/profile', s => s.head.branch === 'feature/profile'],
    ['feature/profile itself was not changed', s => s.branches['feature/profile'] === s.meta.feat],
    ['Your unfinished app.js work is back', s => s.work['app.js'] === s.meta.wip],
    ['The stash is empty', s => s.stashes.length === 0]
  ],
  hints: [
    'The error says your local changes to <code>app.js</code> would be overwritten. <code>git stash</code> moves them out of the way.',
    'On <code>main</code>: <code>echo "function getName(user) { return user?.name }" > bug.js</code>, then <code>git commit -am "Fix crash"</code>.',
    'Back on <code>feature/profile</code>, <code>git stash pop</code> restores the changes and empties the stash. <code>git stash apply</code> would leave a copy behind.'
  ],
  solution: `git switch main                    # error: local changes would be overwritten
git stash
git switch main
echo "function getName(user) { return user?.name }" > bug.js
git commit -am "Fix crash"
git switch feature/profile
git stash pop
cat app.js                         # renderAvatar() // half done is back`,
  explain: 'Stash is a short-term clipboard for changes. For anything you will park for more than a few minutes, a WIP commit on your own branch is often safer.',
  real: {
    setup: String.raw`newdir q9 && newrepo
printf 'function getName(user) { return user.name }\n' > bug.js; printf 'renderHome()\n' > app.js; cm "Create app"
git tag main-start
git switch -q -c feature/profile
printf 'renderHome()\nrenderProfile()\n' > app.js; cm "Start profile page"
git tag feature-start
printf 'renderHome()\nrenderProfile()\nrenderAvatar() // half done\n' > app.js`,
    check: String.raw`t "main has a new commit Fix crash" '[ "$(git log -1 --format=%s main)" = "Fix crash" ] && [ "$(git rev-parse main~1)" = "$(git rev-parse main-start)" ]'
t "bug.js changed in that commit" '! git diff --quiet main-start main -- bug.js'
t "Back on feature/profile, branch unchanged" '[ "$(git branch --show-current)" = feature/profile ] && [ "$(git rev-parse HEAD)" = "$(git rev-parse feature-start)" ]'
t "Unfinished work restored" 'grep -q "renderAvatar" app.js'
t "Stash is empty" '[ -z "$(git stash list)" ]'`
  }
});

/* 10 ─────────────────────────────────────────────── */
Q.push({
  id: 'push-github', group: 'GitHub', station: 'Push to GitHub',
  title: 'Remotes: publishing your repository on GitHub',
  concept: `
<p>A <b>remote</b> is another copy of your repository that you sync with, usually on GitHub. By convention the main one is called <code>origin</code>.</p>
<ol><li>Create an empty repository on GitHub. Here, <code>github.com/you/portfolio</code> already exists for you.</li>
<li>Connect it: <code>git remote add origin &lt;url&gt;</code>.</li>
<li>Upload: <code>git push -u origin main</code>. The <code>-u</code> sets the <b>upstream</b>, so afterwards plain <code>git push</code> and <code>git pull</code> know where to go.</li></ol>
<p>Git also keeps <b>remote-tracking branches</b> such as <code>origin/main</code>. They record where the remote was the last time you talked to it, and they appear dashed in the graph. GitHub accepts HTTPS URLs (<code>https://github.com/you/repo.git</code>) and SSH URLs (<code>git@github.com:you/repo.git</code>).</p>`,
  sample: `git remote add origin https://github.com/you/portfolio.git
git remote -v                  # list remotes and their URLs
git push -u origin main        # first push + set upstream
git push                       # later pushes
git switch -c feature/x
git push -u origin feature/x   # publish a new branch`,
  task: `
<p>Your portfolio exists only on your laptop. GitHub has an empty repository waiting at <code>https://github.com/you/portfolio.git</code> (simulated, see the GitHub panel).</p>
<ol><li>Add it as the remote <code>origin</code>.</li>
<li>Push <code>main</code> and set its upstream.</li>
<li>Create a branch <code>feature/contact</code>, commit a new file <code>contact.html</code>, and push that branch to GitHub with an upstream too.</li></ol>`,
  setup(s) {
    s.script(String.raw`git init
echo "# Portfolio" > README.md
git add . && git commit -m "Create portfolio"
echo "<h1>Projects</h1>" > projects.html
git add . && git commit -m "Add projects page"
echo "body { font-family: sans-serif }" > style.css
git add . && git commit -m "Add styles"`);
    s.serverRepo('you/portfolio', { desc: 'My developer portfolio' });
  },
  checks: [
    ['Remote origin points to github.com/you/portfolio', s => GitSim.repoKey(s.remotes.origin) === 'you/portfolio'],
    ['main is on GitHub and matches your local main', s => { const R = s.S['you/portfolio']; return !!R.branches.main && R.branches.main === s.branches.main; }],
    ['main tracks origin/main', s => s.upstream.main === 'origin/main'],
    ['feature/contact is on GitHub with contact.html', s => { const R = s.S['you/portfolio']; const id = R.branches['feature/contact']; return !!id && s.tree(id)['contact.html'] !== undefined && id === s.branches['feature/contact']; }],
    ['feature/contact tracks origin/feature/contact', s => s.upstream['feature/contact'] === 'origin/feature/contact']
  ],
  hints: [
    '<code>git remote add origin https://github.com/you/portfolio.git</code>. Check it with <code>git remote -v</code>.',
    'Try <code>git push</code> without arguments first and read the error. Then <code>git push -u origin main</code>.',
    'For the branch: <code>git switch -c feature/contact</code>, add the file and commit, then <code>git push -u origin feature/contact</code>.'
  ],
  solution: `git remote add origin https://github.com/you/portfolio.git
git push -u origin main
git switch -c feature/contact
echo "<form>contact</form>" > contact.html
git add contact.html
git commit -m "Add contact page"
git push -u origin feature/contact
git branch -vv                     # shows each branch's upstream`,
  explain: 'GitHub prints a link to open a pull request for the new branch. That is the next question.',
  realNote: 'Uses a local "bare" repository as a stand-in for GitHub, so no account is needed. To use real GitHub instead, create an empty repository there and use its URL.',
  real: {
    setup: String.raw`newdir q10 && newrepo
printf '# Portfolio\n' > README.md; cm "Create portfolio"
printf '<h1>Projects</h1>\n' > projects.html; cm "Add projects page"
printf 'body { font-family: sans-serif }\n' > style.css; cm "Add styles"
URL=$(bare q10-portfolio)
say "Your stand-in GitHub repository URL is: $URL"`,
    check: String.raw`t "Remote origin is set" 'git remote get-url origin | grep -q q10-portfolio'
t "main pushed and tracking origin/main" '[ "$(git rev-parse main)" = "$(git ls-remote origin refs/heads/main | cut -f1)" ] && [ "$(git rev-parse --abbrev-ref main@{upstream})" = origin/main ]'
t "feature/contact pushed with contact.html" 'git ls-remote --exit-code --heads origin feature/contact && git cat-file -e feature/contact:contact.html'
t "feature/contact tracks origin/feature/contact" '[ "$(git rev-parse --abbrev-ref feature/contact@{upstream})" = origin/feature/contact ]'`
  }
});

/* 11 ─────────────────────────────────────────────── */
Q.push({
  id: 'fetch-pull', group: 'GitHub', station: 'Fetch & pull',
  title: 'Fetch, pull and a rejected push',
  concept: `
<p>Other people push to the same repository. GitHub <b>rejects</b> your push if it would overwrite commits you don't have yet. That is a safety net, not an error you should force past.</p>
<ul><li><code>git fetch</code> downloads new commits and updates <code>origin/main</code>, but doesn't touch your branch or files. It is always safe.</li>
<li><code>git pull</code> is <code>fetch</code> followed by integrating <code>origin/main</code> into your branch, either by <b>merge</b> (<code>--no-rebase</code>) or by <b>rebase</b> (<code>--rebase</code>, which replays your commits on top for a straight history).</li>
<li>When both sides have new commits ("diverged"), recent Git versions make you choose one of the two. You can set a default with <code>git config pull.rebase true</code> or <code>false</code>.</li></ul>
<p>Avoid <code>git push --force</code> on shared branches. It deletes your teammates' commits from the remote.</p>`,
  sample: `git push                     # ! [rejected] main -> main (fetch first)
git fetch                    # update origin/main only
git log --oneline --all      # compare main with origin/main
git status                   # "have diverged, and have 1 and 1 different commits"
git pull --rebase            # or: git pull --no-rebase (merge)
git push`,
  task: `
<p>You cloned <code>you/team-app</code> and committed "Add contact form" locally. Meanwhile your teammate Ana pushed "Add pricing page" to GitHub.</p>
<ol><li>Run <code>git push</code> and read why it is rejected.</li>
<li>Run <code>git fetch</code> and look at the graph: <code>main</code> and <code>origin/main</code> have split.</li>
<li>Integrate Ana's work with a pull (merge or rebase, your choice), then push successfully. Don't force-push.</li></ol>`,
  setup(s) {
    s.serverRepo('you/team-app', { desc: 'Shared team project' });
    s.script(String.raw`git init
echo "# Team app" > README.md
echo "<h1>Home</h1>" > index.html
git add . && git commit -m "Create app"
git remote add origin https://github.com/you/team-app.git
git push -u origin main`);
    s.meta.team = s.serverCommit('you/team-app', 'main', { 'pricing.html': '<h1>Pricing</h1>\n' }, 'Add pricing page', 'Ana');
    s.script(String.raw`echo "<form>contact</form>" > contact.html
git add . && git commit -m "Add contact form"`);
  },
  checks: [
    ["Ana's commit is still on GitHub (no force push)", s => s.isAnc(s.meta.team, s.S['you/team-app'].branches.main)],
    ['Your contact form is on GitHub', s => s.tree(s.S['you/team-app'].branches.main)['contact.html'] !== undefined],
    ['Local main has both pricing.html and contact.html', s => { const t = H.tree(s, 'main'); return t['pricing.html'] !== undefined && t['contact.html'] !== undefined; }],
    ['Local main matches GitHub', s => s.branches.main === s.S['you/team-app'].branches.main],
    ['Nothing in progress and the tree is clean', s => H.clean(s)]
  ],
  hints: [
    'The rejection says "fetch first". GitHub has a commit that you don\'t have.',
    'A plain <code>git pull</code> stops and asks how to reconcile the divergent branches. Pick one: <code>git pull --rebase</code> or <code>git pull --no-rebase</code>.',
    'After pulling, <code>git status</code> should say you are ahead by 1 or 2 commits. Then <code>git push</code> works.'
  ],
  solution: `git push                 # rejected (fetch first)
git fetch
git log --oneline --all  # main and origin/main have diverged
git pull --rebase        # replay "Add contact form" on top of Ana's commit
git push
git log --oneline --graph --all`,
  explain: 'With <code>--rebase</code> you get a straight line: Ana\'s commit, then yours. With <code>--no-rebase</code> you keep both lines and join them with a merge commit. Either is fine. Teams usually agree on one.',
  realNote: 'Uses a local bare repository as "GitHub". The script plays Ana by pushing from a temporary clone.',
  real: {
    setup: String.raw`newdir q11
URL=$(bare q11-team-app)
seed="$(mktemp -d)"; git clone -q "$URL" "$seed/s" 2>/dev/null
( cd "$seed/s" && git config user.name Learner && git config user.email learner@example.com && git switch -q -c main 2>/dev/null; printf '# Team app\n' > README.md && printf '<h1>Home</h1>\n' > index.html && git add -A && git commit -q -m "Create app" && git push -q origin main ); rm -rf "$seed"
git clone -q "$URL" . && git config user.name "Learner" && git config user.email "learner@example.com"
as_teammate "$URL" pricing.html '<h1>Pricing</h1>' "Add pricing page"
printf '<form>contact</form>\n' > contact.html; cm "Add contact form"`,
    check: String.raw`git fetch -q
t "Ana's commit is on GitHub" 'git log --format=%s origin/main | grep -qx "Add pricing page"'
t "Your contact form is on GitHub" 'git cat-file -e origin/main:contact.html'
t "Local main matches GitHub" '[ "$(git rev-parse main)" = "$(git rev-parse origin/main)" ]'
t "Clean, nothing in progress" '[ -z "$(git status --porcelain)" ] && ! git rev-parse -q --verify MERGE_HEAD && [ ! -d .git/rebase-merge ]'`
  }
});

/* 12 ─────────────────────────────────────────────── */
Q.push({
  id: 'pull-requests', group: 'GitHub', station: 'Pull requests',
  title: 'Issues and pull requests: the GitHub flow',
  concept: `
<p>Most teams on GitHub follow the <b>GitHub flow</b>:</p>
<ol><li>An <b>issue</b> describes the work (#1 "Add dark mode").</li>
<li>Create a branch, commit, and push it.</li>
<li>Open a <b>pull request</b> (PR) asking to merge your branch into <code>main</code>. Teammates review it, comment, and automated checks (GitHub Actions) run.</li>
<li>Merge the PR, delete the branch, and <code>git pull</code> the updated <code>main</code>.</li></ol>
<p>Writing <code>Closes #1</code> (or <code>Fixes #1</code>) in the PR description closes the issue automatically when the PR merges. GitHub offers three merge buttons: <b>merge commit</b>, <b>squash</b> (all the PR's commits become one) and <b>rebase</b>. You can do all of this on github.com or with the <code>gh</code> command-line tool, which is simulated here.</p>`,
  sample: `gh issue list
git switch -c feature/dark-mode
# ...commit...
git push -u origin feature/dark-mode
gh pr create --title "Add dark mode" --body "Closes #1"
gh pr list
gh pr merge 2 --squash --delete-branch
git pull`,
  task: `
<p>Issue <b>#1 "Add dark mode"</b> is open on <code>you/notes-app</code>, and your local clone is up to date.</p>
<ol><li>Create the branch <code>feature/dark-mode</code>, add a file <code>dark.css</code>, commit it, and push the branch.</li>
<li>Open a pull request into <code>main</code> whose description links the issue with <code>Closes #1</code>.</li>
<li><b>Squash-merge</b> the PR and delete its branch.</li>
<li>Bring your local <code>main</code> up to date with GitHub.</li></ol>`,
  setup(s) {
    s.serverRepo('you/notes-app', { desc: 'A tiny notes app' });
    s.script(String.raw`git init
echo "# Notes app" > README.md
echo "body { color: #222 }" > style.css
git add . && git commit -m "Create notes app"
echo "<ul id=notes></ul>" > index.html
git add . && git commit -m "Add notes list"
git remote add origin https://github.com/you/notes-app.git
git push -u origin main`);
    s.addIssue('you/notes-app', 'Add dark mode', 'Night owls want a dark theme.');
  },
  checks: [
    ['A PR from feature/dark-mode into main was opened', s => s.S['you/notes-app'].prs.some(p => p.head === 'feature/dark-mode' && p.base === 'main')],
    ['Its description links the issue ("Closes #1")', s => s.S['you/notes-app'].prs.some(p => p.head === 'feature/dark-mode' && /\b(close[sd]?|fix(e[sd])?|resolve[sd]?)\s+#1\b/i.test(p.title + ' ' + p.body))],
    ['The PR was squash-merged', s => s.S['you/notes-app'].prs.some(p => p.head === 'feature/dark-mode' && p.state === 'MERGED' && p.method === 'squash')],
    ['Issue #1 was closed automatically', s => s.S['you/notes-app'].issues[0].state === 'CLOSED'],
    ['feature/dark-mode was deleted on GitHub', s => !s.S['you/notes-app'].branches['feature/dark-mode']],
    ['Your local main matches GitHub and has dark.css', s => s.branches.main === s.S['you/notes-app'].branches.main && H.tree(s, 'main')['dark.css'] !== undefined]
  ],
  hints: [
    '<code>gh pr create</code> needs the branch to exist on GitHub first, so push with <code>git push -u origin feature/dark-mode</code>.',
    'Use <code>gh pr create --title "Add dark mode" --body "Closes #1"</code>. The PR gets number #2, because issues and PRs share numbering.',
    '<code>gh pr merge 2 --squash --delete-branch</code> switches you back to <code>main</code>, but your local <code>main</code> doesn\'t have the squashed commit yet. Run <code>git pull</code>.'
  ],
  solution: `gh issue list
git switch -c feature/dark-mode
echo "body { background: #111; color: #eee }" > dark.css
git add dark.css
git commit -m "Add dark theme stylesheet"
git push -u origin feature/dark-mode
gh pr create --title "Add dark mode" --body "Closes #1"
gh pr merge 2 --squash --delete-branch
git pull
gh issue list                      # no open issues
git fetch --prune                  # tidy up stale origin/* refs`,
  explain: 'After a squash merge, <code>main</code> gets one brand-new commit "Add dark mode (#2)". Your original commit only ever lived on the deleted branch.',
  realNote: 'This one uses your real GitHub account through the GitHub CLI (<code>brew install gh</code>, then <code>gh auth login</code>). It creates a <b>private</b> repository called <code>git-practice-pr</code>. Delete it afterwards with <code>gh repo delete git-practice-pr</code>.',
  real: {
    setup: String.raw`command -v gh >/dev/null || { echo "Install the GitHub CLI first: brew install gh && gh auth login"; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "Log in first: gh auth login"; exit 1; }
newdir q12 && newrepo
printf '# Notes app\n' > README.md; printf 'body { color: #222 }\n' > style.css; cm "Create notes app"
gh repo create git-practice-pr --private --source=. --remote=origin --push
gh issue create --title "Add dark mode" --body "Night owls want a dark theme."`,
    check: String.raw`t "A PR from feature/dark-mode was merged" '[ "$(gh pr list --state merged --head feature/dark-mode --json number --jq length)" -ge 1 ]'
t "Issue #1 is closed" '[ "$(gh issue view 1 --json state --jq .state)" = CLOSED ]'
t "Branch deleted on GitHub" '! git ls-remote --exit-code --heads origin feature/dark-mode'
t "Local main is up to date and has dark.css" 'git fetch -q && [ "$(git rev-parse main)" = "$(git rev-parse origin/main)" ] && git cat-file -e main:dark.css'`
  }
});

/* 13 ─────────────────────────────────────────────── */
Q.push({
  id: 'rebase-cherry', group: 'Advanced', station: 'Rebase & pick',
  title: 'Rebase and cherry-pick',
  concept: `
<p><b>Rebase</b> moves your branch so that it starts from a newer commit. Git takes each of your commits and <i>replays</i> it on top of the new base. The result is a straight history with no merge commit, as if you had started your work today.</p>
<p><b>Cherry-pick</b> copies <i>one</i> commit from anywhere onto your current branch. It is handy for taking a single bug fix out of a branch you don't want to merge.</p>
<p>Both create <b>new commits with new IDs</b>, so the same rule as with reset applies: only rebase commits that nobody else has pulled. If a replayed commit conflicts, fix the file, <code>git add</code> it, then <code>git rebase --continue</code> (or <code>--abort</code> to give up). Interactive rebase (<code>git rebase -i</code>), which lets you squash, reorder and edit commits, is worth trying in a real repository.</p>`,
  sample: `git switch feature/cart
git rebase main                # replay feature/cart's commits on top of main
git rebase --continue          # after fixing a conflict + git add
git rebase --abort             # give up and go back
git switch main
git cherry-pick a1b2c3d        # copy one commit here`,
  task: `
<p><code>feature/cart</code> was started a while ago, and <code>main</code> has moved on ("Update header"). The branch <code>experimental</code> contains one useful bug fix, "Fix null check in utils", between two experiments you don't want.</p>
<ol><li>Rebase <code>feature/cart</code> onto <code>main</code>, so its two commits sit on top of "Update header" with no merge commit.</li>
<li>On <code>main</code>, cherry-pick <b>only</b> the "Fix null check in utils" commit from <code>experimental</code>.</li>
<li>Leave <code>experimental</code> untouched.</li></ol>`,
  setup(s) {
    s.script(String.raw`git init
echo "app()" > app.js
echo "header v1" > header.html
echo "function utils(x) { return x.value }" > utils.js
git add . && git commit -m "Create app"
git switch -c feature/cart
echo "class Cart {}" > cart.js
git add . && git commit -m "Add cart model"
echo "renderCart()" > cart-view.js
git add . && git commit -m "Add cart view"
git switch main
echo "header v2" > header.html
git commit -am "Update header"
git switch -c experimental
echo "layout v2" > layout.css
git add . && git commit -m "Try new layout"
echo "function utils(x) { return x ? x.value : null }" > utils.js
git commit -am "Fix null check in utils"
echo "layout v3" > layout.css
git commit -am "More layout experiments"
git switch main`);
    s.meta.D = s.branches.main; s.meta.exp = s.branches.experimental; s.meta.fix = s.resolve('experimental~1');
  },
  checks: [
    ['feature/cart now starts from "Update header"', s => !!s.branches['feature/cart'] && s.isAnc(s.meta.D, s.branches['feature/cart'])],
    ['feature/cart has a straight history (no merge commits)', s => !!s.branches['feature/cart'] && H.hist(s, 'feature/cart').every(c => c.parents.length < 2)],
    ['The cart commits are kept (cart.js and cart-view.js)', s => { const t = H.tree(s, 'feature/cart'); return t['cart.js'] !== undefined && t['cart-view.js'] !== undefined; }],
    ['main has the null-check fix as a new commit', s => H.msgs(s, 'main')[0] === 'Fix null check in utils' && s.branches.main !== s.meta.fix && /x \? x\.value : null/.test(H.tree(s, 'main')['utils.js'] || '')],
    ['Only that commit was picked (no layout.css on main)', s => H.tree(s, 'main')['layout.css'] === undefined],
    ['experimental is untouched', s => s.branches.experimental === s.meta.exp],
    ['Nothing in progress and the tree is clean', s => H.clean(s)]
  ],
  hints: [
    'Switch to the branch you want to move, then name its new base: <code>git switch feature/cart</code> and <code>git rebase main</code>.',
    'Find the fix\'s ID with <code>git log --oneline experimental</code>. It is the middle of the three experimental commits, so <code>experimental~1</code> also works.',
    'Run the cherry-pick while on <code>main</code>: <code>git switch main</code>, then <code>git cherry-pick &lt;id&gt;</code>.'
  ],
  solution: `git log --oneline --graph --all
git switch feature/cart
git rebase main                     # cart commits replayed on "Update header"
git switch main
git log --oneline experimental      # find "Fix null check in utils"
git cherry-pick experimental~1      # or the commit id
git log --oneline --graph --all`,
  explain: 'Look at the graph. The old cart commits are gone, replaced by copies with new IDs. The fix on <code>main</code> has a different ID from the one on <code>experimental</code>, because a cherry-pick is a copy.',
  real: {
    setup: String.raw`newdir q13 && newrepo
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
git switch -q main`,
    check: String.raw`t "feature/cart starts from Update header" 'git merge-base --is-ancestor update-header feature/cart'
t "feature/cart history is straight" '[ -z "$(git rev-list --merges feature/cart)" ]'
t "Cart files kept" 'git cat-file -e feature/cart:cart.js && git cat-file -e feature/cart:cart-view.js'
t "main has the null-check fix" '[ "$(git log -1 --format=%s main)" = "Fix null check in utils" ] && git show main:utils.js | grep -q "x ? x.value : null"'
t "No layout.css on main" '! git cat-file -e main:layout.css'
t "experimental untouched" '[ "$(git rev-parse experimental)" = "$(git rev-parse experimental-start)" ]'
t "Clean, nothing in progress" '[ -z "$(git status --porcelain)" ] && [ ! -d .git/rebase-merge ] && [ ! -d .git/rebase-apply ]'`
  }
});

/* 14 ─────────────────────────────────────────────── */
Q.push({
  id: 'forks', group: 'Advanced', station: 'Forks',
  title: 'Forks and keeping them in sync',
  concept: `
<p>You can't push to other people's repositories. To contribute to an open-source project, you <b>fork</b> it: GitHub makes a copy under your account (<code>you/awesome-git</code>), and you clone that copy.</p>
<ul><li><code>origin</code> = <b>your fork</b>. You can push here.</li>
<li><code>upstream</code> = <b>the original project</b>. You only fetch from here.</li></ul>
<p>The original keeps moving, so sync regularly: fetch <code>upstream</code>, merge <code>upstream/main</code> into your <code>main</code>, then push to <code>origin</code>. To contribute, push a branch to your fork and open a pull request from <code>you:branch</code> to <code>octo:main</code>. On github.com, the "Sync fork" button does the sync step for you.</p>`,
  sample: `git remote -v                                   # origin = your fork
git remote add upstream https://github.com/octo/awesome-git.git
git fetch upstream
git switch main
git merge upstream/main                         # usually a fast-forward
git push origin main                            # update your fork`,
  task: `
<p>You forked <code>octo/awesome-git</code> and cloned your fork <code>you/awesome-git</code>. Since then, the original project gained two new commits.</p>
<ol><li>Add the original repository as the remote <code>upstream</code>: <code>https://github.com/octo/awesome-git.git</code>.</li>
<li>Fetch it and bring its new commits into your local <code>main</code>.</li>
<li>Push the updated <code>main</code> to your fork (<code>origin</code>).</li></ol>`,
  setup(s) {
    s.serverRepo('octo/awesome-git', { desc: 'A curated list of Git resources' });
    s.serverCommit('octo/awesome-git', 'main', { 'README.md': '# Awesome Git\n- Pro Git book\n' }, 'Create list', 'Octo');
    s.serverCommit('octo/awesome-git', 'main', { 'README.md': '# Awesome Git\n- Pro Git book\n- Learn Git Branching\n' }, 'Add tutorials', 'Octo');
    s.forkRepo('octo/awesome-git', 'you/awesome-git');
    s.script('git clone https://github.com/you/awesome-git.git');
    s.serverCommit('octo/awesome-git', 'main', { 'README.md': '# Awesome Git\n- Pro Git book\n- Learn Git Branching\n- Git cheat sheet\n' }, 'Add cheat sheets', 'Octo');
    s.meta.up = s.serverCommit('octo/awesome-git', 'main', { 'README.md': '# Awesome Git\n- Pro Git book\n- Learn Git Branching\n- Git cheat sheet\n- GUI clients\n' }, 'Add GUI clients', 'Mia');
  },
  checks: [
    ['Remote upstream points to octo/awesome-git', s => GitSim.repoKey(s.remotes.upstream) === 'octo/awesome-git'],
    ['origin still points to your fork', s => GitSim.repoKey(s.remotes.origin) === 'you/awesome-git'],
    ["Local main includes upstream's new commits", s => s.isAnc(s.meta.up, s.branches.main)],
    ['Your fork on GitHub is updated', s => s.isAnc(s.meta.up, s.S['you/awesome-git'].branches.main)],
    ['Local main matches your fork', s => s.branches.main === s.S['you/awesome-git'].branches.main]
  ],
  hints: [
    'Start with <code>git remote -v</code>. Only <code>origin</code> (your fork) exists so far.',
    'After <code>git fetch upstream</code>, a new <code>upstream/main</code> appears in the graph, two commits ahead of <code>main</code>.',
    '<code>git merge upstream/main</code> fast-forwards. Then <code>git push origin main</code>.'
  ],
  solution: `git remote -v
git remote add upstream https://github.com/octo/awesome-git.git
git fetch upstream
git merge upstream/main          # fast-forward
git push origin main
git log --oneline --all`,
  explain: 'Shortcut: <code>git pull upstream main</code> does the fetch and merge in one step. On GitHub, the "Sync fork" button updates your fork without your laptop.',
  realNote: 'Both "GitHub" repositories are local bare repositories, so no account is needed. For a real fork, try <code>gh repo fork octocat/Spoon-Knife --clone</code>, GitHub\'s official practice repository.',
  real: {
    setup: String.raw`newdir q14
UP=$(bare q14-upstream)
seed="$(mktemp -d)"; git clone -q "$UP" "$seed/s" 2>/dev/null
( cd "$seed/s" && git config user.name Octo && git config user.email octo@example.com && git switch -q -c main 2>/dev/null; printf '# Awesome Git\n- Pro Git book\n' > README.md && git add -A && git commit -q -m "Create list" && printf -- '- Learn Git Branching\n' >> README.md && git commit -qam "Add tutorials" && git push -q origin main ); rm -rf "$seed"
git clone -q --bare "$UP" "$ROOT/remotes/q14-fork.git"
git clone -q "$ROOT/remotes/q14-fork.git" . && git config user.name "Learner" && git config user.email "learner@example.com"
as_teammate "$UP" CHEATSHEET.md '- Git cheat sheet' "Add cheat sheets"
as_teammate "$UP" CLIENTS.md '- GUI clients' "Add GUI clients"
say "upstream (the original) URL: $UP"`,
    check: String.raw`t "Remote upstream is set" 'git remote get-url upstream | grep -q q14-upstream'
t "origin is still your fork" 'git remote get-url origin | grep -q q14-fork'
t "Local main includes upstream commits" 'git fetch -q upstream && git merge-base --is-ancestor upstream/main main'
t "Your fork is updated" 'git fetch -q origin && [ "$(git rev-parse main)" = "$(git rev-parse origin/main)" ]'`
  }
});

G.EXERCISES = Q;
G.EXERCISE_HELPERS = H;
if (typeof module !== 'undefined' && module.exports) module.exports = Q;
})(typeof window !== 'undefined' ? window : globalThis);
