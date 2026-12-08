/* GitSim: a small in-memory Git + GitHub simulator for practice.
   Supports a useful subset of git and gh. Commits, branches and remotes behave like the real thing;
   file contents are plain strings. Works in the browser (window.GitSim) and in Node (module.exports). */
(function (G) {
'use strict';

function hash7(s) {
  let a = 0x811c9dc5 >>> 0, b = 0x9e3779b9 >>> 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619) >>> 0;
    b = Math.imul(b ^ c, 2246822507) >>> 0;
    b = (b ^ (b >>> 13)) >>> 0;
  }
  return ((a ^ (b << 5)) >>> 0).toString(16).padStart(8, '0').slice(0, 7);
}
const keys = o => Object.keys(o || {});
function union(...objs) { const s = new Set(); objs.forEach(o => { if (o instanceof Set) o.forEach(k => s.add(k)); else keys(o).forEach(k => s.add(k)); }); return [...s].sort(); }
function lines(s) { if (s === undefined || s === null || s === '') return []; const a = String(s).split('\n'); if (a[a.length - 1] === '') a.pop(); return a; }
function sameTree(a, b) { const u = union(a, b); return u.every(k => a[k] === b[k]); }
function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

function lcsOps(a, b) {
  const n = a.length, m = b.length;
  const d = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    d[i][j] = a[i] === b[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  const ops = []; let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { ops.push('='); i++; j++; }
    else if (d[i + 1][j] >= d[i][j + 1]) { ops.push('-'); i++; }
    else { ops.push('+'); j++; }
  }
  while (i < n) { ops.push('-'); i++; }
  while (j < m) { ops.push('+'); j++; }
  return ops;
}
function hunks(a, b) {
  const H = []; let cur = null, ai = 0, bi = 0;
  for (const op of lcsOps(a, b)) {
    if (op === '=') { if (cur) { H.push(cur); cur = null; } ai++; bi++; }
    else if (op === '-') { if (!cur) cur = { s: ai, e: ai, lines: [] }; cur.e = ++ai; }
    else { if (!cur) cur = { s: ai, e: ai, lines: [] }; cur.lines.push(b[bi++]); }
  }
  if (cur) H.push(cur);
  return H;
}
function mergeLines(b, o, t, lo, lt) {
  const B = lines(b), O = lines(o), T = lines(t);
  const all = hunks(B, O).map(h => Object.assign(h, { side: 'o' }))
    .concat(hunks(B, T).map(h => Object.assign(h, { side: 't' })))
    .sort((x, y) => x.s - y.s || x.e - y.e);
  const groups = [];
  for (const h of all) {
    const g = groups[groups.length - 1];
    if (g && h.s <= g.e) { g.e = Math.max(g.e, h.e); g.items.push(h); }
    else groups.push({ s: h.s, e: h.e, items: [h] });
  }
  const out = []; let pos = 0, conflict = false;
  for (const g of groups) {
    out.push(...B.slice(pos, g.s));
    const side = sd => { const r = []; let q = g.s; for (const h of g.items.filter(x => x.side === sd)) { r.push(...B.slice(q, h.s), ...h.lines); q = h.e; } r.push(...B.slice(q, g.e)); return r; };
    const hasO = g.items.some(x => x.side === 'o'), hasT = g.items.some(x => x.side === 't');
    if (hasO && hasT) {
      const a = side('o'), c = side('t');
      if (a.join('\n') === c.join('\n')) out.push(...a);
      else { conflict = true; out.push('<<<<<<< ' + lo, ...a, '=======', ...c, '>>>>>>> ' + lt); }
    } else out.push(...side(hasO ? 'o' : 't'));
    pos = g.e;
  }
  out.push(...B.slice(pos));
  return { clean: !conflict, text: out.length ? out.join('\n') + '\n' : '' };
}

function tokenize(line) {
  const groups = [[]]; let cur = null, q = null;
  const push = () => { if (cur !== null) { groups[groups.length - 1].push(cur); cur = null; } };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === q) q = null;
      else if (c === '\\' && q === '"' && (line[i + 1] === '"' || line[i + 1] === '\\' || line[i + 1] === '$')) cur += line[++i];
      else cur += c;
      continue;
    }
    if (c === '"' || c === "'") { q = c; if (cur === null) cur = ''; continue; }
    if (c === ' ' || c === '\t') { push(); continue; }
    if (c === '&' && line[i + 1] === '&') { push(); groups.push([]); i++; continue; }
    if (c === ';') { push(); groups.push([]); continue; }
    if (c === '>') { push(); if (line[i + 1] === '>') { groups[groups.length - 1].push({ op: '>>' }); i++; } else groups[groups.length - 1].push({ op: '>' }); continue; }
    if (c === '|') return { error: 'pipes (|) are not supported in this simulator. Run the command on its own.' };
    if (c === '#' && cur === null) break;
    if (c === '\\' && line[i + 1] !== undefined) { if (cur === null) cur = ''; cur += line[++i]; continue; }
    if (cur === null) cur = '';
    cur += c;
  }
  if (q) return { error: 'unexpected EOF while looking for matching `' + q + "'" };
  push();
  return { groups: groups.filter(g => g.length) };
}

function repoKey(url) {
  const m = String(url || '').match(/github\.com[:/]+([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/);
  return m ? (m[1] + '/' + m[2]).toLowerCase() : null;
}

/* Short built-in documentation for `git help <cmd>`, `git <cmd> --help` and `git <cmd> -h`. */
const DOCS = {
  init: ['Create an empty Git repository or reinitialize an existing one', ['git init [-b <branch-name>] [<directory>]'], [['-b, --initial-branch <name>', 'name of the first branch (default: init.defaultBranch, or main here)'], ['<directory>', 'create the repository in this folder']]],
  clone: ['Clone a repository into a new directory', ['git clone <repository> [<directory>]'], [['<repository>', 'URL to copy, e.g. https://github.com/you/repo.git']]],
  config: ['Get and set repository or global options', ['git config [--global | --local] <name> [<value>]', 'git config [--global | --local] --list [--show-origin]', 'git config [--global] --unset <name>'], [['--global', 'use ~/.gitconfig (all your repositories)'], ['--local', 'use .git/config (this repository only; the default when setting)'], ['-l, --list', 'list all variables set in config files'], ['--show-origin', 'show which file each value comes from'], ['--unset', 'remove a variable']]],
  status: ['Show the working tree status', ['git status [<options>]'], [['-s, --short', 'give the output in the short format'], ['-b, --branch', 'show branch information']]],
  add: ['Add file contents to the index', ['git add [<options>] [--] <pathspec>...'], [['-n, --dry-run', 'show what would be added, without adding'], ['-A, --all', 'add changes from all tracked and untracked files'], ['-u, --update', 'update tracked files only'], ['-f, --force', 'allow adding otherwise ignored files']]],
  commit: ['Record changes to the repository', ['git commit [-a] [-m <msg>] [--amend] [--] [<pathspec>...]'], [['-m, --message <msg>', 'commit message'], ['-a, --all', 'commit all changed tracked files'], ['--amend', 'amend previous commit'], ['--allow-empty', 'allow a commit with no changes'], ['<pathspec>', 'commit only these files, as they are in the working tree']]],
  restore: ['Restore working tree files', ['git restore [--staged] [--worktree] [--source=<tree>] <pathspec>...'], [['-S, --staged', 'restore the index (unstage)'], ['-W, --worktree', 'restore the working tree (default)'], ['-s, --source <tree-ish>', 'which commit to restore from']]],
  reset: ['Reset current HEAD to the specified state', ['git reset [--soft | --mixed | --hard] [<commit>]', 'git reset [<tree-ish>] [--] <pathspec>...'], [['--soft', 'move HEAD only; keep index and working tree'], ['--mixed', 'move HEAD and reset the index (default)'], ['--hard', 'reset HEAD, index and working tree']]],
  rm: ['Remove files from the working tree and from the index', ['git rm [-r] [--cached] [--] <pathspec>...'], [['--cached', 'only remove from the index; keep the file'], ['-r', 'allow recursive removal']]],
  mv: ['Move or rename a file, a directory, or a symlink', ['git mv <source> <destination>'], []],
  diff: ['Show changes between commits, commit and working tree, etc', ['git diff [<options>] [<commit>] [--] [<path>...]', 'git diff [<options>] --staged [<commit>] [--] [<path>...]', 'git diff [<options>] <commit> <commit> [--] [<path>...]'], [['--staged, --cached', 'compare the index with the last commit'], ['--name-only', 'show only names of changed files'], ['--stat', 'show changed files']]],
  log: ['Show commit logs', ['git log [<options>] [<revision-range>] [[--] <path>...]'], [['--oneline', 'one line per commit'], ['--graph', 'draw the branch structure'], ['--all', 'show all branches'], ['-n <number>', 'limit the number of commits']]],
  show: ['Show various types of objects', ['git show [<object>...]', 'git show <commit>:<path>'], [['--stat', 'show changed files only']]],
  blame: ['Show what revision and author last modified each line of a file', ['git blame [-L <start>,<end>] [<rev>] [--] <file>'], [['-L <start>,<end>', 'annotate only the given line range'], ['-s', 'suppress author name and date']]],
  branch: ['List, create, or delete branches', ['git branch [-a | -r] [-v]', 'git branch <branchname> [<start-point>]', 'git branch (-m | -M) [<oldbranch>] <newbranch>', 'git branch (-d | -D) <branchname>...'], [['-a, --all', 'list both local and remote-tracking branches'], ['-r, --remotes', 'list remote-tracking branches'], ['-v, -vv', 'show the last commit (and upstream with -vv)'], ['-m, --move', 'rename a branch'], ['-M', 'rename a branch even if the new name exists'], ['-d, --delete', 'delete a fully merged branch'], ['-D', 'delete a branch even if not merged']]],
  switch: ['Switch branches', ['git switch [-c <new-branch>] <branch>', 'git switch --detach <commit>'], [['-c, --create <branch>', 'create and switch to a new branch'], ['-d, --detach', 'detach HEAD at the commit']]],
  checkout: ['Switch branches or restore working tree files', ['git checkout [-b <new-branch>] <branch>', 'git checkout [<tree-ish>] -- <pathspec>...'], [['-b <branch>', 'create and checkout a new branch']]],
  merge: ['Join two or more development histories together', ['git merge [--no-ff] [-m <msg>] <commit>', 'git merge --abort'], [['--no-ff', 'always create a merge commit'], ['--ff-only', 'refuse to merge unless fast-forward'], ['--squash', '(not simulated) combine into one staged change'], ['--abort', 'abort the current conflict resolution']]],
  rebase: ['Reapply commits on top of another base tip', ['git rebase <upstream>', 'git rebase (--continue | --skip | --abort)'], [['--continue', 'continue after resolving conflicts'], ['--abort', 'abort and restore the original branch'], ['--skip', 'skip the current commit']]],
  'cherry-pick': ['Apply the changes introduced by some existing commits', ['git cherry-pick <commit>...', 'git cherry-pick (--continue | --abort)'], []],
  revert: ['Revert some existing commits', ['git revert <commit>...', 'git revert (--continue | --abort)'], [['--no-edit', 'do not open an editor for the message']]],
  stash: ['Stash the changes in a dirty working directory away', ['git stash [push [-m <message>] [-u]]', 'git stash (list | show | pop | apply | drop | clear)'], [['-m, --message <msg>', 'describe the stash'], ['-u, --include-untracked', 'also stash untracked files']]],
  tag: ['Create, list, delete or verify a tag object', ['git tag [-a] [-m <msg>] <tagname> [<commit>]', 'git tag -d <tagname>...', 'git tag [-n[<num>]] [-l [<pattern>...]]'], [['-a, --annotate', 'annotated tag, needs a message'], ['-m <msg>', 'tag message'], ['-d, --delete', 'delete tags'], ['-n[<num>]', 'print <num> lines of each tag message'], ['-l, --list', 'list tag names']]],
  remote: ['Manage set of tracked repositories', ['git remote [-v | --verbose]', 'git remote add <name> <url>', 'git remote rename <old> <new>', 'git remote remove <name>', 'git remote set-url <name> <newurl>'], [['-v, --verbose', 'show the URL after the name']]],
  fetch: ['Download objects and refs from another repository', ['git fetch [<repository>] [--prune]'], [['-p, --prune', 'remove remote-tracking refs that no longer exist on the remote']]],
  pull: ['Fetch from and integrate with another repository or a local branch', ['git pull [--rebase | --no-rebase] [<repository> [<branch>]]'], [['--rebase', 'rebase your commits on top of the upstream'], ['--no-rebase', 'merge the upstream (default)']]],
  push: ['Update remote refs along with associated objects', ['git push [-u] [--force] [<repository> [<refspec>...]]', 'git push <repository> --delete <branch>', 'git push --tags'], [['-u, --set-upstream', 'set upstream for git pull/status'], ['-f, --force', 'force updates'], ['--tags', 'push all tags'], ['-d, --delete', 'delete refs on the remote']]],
  'ls-files': ['Show information about files in the index and the working tree', ['git ls-files [-c] [-m] [-d] [-o] [-i] [-s] [--exclude-standard] [<file>...]'], [['-c, --cached', 'tracked files (default)'], ['-m, --modified', 'modified files'], ['-d, --deleted', 'deleted files'], ['-o, --others', 'untracked files'], ['-i, --ignored', 'ignored files (with -o and --exclude-standard)'], ['-s, --stage', 'show mode, object name and stage']]],
  'ls-tree': ['List the contents of a tree object', ['git ls-tree [-r] [-d] [-t] [-l] [--name-only] <tree-ish> [<path>...]'], [['-r', 'recurse into subtrees'], ['-d', 'only show trees'], ['-t', 'show trees when recursing'], ['-l, --long', 'include object size'], ['--name-only', 'list only filenames']]],
  'symbolic-ref': ['Read, modify and delete symbolic refs', ['git symbolic-ref [--short] <name>', 'git symbolic-ref <name> <ref>'], [['--short', 'shorten ref output (refs/heads/main -> main)']]],
  help: ['Display help information about Git', ['git help [-a | --all] [-g | --guides] [<command> | <guide>]'], [['-a, --all', 'print all available commands'], ['-g, --guides', 'print list of useful guides']]]
};
const GUIDES = [
  ['attributes', 'Defining attributes per path'], ['cli', 'Git command-line interface and conventions'], ['core-tutorial', 'A Git core tutorial for developers'],
  ['everyday', 'A useful minimum set of commands for Everyday Git'], ['faq', 'Frequently asked questions about using Git'], ['glossary', 'A Git Glossary'],
  ['ignore', 'Specifies intentionally untracked files to ignore'], ['modules', 'Defining submodule properties'], ['revisions', 'Specifying revisions and ranges for Git'],
  ['submodules', 'Mounting one repository inside another'], ['tutorial', 'A tutorial introduction to Git'], ['workflows', 'An overview of recommended workflows with Git']
];

const HELP = [
  'Shell:  ls [-a]  cat <file>  echo "text" > file  echo "more" >> file  echo -e "a\\nb" > file',
  '        touch <file>  rm [-r] <path>  mv <a> <b>  mkdir [-p]  rmdir  cd <dir>|..  pwd',
  '        nano|edit <file>  clear',
  'Git:    init  clone  status [-s]  add  commit [-a] [-m] [--amend]  log [--oneline] [--all] [--graph]',
  '        diff [--staged]  show  restore [--staged]  rm [--cached]  mv  reset [--soft|--mixed|--hard]',
  '        branch [-d|-D|-m|-a|-v]  switch [-c]  checkout [-b]  merge [--no-ff|--abort]',
  '        rebase [--continue|--abort|--skip]  cherry-pick  revert  stash [push|list|pop|apply|drop|show]',
  '        tag [-a] [-m] [-d]  remote [-v|add|remove|rename|set-url]  fetch [--prune]  pull [--rebase]',
  '        push [-u] [--force] [--tags] [--delete]  config [--global] [--list]  blame  symbolic-ref',
  '        ls-files [-m|-d|-o|-i|-s] [--exclude-standard]  ls-tree [-r] [-d] [-t] [-l] [--name-only] <tree-ish>',
  'Docs:   git help <command>  git <command> -h  git help -g  git help --all',
  'GitHub: gh pr create|list|view|status|merge|checkout|close   gh issue create|list|view|close',
  '        gh repo create|clone|view   gh browse   gh --version',
  'Chain commands with &&. Use ↑/↓ for history. Nothing here touches your real files or GitHub.'
].join('\n');

const GH_HELP = [
  'Work seamlessly with GitHub from the command line.  (simulated)', '',
  'USAGE', '  gh <command> <subcommand> [flags]', '',
  'CORE COMMANDS',
  '  browse:      Open repositories, issues, pull requests, and more in the browser',
  '  issue:       Manage issues            (create, list, view, close)',
  '  pr:          Manage pull requests     (create, list, view, status, merge, checkout, close)',
  '  repo:        Manage repositories      (create, clone, view)', '',
  'ADDITIONAL COMMANDS',
  '  auth:        Authenticate gh and git with GitHub   (gh auth status)', '',
  'FLAGS',
  '  --help      Show help for command',
  '  --version   Show gh version', '',
  'EXAMPLES',
  '  $ gh repo create my-project --public',
  '  $ gh repo clone you/notes-app',
  '  $ gh issue list',
  '  $ gh pr create --title "Fix login" --body "Closes #1"',
  '  $ gh pr status',
  '  $ gh pr merge --squash --delete-branch'
].join('\n');

class GitSim {
  constructor() { this.C = {}; this.S = {}; this.seq = 0; this.dir = 'project'; this.meta = {}; this.gcfg = {}; this.hist = []; this.fresh(); }
  fresh() {
    this.inited = false; this.work = {}; this.index = {}; this.branches = {}; this.bseq = {}; this.tags = {};
    this.rrefs = {}; this.head = { branch: 'main' }; this.remotes = {}; this.upstream = {}; this.stashes = [];
    this.op = null; this.cfg = {}; this.prev = null; this.cwd = ''; this.dirs = new Set();
  }

  /* ---------- running ---------- */
  run(line) {
    this.o = []; this.ui = {}; this.err = false;
    if (String(line).trim()) this.hist.push(String(line).trim());
    const t = tokenize(line);
    if (t.error) return { text: 'bash: ' + t.error, error: true };
    for (const g of t.groups) {
      try { this.cmd(g); }
      catch (e) {
        if (e && e.git) { if (e.msg) this.o.push(e.msg); this.err = true; }
        else { this.o.push('simulator error: ' + (e && e.message)); this.err = true; if (typeof console !== 'undefined') console.error(e); }
      }
      if (this.err) break;
    }
    return Object.assign({ text: this.o.join('\n'), error: this.err }, this.ui);
  }
  script(src) {
    const n = this.hist.length;
    try { this.scriptLines(src); } finally { this.hist.length = n; }
  }
  scriptLines(src) {
    for (const raw of String(src).split('\n')) {
      const l = raw.trim(); if (!l || l.startsWith('#')) continue;
      const r = this.run(l);
      if (r.error) throw new Error('setup failed at "' + l + '": ' + r.text);
    }
  }
  p(s) { this.o.push(s); }
  die(msg) { throw { git: true, msg }; }

  cmd(a) {
    const c = a[0];
    if (typeof c !== 'string') this.die('bash: syntax error near unexpected token `' + c.op + "'");
    const args = a.slice(1);
    switch (c) {
      case 'git': return this.git(args);
      case 'gh': return this.gh(args);
      case 'echo': return this.echo(args);
      case 'printf': return this.echo(['-n', '-e'].concat(args));
      case 'cat': return this.cat(args);
      case 'ls': return this.ls(args);
      case 'touch': args.filter(x => typeof x === 'string' && !x.startsWith('-')).forEach(f => { const p = this.path(f); if (this.isDir(p)) return; if (this.work[p] === undefined) this.work[p] = ''; }); return;
      case 'rm': return this.shrm(args);
      case 'mv': return this.shmv(args);
      case 'mkdir': return this.mkdir(args);
      case 'rmdir': return this.rmdir(args);
      case 'pwd': return this.p('/home/you/' + this.dir + (this.cwd ? '/' + this.cwd : ''));
      case 'cd': return this.cd(args);
      case 'clear': this.ui.clear = true; return;
      case 'help': return this.p(HELP);
      case 'nano': case 'vim': case 'vi': case 'code': case 'edit': case 'open': {
        const f = args.find(x => typeof x === 'string' && !x.startsWith('-'));
        if (!f) this.die(c + ': name a file to edit, e.g. ' + c + ' index.html');
        this.ui.edit = this.path(f); return;
      }
      case 'whoami': return this.p('you');
      case 'history': return;
      default: this.die('bash: ' + c + ': command not found (type help to see what this simulator supports)');
    }
  }

  /* ---------- shell ---------- */
  // Resolve a path typed by the user to a path from the repository root, relative to the current folder.
  path(s) {
    s = String(s);
    const home = '/home/you/' + this.dir;
    let base = this.cwd;
    if (s === '~' || s === home || s.startsWith('~/' + this.dir + '/') || s === '~/' + this.dir || s.startsWith(home + '/')) { s = s.replace(/^~\/?/, '/home/you/').replace(/^\/home\/you\/+/, '/home/you/'); s = s.slice(home.length); base = ''; }
    else if (s.startsWith('/')) { s = s.slice(1); base = ''; }
    const out = base ? base.split('/') : [];
    for (const seg of s.split('/')) {
      if (seg === '' || seg === '.') continue;
      if (seg === '..') { out.pop(); continue; }
      out.push(seg);
    }
    return out.join('/');
  }
  // Show a root-relative path the way it looks from the current folder.
  rel(p) {
    if (!this.cwd) return p;
    const a = this.cwd.split('/'), b = p.split('/'); let i = 0;
    while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
    return '../'.repeat(a.length - i) + b.slice(i).join('/');
  }
  isDir(p) { return p === '' || this.dirs.has(p) || keys(this.work).some(k => k.startsWith(p + '/')); }
  needParent(p, who) {
    const par = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
    if (!this.isDir(par)) this.die(who + ': No such file or directory');
  }
  mkdir(a) {
    const deep = a.some(x => typeof x === 'string' && /^-[a-z]*p/.test(x));
    const names = a.filter(x => typeof x === 'string' && !x.startsWith('-'));
    if (!names.length) this.die('usage: mkdir [-p] directory ...');
    for (const n of names) {
      const p = this.path(n);
      if (this.work[p] !== undefined || (p && this.isDir(p) && !deep)) this.die('mkdir: ' + n + ': File exists');
      if (!p) continue;
      if (!deep) this.needParent(p, 'mkdir: ' + n);
      const segs = p.split('/');
      for (let k = 1; k <= segs.length; k++) {
        const d = segs.slice(0, k).join('/');
        if (this.work[d] !== undefined) this.die('mkdir: ' + n + ': Not a directory');
        this.dirs.add(d);
      }
    }
  }
  rmdir(a) {
    for (const n of a.filter(x => typeof x === 'string' && !x.startsWith('-'))) {
      const p = this.path(n);
      if (!p || !this.isDir(p)) this.die('rmdir: ' + n + ': No such file or directory');
      if (keys(this.work).some(k => k.startsWith(p + '/')) || [...this.dirs].some(d => d.startsWith(p + '/'))) this.die('rmdir: ' + n + ': Directory not empty');
      this.dirs.delete(p);
      if (this.cwd === p || this.cwd.startsWith(p + '/')) this.cwd = '';
    }
  }
  cd(a) {
    const d = a.find(x => typeof x === 'string');
    if (d === undefined || d === '~' || d === '~/' + this.dir) { this.cwd = ''; return; }
    // Leaving the project folder isn't simulated: going above it just stays at the top.
    const p = this.path(d);
    if (!this.cwd && d.replace(/\/$/, '') === this.dir && !this.isDir(p)) return;
    if (this.work[p] !== undefined) this.die('cd: not a directory: ' + d);
    if (!this.isDir(p)) this.die('cd: no such file or directory: ' + d);
    this.cwd = p;
  }
  echo(a) {
    let i = 0, e = false, n = false;
    while (a[i] === '-e' || a[i] === '-n' || a[i] === '-en' || a[i] === '-ne') { if (a[i].includes('e')) e = true; if (a[i].includes('n')) n = true; i++; }
    const ri = a.findIndex(x => typeof x === 'object');
    let text = a.slice(i, ri < 0 ? a.length : ri).join(' ');
    if (e) text = text.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
    if (!n) text += '\n';
    if (ri < 0) { this.p(text.replace(/\n$/, '')); return; }
    const f = a[ri + 1];
    if (typeof f !== 'string') this.die("bash: syntax error near unexpected token `newline'");
    const p = this.path(f);
    if (this.isDir(p)) this.die('bash: ' + f + ': Is a directory');
    this.work[p] = a[ri].op === '>>' ? (this.work[p] || '') + text : text;
  }
  cat(a) {
    for (const f of a) {
      if (typeof f !== 'string' || f.startsWith('-')) continue;
      const p = this.path(f);
      if (this.work[p] === undefined) { if (this.isDir(p)) this.die('cat: ' + f + ': Is a directory'); this.die('cat: ' + f + ': No such file or directory'); }
      this.p(this.work[p].replace(/\n$/, ''));
    }
  }
  ls(a) {
    const all = a.some(x => typeof x === 'string' && /^-[a-z]*a/.test(x));
    const d = a.find(x => typeof x === 'string' && !x.startsWith('-'));
    const at = this.path(d === undefined ? '.' : d), pre = at ? at + '/' : '';
    if (d && this.work[at] !== undefined) return this.p(d);
    if (!this.isDir(at)) this.die('ls: ' + d + ': No such file or directory');
    const names = new Set();
    for (const p of keys(this.work).concat([...this.dirs].map(x => x + '/'))) { if (!p.startsWith(pre) || p === pre) continue; const seg = p.slice(pre.length).split('/'); names.add(seg.length > 1 ? seg[0] + '/' : seg[0]); }
    let list = [...names].sort();
    if (!all) list = list.filter(x => !x.startsWith('.'));
    else if (!at && this.inited) list.unshift('.git/');
    if (list.length) this.p(list.join('  '));
  }
  shrm(a) {
    const r = a.some(x => typeof x === 'string' && /^-[a-z]*r/i.test(x));
    for (const f of a) {
      if (typeof f !== 'string' || f.startsWith('-')) continue;
      const p = this.path(f);
      if (this.work[p] !== undefined) { delete this.work[p]; continue; }
      if (!p || !this.isDir(p)) this.die('rm: ' + f + ': No such file or directory');
      if (!r) this.die('rm: ' + f + ': is a directory (use rm -r)');
      keys(this.work).filter(k => k.startsWith(p + '/')).forEach(k => delete this.work[k]);
      [...this.dirs].filter(x => x === p || x.startsWith(p + '/')).forEach(x => this.dirs.delete(x));
      if (this.cwd === p || this.cwd.startsWith(p + '/')) this.cwd = '';
    }
  }
  shmv(a) {
    const [x, y] = a.filter(v => typeof v === 'string' && !v.startsWith('-'));
    if (!y) this.die('usage: mv source target');
    const s = this.path(x), t = this.path(y);
    if (this.work[s] === undefined) this.die('mv: rename ' + x + ' to ' + y + ': No such file or directory');
    const dest = this.isDir(t) ? (t ? t + '/' : '') + s.split('/').pop() : t;
    this.work[dest] = this.work[s]; delete this.work[s];
  }

  /* ---------- core helpers ---------- */
  headId() { return this.head.branch !== undefined ? this.branches[this.head.branch] : this.head.detached; }
  tree(id) { return id ? this.C[id].tree : {}; }
  headTree() { return this.tree(this.headId()); }
  cur() { return this.head.branch; }
  setHead(id) {
    if (this.head.branch !== undefined) { if (!this.bseq[this.head.branch]) this.bseq[this.head.branch] = ++this.seq; this.branches[this.head.branch] = id; }
    else this.head.detached = id;
  }
  anc(id) { const s = new Set(), st = id ? [id] : []; while (st.length) { const x = st.pop(); if (s.has(x)) continue; s.add(x); for (const p of this.C[x].parents) st.push(p); } return s; }
  isAnc(a, b) { return !!a && !!b && this.anc(b).has(a); }
  mbase(a, b) { const A = this.anc(a); let best = null; for (const x of this.anc(b)) if (A.has(x) && (!best || this.C[x].seq > this.C[best].seq)) best = x; return best; }
  firstParents(id) { const r = []; while (id) { r.push(id); id = this.C[id].parents[0]; } return r; }
  mk(tree, parents, msg, author) {
    this.seq++;
    let id = hash7(msg + '|' + this.seq + '|' + parents.join(',') + '|' + JSON.stringify(tree));
    while (this.C[id]) id = hash7(id + 'x');
    const clean = {}; keys(tree).forEach(k => { if (tree[k] !== undefined) clean[k] = tree[k]; });
    const who = author || this.getCfg('user.name') || 'You';
    this.C[id] = { id, tree: clean, parents: parents.filter(Boolean), msg, seq: this.seq, author: who, email: (!author && this.getCfg('user.email')) || who.toLowerCase().replace(/\W+/g, '') + '@example.com' };
    return id;
  }
  prefix(s) { if (!/^[0-9a-f]{4,40}$/.test(s)) return null; const ids = keys(this.C).filter(k => k.startsWith(s.slice(0, 7)) && s.startsWith(k.slice(0, s.length))); return ids.length === 1 ? ids[0] : null; }
  resolve(rev) {
    if (!rev) return null;
    const m = String(rev).match(/^(.*?)((?:[~^]\d*)*)$/);
    let base = m[1]; const suf = m[2];
    let id;
    if (base === 'HEAD' || base === '@' || base === '') id = this.headId();
    else if (this.branches[base]) id = this.branches[base];
    else if (this.tags[base]) id = this.tags[base].id;
    else if (this.rrefs[base]) id = this.rrefs[base];
    else if (this.rrefs[base.replace(/^(refs\/)?remotes\//, '')]) id = this.rrefs[base.replace(/^(refs\/)?remotes\//, '')];
    else if (this.remotes[base] && this.rrefs[base + '/main']) id = this.rrefs[base + '/main'];
    else id = this.prefix(base);
    if (!id) return null;
    for (const s of (suf.match(/[~^]\d*/g) || [])) {
      const n = s.length > 1 ? +s.slice(1) : 1;
      if (s[0] === '~') { for (let k = 0; k < n; k++) { id = this.C[id].parents[0]; if (!id) return null; } }
      else if (n > 0) { id = this.C[id].parents[n - 1]; if (!id) return null; }
    }
    return id;
  }
  need(rev) { const id = this.resolve(rev); if (!id) this.die("fatal: ambiguous argument '" + rev + "': unknown revision or path not in the working tree."); return id; }
  short(id) { const c = this.C[id]; return id + ' ' + c.msg.split('\n')[0]; }

  ignoreRules() {
    const src = this.work['.gitignore']; if (!src) return [];
    return lines(src).map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => {
      let neg = false, dir = false;
      if (l[0] === '!') { neg = true; l = l.slice(1); }
      if (l.endsWith('/')) { dir = true; l = l.slice(0, -1); }
      const anchored = l.includes('/'); if (l[0] === '/') l = l.slice(1);
      const re = new RegExp('^' + l.replace(/\*\*\/?/g, '\u0001').split('').map(ch => ch === '*' ? '[^/]*' : ch === '?' ? '[^/]' : ch === '\u0001' ? '(?:.*/)?' : /[.+^${}()|[\]\\]/.test(ch) ? '\\' + ch : ch).join('') + '$');
      return { neg, dir, anchored, re };
    });
  }
  ignored(p) {
    const rules = this.ignoreRules(); if (!rules.length) return false;
    const segs = p.split('/'); let res = false;
    for (const r of rules) {
      let hit = false;
      for (let k = 1; k <= segs.length; k++) {
        const isDir = k < segs.length;
        if (r.dir && !isDir) continue;
        const sub = r.anchored ? segs.slice(0, k).join('/') : segs[k - 1];
        if (r.re.test(sub)) hit = true;
      }
      if (hit) res = !r.neg;
    }
    return res;
  }
  changes() {
    const H = this.headTree(), I = this.index, W = this.work;
    const cs = this.op ? this.op.conflicts : new Set();
    const staged = [], unstaged = [], untracked = [], ignored = [];
    for (const p of union(H, I)) if (!cs.has(p) && H[p] !== I[p]) staged.push([H[p] === undefined ? 'new file' : I[p] === undefined ? 'deleted' : 'modified', p]);
    for (const p of keys(I).sort()) if (!cs.has(p) && W[p] !== I[p]) unstaged.push([W[p] === undefined ? 'deleted' : 'modified', p]);
    for (const p of keys(W).sort()) if (I[p] === undefined && !cs.has(p)) (this.ignored(p) ? ignored : untracked).push(p);
    return { staged, unstaged, untracked, ignored, conflicts: [...cs].sort() };
  }
  isClean() { const c = this.changes(); return !c.staged.length && !c.unstaged.length && !c.conflicts.length; }
  requireClean(what) {
    if (this.op) this.die('fatal: You have not concluded your ' + this.op.kind + '.\nPlease finish it (resolve, git add, then git commit or git ' + this.op.kind + ' --continue) or abort it (git ' + this.op.kind + ' --abort) before you ' + what + '.');
    const c = this.changes();
    const files = c.staged.concat(c.unstaged).map(x => x[1]);
    if (files.length) this.die('error: Your local changes to the following files would be overwritten by ' + what + ':\n\t' + [...new Set(files)].join('\n\t') + '\nPlease commit your changes or stash them before you ' + what + '.\nAborting');
  }
  moveTo(id, what) {
    const O = this.headTree(), N = this.tree(id), I = this.index, W = this.work;
    const dirty = p => I[p] !== O[p] || (I[p] !== undefined && W[p] !== I[p]);
    const bad = [], badU = [];
    for (const p of union(O, N, I)) if (dirty(p) && O[p] !== N[p] && !(I[p] === N[p] && W[p] === N[p])) bad.push(p);
    for (const p of keys(N)) if (O[p] === undefined && I[p] === undefined && W[p] !== undefined && W[p] !== N[p]) badU.push(p);
    if (bad.length) this.die('error: Your local changes to the following files would be overwritten by ' + (what || 'checkout') + ':\n\t' + bad.join('\n\t') + '\nPlease commit your changes or stash them before you switch branches.\nAborting');
    if (badU.length) this.die('error: The following untracked working tree files would be overwritten by ' + (what || 'checkout') + ':\n\t' + badU.join('\n\t') + '\nPlease move or remove them before you switch branches.\nAborting');
    for (const p of union(O, N)) {
      if (dirty(p)) continue;
      if (N[p] === undefined) { delete I[p]; delete W[p]; } else { I[p] = N[p]; W[p] = N[p]; }
    }
  }
  merge3(B, O, T, lo, lt) {
    const tree = {}, conflicts = [], touched = [];
    for (const p of union(B, O, T)) {
      const b = B[p], o = O[p], t = T[p];
      if (o === t) { if (o !== undefined) tree[p] = o; continue; }
      if (b === o) { if (t !== undefined) tree[p] = t; continue; }
      if (b === t) { if (o !== undefined) tree[p] = o; continue; }
      touched.push(p);
      if (o !== undefined && t !== undefined) {
        const m = mergeLines(b, o, t, lo, lt);
        if (m.clean) { tree[p] = m.text; continue; }
        conflicts.push({ p, kind: 'content', content: m.text });
      } else conflicts.push({ p, kind: 'modify/delete', content: o !== undefined ? o : t, deletedBy: o === undefined ? 'us' : 'them' });
      if (o !== undefined) tree[p] = o;
    }
    return { tree, conflicts, touched };
  }
  applyRes(res) {
    const O = this.headTree();
    for (const p of union(O, res.tree)) { if (res.tree[p] === undefined) delete this.work[p]; else this.work[p] = res.tree[p]; }
    this.index = Object.assign({}, res.tree);
    for (const c of res.conflicts) this.work[c.p] = c.content;
  }
  printConflicts(res) {
    for (const p of res.touched) this.p('Auto-merging ' + p);
    for (const c of res.conflicts) this.p(c.kind === 'content' ? 'CONFLICT (content): Merge conflict in ' + c.p : 'CONFLICT (modify/delete): ' + c.p + ' deleted in ' + (c.deletedBy === 'us' ? 'HEAD' : 'theirs') + ' and modified in ' + (c.deletedBy === 'us' ? 'theirs' : 'HEAD') + '.');
  }
  stat(A, B) {
    const ps = union(A, B).filter(p => A[p] !== B[p]);
    let ins = 0, del = 0;
    for (const p of ps) { for (const op of lcsOps(lines(A[p]), lines(B[p]))) { if (op === '+') ins++; if (op === '-') del++; } }
    for (const p of ps) this.p(' ' + p + ' | ' + (A[p] === undefined ? 'new' : B[p] === undefined ? 'deleted' : 'changed'));
    this.p(' ' + plural(ps.length, 'file') + ' changed' + (ins ? ', ' + plural(ins, 'insertion') + '(+)' : '') + (del ? ', ' + plural(del, 'deletion') + '(-)' : ''));
  }
  report(id, root) {
    const c = this.C[id]; const where = this.head.branch !== undefined ? this.head.branch : 'detached HEAD ' + id;
    this.p('[' + where + (root ? ' (root-commit)' : '') + ' ' + id + '] ' + c.msg.split('\n')[0]);
    const A = this.tree(c.parents[0]); const n = union(A, c.tree).filter(p => A[p] !== c.tree[p]).length;
    this.p(' ' + plural(n, 'file') + ' changed');
  }
  tracking() {
    const b = this.head.branch; if (b === undefined) return null;
    const u = this.upstream[b]; if (!u) return null;
    const r = this.rrefs[u], l = this.branches[b];
    if (!l) return null;
    if (!r) return "Your branch is based on '" + u + "', but the upstream is gone.\n  (use \"git branch --unset-upstream\" to fixup)";
    const A = this.anc(l), B = this.anc(r); let ahead = 0, behind = 0;
    A.forEach(x => { if (!B.has(x)) ahead++; }); B.forEach(x => { if (!A.has(x)) behind++; });
    if (!ahead && !behind) return "Your branch is up to date with '" + u + "'.";
    if (ahead && !behind) return "Your branch is ahead of '" + u + "' by " + plural(ahead, 'commit') + '.\n  (use "git push" to publish your local commits)';
    if (!ahead) return "Your branch is behind '" + u + "' by " + plural(behind, 'commit') + ', and can be fast-forwarded.\n  (use "git pull" to update your local branch)';
    return "Your branch and '" + u + "' have diverged,\nand have " + ahead + ' and ' + behind + ' different commits each, respectively.\n  (use "git pull" if you want to integrate the remote branch with yours)';
  }
  decor() {
    const d = {}; const add = (id, s) => { (d[id] = d[id] || []).push(s); };
    if (this.head.branch === undefined && this.head.detached) add(this.head.detached, 'HEAD');
    for (const b of keys(this.branches).sort((x, y) => (x === this.head.branch ? -1 : y === this.head.branch ? 1 : x < y ? -1 : 1)))
      add(this.branches[b], b === this.head.branch ? 'HEAD -> ' + b : b);
    for (const r of keys(this.rrefs).sort()) add(this.rrefs[r], r);
    for (const t of keys(this.tags).sort()) add(this.tags[t].id, 'tag: ' + t);
    return d;
  }

  /* ---------- git ---------- */
  git(a) {
    const sub = a[0], args = a.slice(1).filter(x => typeof x === 'string');
    if (!sub || sub === '--help') return this.p(HELP);
    if (sub === '--version' || sub === 'version') return this.p('git version 2.47.0 (simulator)');
    if (sub === 'help') return this.helpCmd(args);
    if (DOCS[sub] && args.includes('--help')) return this.helpCmd([sub]);
    if (DOCS[sub] && args.includes('-h') && !(sub === 'branch' && args.length > 1)) return this.usage(sub);
    if (!this.builtin(sub)) {
      const al = this.getCfg('alias.' + sub);
      if (al !== undefined) return this.runAlias(sub, al, a.slice(1));
    }
    if (!['init', 'clone', 'config'].includes(sub) && !this.inited) this.die('fatal: not a git repository (or any of the parent directories): .git');
    const fn = this.builtin(sub);
    if (!fn) this.die("git: '" + sub + "' is not a git command, or this simulator doesn't support it. Type help.");
    return fn.call(this, args);
  }
  builtin(sub) {
    return {
      init: this.init, status: this.status, add: this.add, commit: this.commit, log: this.log, diff: this.diff,
      show: this.show, branch: this.branch, switch: a2 => this.switchCmd(a2, false), checkout: a2 => this.switchCmd(a2, true),
      restore: this.restore, reset: this.reset, merge: this.merge, rebase: this.rebase, 'cherry-pick': this.cherryPick,
      revert: this.revert, stash: this.stash, tag: this.tag, remote: this.remote, fetch: this.fetch, pull: this.pull,
      push: this.push, clone: this.clone, config: this.config, rm: this.grm, mv: this.gmv,
      'ls-files': this.lsFiles, 'ls-tree': this.lsTree, blame: this.blame, 'symbolic-ref': this.symbolicRef
    }[sub] || null;
  }
  /* ---------- documentation ---------- */
  helpCmd(a) {
    if (a.includes('-g') || a.includes('--guides')) {
      this.p('The Git concept guides are:\n' + GUIDES.map(([n, d]) => '   ' + n.padEnd(16) + d).join('\n') + '\n\n\'git help <concept>\' to read about a specific subcommand or concept.\n(simulator: the guides themselves are not included here; read them at https://git-scm.com/docs)');
      return;
    }
    if (a.includes('-a') || a.includes('--all')) {
      const names = keys(DOCS).filter(n => n !== 'help').sort();
      this.p('See \'git help <command>\' to read about a specific subcommand\n\nMain Porcelain Commands\n' + names.map(n => '   ' + n.padEnd(16) + DOCS[n][0]).join('\n'));
      const al = keys(Object.assign({}, this.gcfg, this.cfg)).filter(k => k.startsWith('alias.'));
      if (al.length) this.p('\nCommand aliases\n' + al.map(k => '   ' + k.slice(6).padEnd(16) + this.getCfg(k)).join('\n'));
      return;
    }
    const name = a.find(x => !x.startsWith('-'));
    if (!name) return this.p(HELP + '\n\nSee \'git help <command>\' for one command, \'git help -a\' for all of them and \'git help -g\' for concept guides.');
    const al = this.getCfg('alias.' + name);
    if (!DOCS[name] && al !== undefined) return this.p("'" + name + "' is aliased to '" + al + "'");
    const g = GUIDES.find(x => x[0] === name || 'git' + x[0] === name);
    if (g) return this.p('GIT' + g[0].toUpperCase() + '\n\nNAME\n       git' + g[0] + ' - ' + g[1] + '\n\n(simulator: read the full guide at https://git-scm.com/docs/git' + g[0] + ')');
    const d = DOCS[name];
    if (!d) this.die("No manual entry for git-" + name);
    const [sum, use, opts] = d;
    this.p('GIT-' + name.toUpperCase() + '(1)\n\nNAME\n       git-' + name + ' - ' + sum + '\n\nSYNOPSIS\n' + use.map(u => '       ' + u).join('\n') +
      (opts.length ? '\n\nOPTIONS\n' + opts.map(([f, t]) => '       ' + f + '\n           ' + t).join('\n\n') : '') +
      '\n\n(simulator: a short version of the manual. Real Git opens the full page; see https://git-scm.com/docs/git-' + name + ')');
  }
  usage(name) {
    const [, use, opts] = DOCS[name];
    const w = Math.max(20, ...opts.map(o => o[0].length + 4));
    this.p(use.map((u, i) => (i ? '   or: ' : 'usage: ') + u).join('\n') + (opts.length ? '\n\n' + opts.map(([f, t]) => ('    ' + f).padEnd(w + 2) + t).join('\n') : ''));
  }
  /* ---------- config and aliases ---------- */
  // Section and variable names are case-insensitive (init.defaultBranch == init.defaultbranch).
  cfgKey(k) { return String(k).replace(/^([^.]+)/, m => m.toLowerCase()).replace(/\.([^.]+)$/, m => m.toLowerCase()); }
  getCfg(k) { k = this.cfgKey(k); return this.cfg[k] !== undefined ? this.cfg[k] : this.gcfg[k]; }
  runAlias(name, al, rest) {
    this.aliasDepth = (this.aliasDepth || 0) + 1;
    try {
      if (this.aliasDepth > 5) this.die("fatal: alias loop detected: expansion of '" + name + "' does not terminate");
      if (al.startsWith('!')) {
        // Shell alias: the text after ! runs as a shell command, with your arguments added at the end.
        const q = x => typeof x === 'string' ? '"' + x.replace(/(["\\$`])/g, '\\$1') + '"' : x.op;
        const t = tokenize(al.slice(1) + (rest.length ? ' ' + rest.map(q).join(' ') : ''));
        if (t.error) this.die('bash: ' + t.error);
        for (const g of t.groups) this.cmd(g);
        return;
      }
      const t = tokenize(al);
      if (t.error || t.groups.length !== 1) this.die("fatal: bad alias.'" + name + "' string: " + al);
      const g = t.groups[0];
      if (g[0] === name) this.die("fatal: alias loop detected: expansion of '" + name + "' does not terminate");
      return this.git(g.concat(rest));
    } finally { this.aliasDepth--; }
  }
  init(a) {
    let dir = null, b = null;
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '-b' || x === '--initial-branch') b = a[++i];
      else if (x.startsWith('--initial-branch=')) b = x.slice(17);
      else if (x === '-q' || x === '--quiet') { /* */ }
      else if (x.startsWith('-')) this.die("error: unknown option '" + x + "'");
      else dir = x;
    }
    if (dir && dir.replace(/\/$/, '') !== '.' && !(this.cwd === '' && dir.replace(/\/$/, '') === this.dir)) {
      // This sandbox holds one repository; `git init name` makes that repository live in a new folder `name`.
      if (this.inited) this.die("simulator: this sandbox already holds a repository ('" + this.dir + "'). Run git init without a folder name to reinitialize it, or press Reset.");
      if (keys(this.work).length || this.cwd) this.die('simulator: git init <folder> only works in an empty sandbox. Run plain git init to make a repository here.');
      this.dir = dir.replace(/\/$/, '').split('/').pop();
      this.inited = true; this.head = { branch: b || this.getCfg('init.defaultBranch') || 'main' };
      this.p('Initialized empty Git repository in /home/you/' + this.dir + '/.git/\n(simulator: you are now inside ' + this.dir + '/)');
      return;
    }
    if (this.inited) {
      if (b) this.p("warning: re-init: ignored --initial-branch=" + b);
      return this.p('Reinitialized existing Git repository in /home/you/' + this.dir + '/.git/');
    }
    this.inited = true; this.head = { branch: b || this.getCfg('init.defaultBranch') || 'main' };
    this.p('Initialized empty Git repository in /home/you/' + this.dir + '/.git/');
  }
  config(a) {
    let scope = null, list = false, unset = false, origin = false, get = false; const pos = [];
    for (const x of a) {
      if (x === '--global') scope = 'global'; else if (x === '--local') scope = 'local';
      else if (x === '--list' || x === '-l') list = true; else if (x === '--unset') unset = true;
      else if (x === '--show-origin') origin = true; else if (x === '--get') get = true;
      else if (x === '--system') this.die('simulator: --system config is not simulated; use --global or --local');
      else if (x.startsWith('-')) this.die("error: unknown option '" + x + "'");
      else pos.push(x);
    }
    if (scope === 'local' && !this.inited) this.die('fatal: --local can only be used inside a git repository');
    const file = sc => sc === 'global' ? 'file:/home/you/.gitconfig' : 'file:.git/config';
    if (list) {
      const show = (sc, o) => keys(o).forEach(k => this.p((origin ? file(sc) + '\t' : '') + k + '=' + o[k]));
      if (scope !== 'local') show('global', this.gcfg);
      if (scope !== 'global' && this.inited) show('local', this.cfg);
      return;
    }
    if (!pos[0]) this.die('usage: git config [--global | --local] <name> [<value>]\n   or: git config [--global | --local] --list');
    if (!/^[a-z][\w-]*\.(.+\.)?[\w-]+$/i.test(pos[0])) this.die('error: key does not contain a section: ' + pos[0]);
    const k = this.cfgKey(pos[0]);
    if (unset) { const o = scope === 'global' ? this.gcfg : this.cfg; if (o[k] === undefined) { this.err = true; return; } delete o[k]; return; }
    if (pos.length === 1 || get) {
      const v = scope === 'global' ? this.gcfg[k] : scope === 'local' ? this.cfg[k] : this.getCfg(k);
      if (v !== undefined) this.p(v); else this.err = true; return;
    }
    if (scope !== 'global' && !this.inited) this.die('fatal: not in a git directory\n(use --global to set it for all your repositories)');
    (scope === 'global' ? this.gcfg : this.cfg)[k] = pos.slice(1).join(' ');
  }
  status(a) {
    const ch = this.changes();
    if (a.includes('-s') || a.includes('--short') || a.includes('--porcelain')) {
      const m = {};
      ch.staged.forEach(([k, p]) => { m[p] = m[p] || [' ', ' ']; m[p][0] = k === 'new file' ? 'A' : k === 'deleted' ? 'D' : 'M'; });
      ch.unstaged.forEach(([k, p]) => { m[p] = m[p] || [' ', ' ']; m[p][1] = k === 'deleted' ? 'D' : 'M'; });
      ch.conflicts.forEach(p => { m[p] = ['U', 'U']; });
      keys(m).sort().forEach(p => this.p(m[p].join('') + ' ' + this.rel(p)));
      this.collapse(ch.untracked).forEach(p => this.p('?? ' + this.rel(p)));
      return;
    }
    const L = [];
    if (this.head.branch !== undefined) L.push('On branch ' + this.head.branch); else L.push('HEAD detached at ' + this.head.detached);
    const tr = this.tracking(); if (tr) L.push(tr);
    if (this.op) {
      const k = this.op.kind;
      if (k === 'merge') L.push(ch.conflicts.length ? 'You have unmerged paths.\n  (fix conflicts and run "git commit")\n  (use "git merge --abort" to abort the merge)' : 'All conflicts fixed but you are still merging.\n  (use "git commit" to conclude merge)');
      else if (k === 'rebase') L.push("You are currently rebasing branch '" + this.op.branch + "' on '" + this.op.onto + "'.\n  (fix conflicts and then run \"git rebase --continue\")\n  (use \"git rebase --abort\" to check out the original branch)");
      else L.push('You are currently ' + (k === 'revert' ? 'reverting' : 'cherry-picking') + ' commit ' + this.op.src + '.\n  (fix conflicts and run "git ' + k + ' --continue")\n  (use "git ' + k + ' --abort" to cancel)');
    }
    if (!this.headId()) L.push('', 'No commits yet');
    if (ch.staged.length) { L.push('', 'Changes to be committed:', '  (use "git restore --staged <file>..." to unstage)'); ch.staged.forEach(([k, p]) => L.push('\t' + (k + ':').padEnd(12) + this.rel(p))); }
    if (ch.conflicts.length) { L.push('', 'Unmerged paths:', '  (use "git add <file>..." to mark resolution)'); ch.conflicts.forEach(p => L.push('\tboth modified:   ' + this.rel(p))); }
    if (ch.unstaged.length) { L.push('', 'Changes not staged for commit:', '  (use "git add <file>..." to update what will be committed)', '  (use "git restore <file>..." to discard changes in working directory)'); ch.unstaged.forEach(([k, p]) => L.push('\t' + (k + ':').padEnd(12) + this.rel(p))); }
    const u = this.collapse(ch.untracked);
    if (u.length) { L.push('', 'Untracked files:', '  (use "git add <file>..." to include in what will be committed)'); u.forEach(p => L.push('\t' + this.rel(p))); }
    L.push('');
    if (ch.staged.length || ch.conflicts.length) { /* nothing */ L.pop(); }
    else if (ch.unstaged.length) L.push('no changes added to commit (use "git add" and/or "git commit -a")');
    else if (u.length) L.push('nothing added to commit but untracked files present (use "git add" to track)');
    else if (!this.headId()) L.push('nothing to commit (create/copy files and use "git add" to track)');
    else L.push('nothing to commit, working tree clean');
    this.p(L.join('\n'));
  }
  collapse(paths) {
    const out = new Set();
    for (const p of paths) {
      if (!p.includes('/')) { out.add(p); continue; }
      const top = p.split('/')[0] + '/';
      out.add(keys(this.index).some(k => k.startsWith(top)) ? p : top);
    }
    return [...out].sort();
  }
  add(a) {
    const dry = a.includes('-n') || a.includes('--dry-run'), verbose = a.includes('-v') || a.includes('--verbose');
    if (dry || verbose) {
      // Run the real add, report what changed in the index, and for a dry run put the index back.
      const I0 = Object.assign({}, this.index), C0 = this.op ? new Set(this.op.conflicts) : null;
      this.addFiles(a.filter(x => !['-n', '--dry-run', '-v', '--verbose'].includes(x)));
      const out = [];
      for (const f of union(I0, this.index)) if (I0[f] !== this.index[f]) out.push((this.index[f] === undefined ? 'remove' : 'add') + " '" + this.rel(f) + "'");
      if (dry) { this.index = I0; if (C0) this.op.conflicts = C0; }
      out.forEach(l => this.p(l));
      return;
    }
    return this.addFiles(a);
  }
  addFiles(a) {
    const force = a.includes('-f') || a.includes('--force');
    const paths = a.filter(x => !x.startsWith('-'));
    if (a.includes('-A') || a.includes('--all') || a.includes('-u')) paths.push('.');
    if (!paths.length) this.die("Nothing specified, nothing added.\nhint: Maybe you wanted to say 'git add .'?");
    const cs = this.op ? this.op.conflicts : new Set();
    for (const raw of paths) {
      const star = raw === '*', p = this.path(star ? '.' : raw), all = p === '';
      const match = x => all || x === p || x.startsWith(p + '/') || (!star && raw.includes('*') && new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$').test(x));
      let hit = false; const ign = [];
      for (const f of keys(this.work)) {
        if (!match(f)) continue;
        if (this.index[f] === undefined && !cs.has(f) && this.ignored(f) && !force) { if (f === p) ign.push(f); continue; }
        this.index[f] = this.work[f]; cs.delete(f); hit = true;
      }
      for (const f of union(this.index, cs)) if (match(f) && this.work[f] === undefined) { delete this.index[f]; cs.delete(f); hit = true; }
      if (ign.length) this.die('The following paths are ignored by one of your .gitignore files:\n' + ign.join('\n') + '\nhint: Use -f if you really want to add them.');
      if (!hit && !all && !keys(this.work).some(match) && !keys(this.headTree()).some(match)) this.die("fatal: pathspec '" + raw + "' did not match any files");
    }
  }
  commit(a) {
    const msgs = [], only = []; let all = false, amend = false, allowEmpty = false, dd = false;
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '-m' || x === '--message') { if (a[i + 1] === undefined) this.die("error: switch `m' requires a value"); msgs.push(a[++i]); }
      else if (x.startsWith('--message=')) msgs.push(x.slice(10));
      else if (/^-[a-z]+$/.test(x) && x.includes('m')) { if (x.includes('a')) all = true; if (a[i + 1] === undefined) this.die("error: switch `m' requires a value"); msgs.push(a[++i]); }
      else if (x === '-a' || x === '--all') all = true;
      else if (x === '--amend') amend = true;
      else if (x === '--allow-empty') allowEmpty = true;
      else if (x === '--no-edit' || x === '-q' || x === '-o' || x === '--only') { /* ok */ }
      else if (x === '--') dd = true;
      else if (dd || !x.startsWith('-')) only.push(x);
      else this.die("error: unknown option '" + x.replace(/^-+/, '') + "'");
    }
    if (only.length && all) this.die('fatal: paths \'' + only.join(' ') + " ...' with -a does not make sense");
    if (this.op && this.op.kind === 'rebase') this.die('You are in the middle of a rebase. After fixing conflicts, run "git add <file>" and then "git rebase --continue".');
    if (this.op && this.op.conflicts.size) this.die("error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.");
    if (all) for (const p of keys(this.index)) { if (this.work[p] === undefined) delete this.index[p]; else this.index[p] = this.work[p]; }
    let msg = msgs.join('\n\n');
    const hid = this.headId();
    if (amend) {
      if (!hid) this.die('fatal: You have nothing to amend.');
      const old = this.C[hid];
      const id = this.mk(this.index, old.parents, msg || old.msg);
      this.setHead(id); this.report(id, !old.parents.length); return;
    }
    if (this.op) {
      const op = this.op; msg = msg || op.msg;
      const id = this.mk(this.index, op.kind === 'merge' ? [hid, op.theirs] : [hid], msg);
      this.setHead(id); this.op = null; this.report(id); return;
    }
    if (!msg && msgs.length) this.die('Aborting commit due to empty commit message.');
    if (!msg) this.die('error: no commit message. In this simulator always pass one: git commit -m "Describe the change"');
    if (only.length) {
      // git commit <paths>: commit just these tracked files, exactly as they are in the working tree.
      const H = this.headTree(), T = Object.assign({}, H);
      for (const raw of only) {
        const p = this.path(raw); let hit = false;
        for (const f of union(this.index, H)) if (p === '' || f === p || f.startsWith(p + '/')) {
          hit = true;
          if (this.work[f] === undefined) { delete T[f]; delete this.index[f]; } else { T[f] = this.work[f]; this.index[f] = this.work[f]; }
        }
        if (!hit) this.die("error: pathspec '" + raw + "' did not match any file(s) known to git");
      }
      if (!allowEmpty && sameTree(T, H)) { this.status([]); this.err = true; return; }
      const id = this.mk(T, hid ? [hid] : [], msg);
      this.setHead(id); this.report(id, !hid); return;
    }
    if (!allowEmpty && sameTree(this.index, this.headTree())) {
      const ch = this.changes();
      this.status([]);
      this.err = true; return void ch;
    }
    const id = this.mk(this.index, hid ? [hid] : [], msg);
    this.setHead(id); this.report(id, !hid);
  }
  range(rev) {
    if (rev.includes('...')) { const [x, y] = rev.split('...'); const A = this.anc(this.need(x || 'HEAD')), B = this.anc(this.need(y || 'HEAD')); return [...A].filter(i => !B.has(i)).concat([...B].filter(i => !A.has(i))); }
    if (rev.includes('..')) { const [x, y] = rev.split('..'); const A = this.anc(this.need(x || 'HEAD')); return [...this.anc(this.need(y || 'HEAD'))].filter(i => !A.has(i)); }
    return [...this.anc(this.need(rev))];
  }
  log(a) {
    let oneline = false, all = false, graph = false, n = Infinity; const revs = [];
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '--oneline') oneline = true; else if (x === '--all') all = true; else if (x === '--graph') graph = true;
      else if (x === '--decorate' || x === '--no-merges' || x === '--first-parent') { if (x !== '--decorate') this['_' + x.slice(2).replace('-', '')] = true; }
      else if (x === '-n') n = +a[++i]; else if (/^-\d+$/.test(x)) n = +x.slice(1); else if (x.startsWith('--max-count=')) n = +x.split('=')[1];
      else if (x === '--') break;
      else if (x.startsWith('-')) this.die("fatal: unrecognized argument: " + x + ' (simulator supports --oneline --all --graph -n)');
      else revs.push(x);
    }
    const noMerges = this._nomerges, fp = this._firstparent; this._nomerges = this._firstparent = false;
    let set = new Set();
    if (all) { [...keys(this.branches).map(b => this.branches[b]), ...keys(this.rrefs).map(r => this.rrefs[r]), ...keys(this.tags).map(t => this.tags[t].id), this.headId()].filter(Boolean).forEach(id => this.anc(id).forEach(x => set.add(x))); }
    else if (revs.length) revs.forEach(r => this.range(r).forEach(x => set.add(x)));
    else {
      const h = this.headId();
      if (!h) this.die("fatal: your current branch '" + this.head.branch + "' does not have any commits yet");
      (fp ? this.firstParents(h) : [...this.anc(h)]).forEach(x => set.add(x));
    }
    let list = [...set].map(id => this.C[id]).sort((x, y) => y.seq - x.seq);
    if (noMerges) list = list.filter(c => c.parents.length < 2);
    list = list.slice(0, n);
    const d = this.decor();
    const dec = id => d[id] ? ' (' + d[id].join(', ') + ')' : '';
    const g = graph ? '* ' : '';
    for (const c of list) {
      if (oneline) { this.p(g + c.id + dec(c.id) + ' ' + c.msg.split('\n')[0]); continue; }
      const L = [g + 'commit ' + c.id + dec(c.id)];
      if (c.parents.length > 1) L.push((graph ? '| ' : '') + 'Merge: ' + c.parents.join(' '));
      L.push((graph ? '| ' : '') + 'Author: ' + c.author + ' <' + c.email + '>');
      L.push((graph ? '| ' : '') + 'Date:   ' + this.date(c.seq), (graph ? '|' : ''));
      lines(c.msg).forEach(l => L.push((graph ? '| ' : '') + '    ' + l));
      L.push(graph ? '|' : '');
      this.p(L.join('\n'));
    }
  }
  date(seq) { const d = new Date(Date.UTC(2026, 10, 2, 9, 0) + seq * 37 * 60000); return d.toUTCString().replace(' GMT', ' 2026 +0000').replace(/ 2026 (\d\d:\d\d:\d\d) 2026/, ' $1 2026'); }
  diffFiles(A, B, names) {
    const ps = union(A, B).filter(p => A[p] !== B[p]);
    if (names) { ps.forEach(p => this.p(p)); return; }
    for (const p of ps) {
      const a = A[p], b = B[p];
      const L = ['diff --git a/' + p + ' b/' + p];
      if (a === undefined) L.push('new file mode 100644', '--- /dev/null', '+++ b/' + p);
      else if (b === undefined) L.push('deleted file mode 100644', '--- a/' + p, '+++ /dev/null');
      else L.push('--- a/' + p, '+++ b/' + p);
      const la = lines(a), lb = lines(b);
      L.push('@@ -1,' + la.length + ' +1,' + lb.length + ' @@');
      let i = 0, j = 0;
      for (const op of lcsOps(la, lb)) { if (op === '=') { L.push(' ' + la[i]); i++; j++; } else if (op === '-') L.push('-' + la[i++]); else L.push('+' + lb[j++]); }
      this.p(L.join('\n'));
    }
  }
  diff(a) {
    const staged = a.includes('--staged') || a.includes('--cached'), names = a.includes('--name-only') || a.includes('--stat');
    const dd = a.indexOf('--');
    const filt = dd >= 0 ? a.slice(dd + 1).map(x => this.path(x)) : null;
    const revs = (dd >= 0 ? a.slice(0, dd) : a).filter(x => !x.startsWith('-'));
    const pick = T => { if (!filt) return T; const r = {}; keys(T).forEach(k => { if (filt.some(f => k === f || k.startsWith(f + '/'))) r[k] = T[k]; }); return r; };
    const workT = () => { const r = {}; keys(this.index).forEach(k => { r[k] = this.work[k]; }); return r; };
    let A, B;
    const real = revs.filter(r => { if (this.resolve(r.split('..')[0] || 'HEAD')) return true; if (this.work[this.path(r)] !== undefined || this.index[this.path(r)] !== undefined) return false; this.need(r); return true; });
    const pathArgs = revs.filter(r => !real.includes(r));
    const F = filt || (pathArgs.length ? pathArgs.map(x => this.path(x)) : null);
    const pk = T => { if (!F) return T; const r = {}; keys(T).forEach(k => { if (F.some(f => k === f || k.startsWith(f + '/'))) r[k] = T[k]; }); return r; };
    if (real.length === 1 && real[0].includes('..')) { const [x, y] = real[0].split(/\.\.\.?/); A = this.tree(this.need(x || 'HEAD')); B = this.tree(this.need(y || 'HEAD')); }
    else if (real.length >= 2) { A = this.tree(this.need(real[0])); B = this.tree(this.need(real[1])); }
    else if (real.length === 1) { A = this.tree(this.need(real[0])); B = staged ? this.index : workT(); }
    else if (staged) { A = this.headTree(); B = this.index; }
    else { A = this.index; B = workT(); }
    void pick;
    this.diffFiles(pk(A), pk(B), names);
  }
  show(a) {
    const rev = a.find(x => !x.startsWith('-')) || 'HEAD';
    if (rev.includes(':')) { const [r, f] = rev.split(':'); const T = this.tree(this.need(r || 'HEAD')); if (T[f] === undefined) this.die("fatal: path '" + f + "' does not exist in '" + (r || 'HEAD') + "'"); return this.p(T[f].replace(/\n$/, '')); }
    const id = this.need(rev); const c = this.C[id];
    if (this.tags[rev] && this.tags[rev].annotated) this.p('tag ' + rev + '\nTagger: You <you@example.com>\n\n' + this.tags[rev].msg + '\n');
    const d = this.decor();
    this.p('commit ' + id + (d[id] ? ' (' + d[id].join(', ') + ')' : '') + (c.parents.length > 1 ? '\nMerge: ' + c.parents.join(' ') : '') + '\nAuthor: ' + c.author + ' <' + c.email + '>\nDate:   ' + this.date(c.seq) + '\n\n' + lines(c.msg).map(l => '    ' + l).join('\n') + '\n');
    if (c.parents.length < 2) this.diffFiles(this.tree(c.parents[0]), c.tree, a.includes('--stat') || a.includes('--name-only'));
  }
  branch(a) {
    const flag = f => a.includes(f);
    const pos = a.filter(x => !x.startsWith('-'));
    if (flag('--show-current')) { if (this.head.branch) this.p(this.head.branch); return; }
    const su = a.find(x => x.startsWith('--set-upstream-to=') || x === '-u' || x === '--set-upstream-to');
    if (su) { const up = su.includes('=') ? su.split('=')[1] : pos[0]; const b = su.includes('=') ? (pos[0] || this.cur()) : (pos[1] || this.cur()); if (!this.rrefs[up]) this.die("error: the requested upstream branch '" + up + "' does not exist"); this.upstream[b] = up; this.p("branch '" + b + "' set up to track '" + up + "'."); return; }
    if (flag('--unset-upstream')) { delete this.upstream[this.cur()]; return; }
    if (flag('-d') || flag('-D') || flag('--delete')) {
      if (!pos.length) this.die('fatal: branch name required');
      for (const n of pos) {
        if (flag('-r')) { if (!this.rrefs[n]) this.die("error: remote-tracking branch '" + n + "' not found"); delete this.rrefs[n]; this.p('Deleted remote-tracking branch ' + n + '.'); continue; }
        if (!this.branches[n]) this.die("error: branch '" + n + "' not found.");
        if (n === this.head.branch) this.die("error: cannot delete branch '" + n + "' used by worktree at '/home/you/" + this.dir + "'\nhint: switch to another branch first, e.g. git switch main");
        const id = this.branches[n];
        if (!flag('-D')) {
          const up = this.upstream[n] && this.rrefs[this.upstream[n]];
          if (!this.isAnc(id, this.headId()) && !(up && this.isAnc(id, up))) this.die("error: the branch '" + n + "' is not fully merged.\nhint: If you are sure you want to delete it, run 'git branch -D " + n + "'");
        }
        delete this.branches[n]; delete this.upstream[n];
        this.p('Deleted branch ' + n + ' (was ' + id + ').');
      }
      return;
    }
    if (flag('-m') || flag('-M')) {
      const [o, nn] = pos.length === 1 ? [this.cur(), pos[0]] : pos;
      if (!this.branches[o] && o !== this.head.branch) this.die("error: refname refs/heads/" + o + ' not found');
      if (nn === o) return;
      if (this.branches[nn] && !flag('-M')) this.die("fatal: a branch named '" + nn + "' already exists");
      if (this.branches[o]) { this.branches[nn] = this.branches[o]; delete this.branches[o]; }
      this.bseq[nn] = this.bseq[o]; if (this.upstream[o]) { this.upstream[nn] = this.upstream[o]; delete this.upstream[o]; }
      if (this.head.branch === o) this.head = { branch: nn };
      return;
    }
    if (!pos.length) {
      const v = flag('-v') || flag('-vv');
      const row = (star, name, id) => (star ? '* ' : '  ') + name + (v && id ? '  ' + this.short(id) : '');
      if (!flag('-r')) {
        if (this.head.branch === undefined) this.p('* (HEAD detached at ' + this.head.detached + ')');
        keys(this.branches).sort().forEach(b => this.p(row(b === this.head.branch, b, this.branches[b]) + (flag('-vv') && this.upstream[b] ? ' [' + this.upstream[b] + ']' : '')));
      }
      if (flag('-a') || flag('-r')) keys(this.rrefs).sort().forEach(r => this.p(row(false, (flag('-a') ? 'remotes/' : '') + r, this.rrefs[r])));
      return;
    }
    const [n, start] = pos;
    if (!this.headId() && !start) this.die("fatal: not a valid object name: '" + (this.head.branch || 'HEAD') + "'\nhint: make your first commit before creating branches");
    this.createBranch(n, start, flag('-f'));
  }
  validName(n) { if (!n || /[\s~^:?*[\\]|\.\.|^-|\/$|^\/|\.lock$|@\{/.test(n)) this.die("fatal: '" + n + "' is not a valid branch name"); }
  createBranch(n, start, force) {
    this.validName(n);
    if (this.branches[n] && !force) this.die("fatal: a branch named '" + n + "' already exists");
    const id = start ? this.resolve(start) : this.headId();
    if (start && !id) this.die("fatal: not a valid object name: '" + start + "'");
    this.branches[n] = id; this.bseq[n] = ++this.seq;
    if (start && this.rrefs[start]) { this.upstream[n] = start; this.p("branch '" + n + "' set up to track '" + start + "'."); }
    return id;
  }
  switchCmd(a, isCheckout) {
    if (isCheckout) { const dd = a.indexOf('--'); if (dd >= 0) return this.restore(a.slice(dd + 1)); }
    let create = null, force = false, detach = false, target = null;
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '-b' || x === '-c' || x === '--create') create = a[++i];
      else if (x === '-B' || x === '-C' || x === '--force-create') { create = a[++i]; force = true; }
      else if (x === '--detach' || (x === '-d' && !isCheckout)) detach = true;
      else if (x === '-') target = this.prev || this.die('fatal: no previous branch');
      else if (x === '-f' || x === '--force' || x === '-q') { /* ignore */ }
      else if (x.startsWith('-')) this.die('error: unknown switch `' + x.replace(/^-+/, '') + "'");
      else if (target === null) target = x;
    }
    if (this.op && this.op.conflicts.size) this.die('error: you need to resolve your current index first\n' + [...this.op.conflicts].map(p => p + ': needs merge').join('\n'));
    const old = this.head.branch;
    if (create) {
      if (!create) this.die('error: switch `c\' requires a value');
      this.validName(create);
      if (this.branches[create] && !force) this.die("fatal: a branch named '" + create + "' already exists");
      if (!this.headId() && !target) { this.head = { branch: create }; this.p("Switched to a new branch '" + create + "'"); return; }
      const start = target ? this.resolve(target) : this.headId();
      if (target && !start) this.die("fatal: '" + target + "' is not a commit and a branch '" + create + "' cannot be created from it");
      this.moveTo(start);
      this.branches[create] = start; this.bseq[create] = ++this.seq;
      if (target && this.rrefs[target]) { this.upstream[create] = target; this.p("branch '" + create + "' set up to track '" + target + "'."); }
      this.head = { branch: create }; this.prev = old;
      this.p("Switched to a new branch '" + create + "'");
      return;
    }
    if (!target) this.die('fatal: missing branch or commit argument');
    if (this.branches[target] && !detach) {
      if (target === this.head.branch) { this.p("Already on '" + target + "'"); return; }
      this.moveTo(this.branches[target]);
      this.head = { branch: target }; this.prev = old;
      this.p("Switched to branch '" + target + "'");
      const t = this.tracking(); if (t) this.p(t);
      return;
    }
    if (!detach && !this.branches[target]) {
      const r = keys(this.rrefs).filter(k => k.split('/').slice(1).join('/') === target);
      if (r.length === 1) {
        this.moveTo(this.rrefs[r[0]]);
        this.branches[target] = this.rrefs[r[0]]; this.bseq[target] = ++this.seq; this.upstream[target] = r[0];
        this.head = { branch: target }; this.prev = old;
        this.p("branch '" + target + "' set up to track '" + r[0] + "'.\nSwitched to a new branch '" + target + "'");
        return;
      }
    }
    const id = this.resolve(target);
    if (id && (isCheckout || detach)) {
      this.moveTo(id); this.head = { detached: id }; this.prev = old;
      this.p("Note: switching to '" + target + "'.\n\nYou are in 'detached HEAD' state. You can look around, make experimental\nchanges and commit them, and you can discard any commits you make in this\nstate without impacting any branches by switching back to a branch.\n\nIf you want to create a new branch to retain commits you create, you may\ndo so (now or later) by using -c with the switch command. Example:\n\n  git switch -c <new-branch-name>\n\nHEAD is now at " + this.short(id));
      return;
    }
    if (isCheckout && (this.index[this.path(target)] !== undefined || keys(this.index).some(k => k.startsWith(this.path(target) + '/')))) return this.restore([target]);
    if (id) this.die("fatal: a branch is expected, got '" + target + "'\nhint: If you want to detach HEAD at the commit, try again with the --detach option.");
    this.die(isCheckout ? "error: pathspec '" + target + "' did not match any file(s) known to git" : 'fatal: invalid reference: ' + target);
  }
  restore(a) {
    let staged = false, worktree = false, source = null; const paths = [];
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '--staged' || x === '-S') staged = true; else if (x === '--worktree' || x === '-W') worktree = true;
      else if (x === '-s' || x === '--source') source = a[++i]; else if (x.startsWith('--source=')) source = x.split('=')[1];
      else if (x === '--') continue; else if (x.startsWith('-')) this.die("error: unknown option '" + x + "'");
      else paths.push(x);
    }
    if (!paths.length) this.die('fatal: you must specify path(s) to restore');
    if (!staged && !worktree) worktree = true;
    const src = source ? this.tree(this.need(source)) : null;
    for (const raw of paths) {
      const p = this.path(raw); const all = p === '';
      const m = x => all || x === p || x.startsWith(p + '/');
      let hit = false;
      if (staged) { const F = src || this.headTree(); for (const f of union(this.index, F)) if (m(f)) { hit = true; if (F[f] === undefined) delete this.index[f]; else this.index[f] = F[f]; } }
      if (worktree) {
        const F = src || (staged ? this.headTree() : this.index);
        for (const f of union(F, staged ? this.index : {})) if (m(f)) { hit = true; if (F[f] === undefined) delete this.work[f]; else this.work[f] = F[f]; if (this.op) this.op.conflicts.delete(f); }
      }
      if (!hit) this.die("error: pathspec '" + raw + "' did not match any file(s) known to git");
    }
  }
  reset(a) {
    let mode = 'mixed', target = null; const paths = []; let dd = false;
    for (const x of a) {
      if (x === '--soft' || x === '--mixed' || x === '--hard' || x === '--keep' || x === '--merge') mode = x.slice(2) === 'keep' || x.slice(2) === 'merge' ? 'hard' : x.slice(2);
      else if (x === '--') dd = true; else if (x === '-q') { /* */ }
      else if (x.startsWith('-')) this.die("error: unknown option '" + x + "'");
      else if (!dd && target === null && this.resolve(x)) target = x;
      else if (!dd && target === null && /^(HEAD|@|[\w./-]+)([~^]\d*)+$/.test(x)) this.die("fatal: ambiguous argument '" + x + "': unknown revision or path not in the working tree.\nUse '--' to separate paths from revisions, like this:\n'git <command> [<revision>...] -- [<file>...]'");
      else paths.push(x);
    }
    if (!this.headId() && (!target || target === 'HEAD')) {
      // Nothing committed yet: reset can only unstage.
      if (mode !== 'mixed') this.die('fatal: Failed to resolve \'HEAD\' as a valid ref.');
      if (!paths.length) { this.index = {}; return; }
    }
    if (paths.length) {
      if (mode !== 'mixed') this.die('fatal: Cannot do ' + mode + ' reset with paths.');
      const T = this.headId() || target ? this.tree(this.need(target || 'HEAD')) : {};
      for (const raw of paths) { const p = this.path(raw); let hit = false; for (const f of union(this.index, T)) if (f === p || f.startsWith(p + '/') || p === '') { hit = true; if (T[f] === undefined) delete this.index[f]; else this.index[f] = T[f]; } if (!hit) this.die("fatal: ambiguous argument '" + raw + "': unknown revision or path not in the working tree."); }
      const ch = this.changes(); if (ch.unstaged.length) this.p('Unstaged changes after reset:\n' + ch.unstaged.map(([k, f]) => (k === 'deleted' ? 'D' : 'M') + '\t' + f).join('\n'));
      return;
    }
    const id = this.need(target || 'HEAD');
    const oldI = this.index, oldH = this.headTree(), N = this.tree(id);
    this.setHead(id);
    if (mode !== 'soft') this.index = Object.assign({}, N);
    if (mode === 'hard') { for (const f of union(oldI, oldH, N)) { if (N[f] === undefined) delete this.work[f]; else this.work[f] = N[f]; } this.op = null; this.p('HEAD is now at ' + this.short(id)); }
    else if (mode === 'mixed') { this.op = null; const ch = this.changes(); if (ch.unstaged.length) this.p('Unstaged changes after reset:\n' + ch.unstaged.map(([k, f]) => (k === 'deleted' ? 'D' : 'M') + '\t' + f).join('\n')); }
  }
  abortOp(kind) {
    if (!this.op || (kind && this.op.kind !== kind)) this.die(kind === 'merge' ? 'fatal: There is no merge to abort (MERGE_HEAD missing).' : kind === 'rebase' ? 'fatal: No rebase in progress?' : 'error: no ' + kind + ' in progress');
    const op = this.op;
    const H = op.kind === 'rebase' ? this.tree(op.orig) : this.headTree();
    for (const f of union(this.index, this.headTree(), H, op.conflicts)) { if (H[f] === undefined) delete this.work[f]; else this.work[f] = H[f]; }
    this.index = Object.assign({}, H);
    if (op.kind === 'rebase') { this.branches[op.branch] = op.orig; this.head = { branch: op.branch }; }
    this.op = null;
  }
  merge(a) {
    if (a.includes('--abort')) return this.abortOp('merge');
    if (a.includes('--continue')) { if (!this.op || this.op.kind !== 'merge') this.die('fatal: There is no merge in progress (MERGE_HEAD missing).'); return this.commit([]); }
    let msg = null; const pos = [];
    for (let i = 0; i < a.length; i++) { if (a[i] === '-m') msg = a[++i]; else if (!a[i].startsWith('-')) pos.push(a[i]); }
    let name = pos[0];
    if (!name) { const u = this.upstream[this.cur()]; if (!u) this.die('fatal: No remote for the current branch.'); name = u; }
    const tid = this.resolve(name);
    if (!tid) this.die('merge: ' + name + ' - not something we can merge');
    this.doMerge(tid, name, { noff: a.includes('--no-ff'), ffonly: a.includes('--ff-only'), msg });
  }
  doMerge(tid, name, o) {
    this.requireClean('merge');
    const hid = this.headId();
    if (!hid) { this.moveTo(tid); this.setHead(tid); this.p('Fast-forward'); return; }
    if (this.isAnc(tid, hid)) { this.p('Already up to date.'); return; }
    if (this.isAnc(hid, tid) && !o.noff) {
      this.p('Updating ' + hid + '..' + tid + '\nFast-forward');
      const A = this.headTree(); this.moveTo(tid, 'merge'); this.setHead(tid); this.stat(A, this.tree(tid)); return;
    }
    if (o.ffonly) this.die('fatal: Not possible to fast-forward, aborting.');
    const b = this.mbase(hid, tid);
    const res = this.merge3(this.tree(b), this.headTree(), this.tree(tid), 'HEAD', name);
    const isRemote = !!this.rrefs[name];
    const msg = o.msg || ('Merge ' + (isRemote ? "remote-tracking branch '" : this.branches[name] ? "branch '" : "commit '") + name + "'" + (this.cur() && this.cur() !== 'main' && this.cur() !== 'master' ? ' into ' + this.cur() : ''));
    this.applyRes(res);
    if (!res.conflicts.length) {
      const A = this.headTree();
      const id = this.mk(res.tree, [hid, tid], msg); this.setHead(id);
      res.touched.forEach(p => this.p('Auto-merging ' + p));
      this.p("Merge made by the 'ort' strategy."); this.stat(A, res.tree); return;
    }
    this.op = { kind: 'merge', theirs: tid, msg, conflicts: new Set(res.conflicts.map(c => c.p)), name };
    this.printConflicts(res);
    this.p('Automatic merge failed; fix conflicts and then commit the result.');
    this.err = true;
  }
  pick(id, kind) {
    const c = this.C[id];
    if (c.parents.length > 1) this.die('error: commit ' + id + ' is a merge but no -m option was given.\nfatal: ' + kind + ' failed');
    const P = this.tree(c.parents[0]);
    const res = kind === 'revert' ? this.merge3(c.tree, this.headTree(), P, 'HEAD', 'parent of ' + this.short(id)) : this.merge3(P, this.headTree(), c.tree, 'HEAD', this.short(id));
    const msg = kind === 'revert' ? 'Revert "' + c.msg.split('\n')[0] + '"\n\nThis reverts commit ' + id + '.' : c.msg;
    this.applyRes(res);
    if (res.conflicts.length) {
      this.op = { kind, src: id, msg, conflicts: new Set(res.conflicts.map(x => x.p)) };
      this.printConflicts(res);
      this.p('error: could not ' + (kind === 'revert' ? 'revert' : 'apply') + ' ' + this.short(id) + '\nhint: After resolving the conflicts, mark them with\nhint: "git add/rm <pathspec>", then run\nhint: "git ' + kind + ' --continue".\nhint: You can instead skip this commit with "git ' + kind + ' --skip".\nhint: To abort and get back to the state before "git ' + kind + '",\nhint: run "git ' + kind + ' --abort".');
      this.err = true; return;
    }
    if (sameTree(res.tree, this.headTree())) { this.p('On branch ' + this.cur() + '\nThe previous ' + kind + ' is now empty, possibly due to conflict resolution.\nnothing to commit, working tree clean'); return; }
    const nid = this.mk(res.tree, [this.headId()], msg, kind === 'cherry-pick' ? c.author : null);
    this.setHead(nid); this.report(nid);
  }
  seqCmd(a, kind) {
    if (a.includes('--abort')) return this.abortOp(kind);
    if (a.includes('--skip')) { this.abortOp(kind); return; }
    if (a.includes('--continue')) { if (!this.op || this.op.kind !== kind) this.die('error: no ' + kind + ' in progress'); return this.commit([]); }
    const revs = a.filter(x => !x.startsWith('-'));
    if (!revs.length) this.die('usage: git ' + kind + ' <commit>');
    this.requireClean(kind);
    for (const r of revs) { const id = this.resolve(r); if (!id) this.die('fatal: bad revision \'' + r + "'"); this.pick(id, kind); if (this.err) return; }
  }
  cherryPick(a) { return this.seqCmd(a, 'cherry-pick'); }
  revert(a) { return this.seqCmd(a, 'revert'); }
  rebase(a) {
    if (a.includes('--abort')) { this.abortOp('rebase'); this.p('(rebase aborted, back on the original branch)'); return; }
    if (a.includes('--continue') || a.includes('--skip')) {
      const op = this.op; if (!op || op.kind !== 'rebase') this.die('fatal: No rebase in progress?');
      if (a.includes('--skip')) { const H = this.headTree(); for (const f of union(this.index, H, op.conflicts)) { if (H[f] === undefined) delete this.work[f]; else this.work[f] = H[f]; } this.index = Object.assign({}, H); op.conflicts = new Set(); }
      else {
        if (op.conflicts.size) this.die('error: you must edit all merge conflicts and then\nmark them as resolved using git add\n' + [...op.conflicts].map(p => p + ': needs merge').join('\n'));
        if (!sameTree(this.index, this.headTree())) { const nid = this.mk(this.index, [this.headId()], op.cur.msg, op.cur.author); this.head = { detached: nid }; this.p('[detached HEAD ' + nid + '] ' + op.cur.msg.split('\n')[0]); }
      }
      return this.rebaseStep();
    }
    if (a.includes('-i') || a.includes('--interactive')) this.die('Interactive rebase opens an editor, which this simulator does not support. Try it in a real repository (see "Practice in a real repository").');
    const pos = a.filter(x => !x.startsWith('-'));
    this.requireClean('rebase');
    const b = this.head.branch; if (b === undefined) this.die('fatal: You are not currently on a branch.');
    if (pos[1]) { this.switchCmd([pos[1]], false); }
    const name = pos[0] || this.upstream[b];
    if (!name) this.die('There is no tracking information for the current branch.\nPlease specify which branch you want to rebase against.\n\n    git rebase <branch>');
    const up = this.need(name), hid = this.headId();
    if (this.isAnc(up, hid)) { this.p('Current branch ' + b + ' is up to date.'); return; }
    if (this.isAnc(hid, up)) { this.moveTo(up, 'rebase'); this.setHead(up); this.p('Successfully rebased and updated refs/heads/' + b + '.'); return; }
    const U = this.anc(up);
    const todo = [...this.anc(hid)].filter(x => !U.has(x) && this.C[x].parents.length < 2).sort((x, y) => this.C[x].seq - this.C[y].seq);
    this.op = { kind: 'rebase', orig: hid, branch: b, onto: name, todo, conflicts: new Set(), cur: null };
    this.moveTo(up, 'rebase'); this.head = { detached: up };
    this.rebaseStep();
  }
  rebaseStep() {
    const op = this.op;
    while (op.todo.length) {
      const id = op.todo.shift(), c = this.C[id], h = this.headId();
      const res = this.merge3(this.tree(c.parents[0]), this.tree(h), c.tree, 'HEAD', this.short(id));
      this.applyRes(res);
      if (res.conflicts.length) {
        op.cur = c; op.conflicts = new Set(res.conflicts.map(x => x.p));
        this.printConflicts(res);
        this.p('error: could not apply ' + this.short(id) + '\nhint: Resolve all conflicts manually, mark them as resolved with\nhint: "git add/rm <conflicted_files>", then run "git rebase --continue".\nhint: You can instead skip this commit: run "git rebase --skip".\nhint: To abort and get back to the state before "git rebase", run "git rebase --abort".');
        this.err = true; return;
      }
      if (sameTree(res.tree, this.tree(h))) continue;
      const nid = this.mk(res.tree, [h], c.msg, c.author); this.head = { detached: nid };
    }
    this.branches[op.branch] = this.headId(); this.head = { branch: op.branch }; this.op = null;
    this.p('Successfully rebased and updated refs/heads/' + op.branch + '.');
  }
  stash(a) {
    let sub = a[0] || 'push'; let args = a.slice(1);
    if (sub.startsWith('-')) { args = a; sub = 'push'; }
    if (sub === 'save') { sub = 'push'; if (args[0] && !args[0].startsWith('-')) args = ['-m', args.join(' ')]; }
    const pickN = () => { const r = args.find(x => !x.startsWith('-')); if (!r) return 0; const m = r.match(/^(?:stash@\{)?(\d+)\}?$/); if (!m) this.die("error: '" + r + "' is not a stash-like commit"); return +m[1]; };
    const getS = n => { if (!this.stashes.length) this.die('No stash entries found.'); const s = this.stashes[n]; if (!s) this.die('error: stash@{' + n + '} is not a valid reference'); return s; };
    if (sub === 'push') {
      if (this.op) this.die('error: cannot stash while a ' + this.op.kind + ' is in progress (resolve or abort it first)');
      const u = args.includes('-u') || args.includes('--include-untracked');
      const mi = args.indexOf('-m'); const m = mi >= 0 ? args[mi + 1] : null;
      const ch = this.changes(); const untr = u ? ch.untracked : [];
      if (!ch.staged.length && !ch.unstaged.length && !untr.length) { this.p('No local changes to save'); return; }
      const hid = this.headId(); if (!hid) this.die('You do not have the initial commit yet');
      const b = this.head.branch || '(no branch)';
      const w = {}; union(this.index, this.headTree()).forEach(p => { if (this.work[p] !== undefined) w[p] = this.work[p]; });
      const un = {}; untr.forEach(p => { un[p] = this.work[p]; });
      const entry = { base: hid, index: Object.assign({}, this.index), work: w, untracked: un, msg: m ? 'On ' + b + ': ' + m : 'WIP on ' + b + ': ' + this.short(hid) };
      this.stashes.unshift(entry);
      const H = this.headTree();
      for (const f of union(this.index, H)) { if (H[f] === undefined) delete this.work[f]; else this.work[f] = H[f]; }
      this.index = Object.assign({}, H); untr.forEach(p => delete this.work[p]);
      this.p('Saved working directory and index state ' + entry.msg);
      return;
    }
    if (sub === 'list') { this.stashes.forEach((s, i) => this.p('stash@{' + i + '}: ' + s.msg)); return; }
    if (sub === 'show') { const s = getS(pickN()); const B = this.tree(s.base); union(B, s.work).filter(p => B[p] !== s.work[p]).forEach(p => this.p(' ' + p + ' | changed')); if (args.includes('-p')) this.diffFiles(B, s.work); return; }
    if (sub === 'drop') { const n = pickN(); getS(n); this.stashes.splice(n, 1); this.p('Dropped refs/stash@{' + n + '}'); return; }
    if (sub === 'clear') { this.stashes = []; return; }
    if (sub === 'pop' || sub === 'apply') {
      const n = pickN(); const s = getS(n);
      const B = this.tree(s.base), O = this.headTree();
      const touched = union(B, s.work).filter(p => B[p] !== s.work[p]);
      const dirty = touched.filter(p => this.work[p] !== O[p] || this.index[p] !== O[p]);
      if (dirty.length) this.die('error: Your local changes to the following files would be overwritten by merge:\n\t' + dirty.join('\n\t') + '\nPlease commit your changes or stash them before you merge.\nAborting\nThe stash entry is kept in case you need it again.');
      const exist = keys(s.untracked).filter(p => this.work[p] !== undefined);
      if (exist.length) this.die(exist.join('\n') + ' already exists, no checkout\nerror: could not restore untracked files from stash');
      const res = this.merge3(B, O, s.work, 'Updated upstream', 'Stashed changes');
      for (const p of union(O, res.tree)) if (res.tree[p] !== O[p]) { if (res.tree[p] === undefined) delete this.work[p]; else this.work[p] = res.tree[p]; }
      for (const c of res.conflicts) this.work[c.p] = c.content;
      for (const p of keys(s.index)) if (B[p] === undefined && this.index[p] === undefined) this.index[p] = s.work[p] !== undefined ? s.work[p] : s.index[p];
      Object.assign(this.work, s.untracked);
      if (res.conflicts.length) { this.printConflicts(res); this.p('The stash entry is kept in case you need it again.'); this.err = true; return; }
      this.status([]);
      if (sub === 'pop') { this.stashes.splice(n, 1); this.p('Dropped refs/stash@{' + n + '}'); }
      return;
    }
    this.die('usage: git stash [push [-m <message>] [-u] | list | show | pop | apply | drop | clear]');
  }
  tag(a) {
    let ann = false, msg = null, del = false, list = false, lines = 0; const pos = [];
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '-a' || x === '--annotate') ann = true; else if (x === '-m') { msg = a[++i]; ann = true; } else if (x === '-d' || x === '--delete') del = true;
      else if (x === '-l' || x === '--list') list = true;
      else if (/^-n\d*$/.test(x)) { list = true; lines = Number(x.slice(2)) || 1; }
      else if (x.startsWith('-')) this.die("error: unknown option '" + x + "'");
      else pos.push(x);
    }
    if (del) { for (const n of pos) { if (!this.tags[n]) this.die("error: tag '" + n + "' not found."); this.p("Deleted tag '" + n + "' (was " + this.tags[n].id + ')'); delete this.tags[n]; } return; }
    if (list || !pos.length) {
      // Patterns are shell-style globs: * matches anything, ? one character.
      const pats = pos.map(g => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$'));
      const names = keys(this.tags).sort().filter(t => !pats.length || pats.some(r => r.test(t)));
      const w = Math.max(15, ...names.map(t => t.length + 1));
      for (const t of names) {
        if (!lines) { this.p(t); continue; }
        // Annotated tags show their own message; lightweight tags show the commit's.
        const tg = this.tags[t], text = (tg.annotated && tg.msg != null ? tg.msg : this.C[tg.id].msg) || '';
        const ls = text.split('\n').slice(0, lines);
        this.p(t.padEnd(w) + ' ' + ls[0] + ls.slice(1).map(l => '\n' + ' '.repeat(w + 1) + l).join(''));
      }
      return;
    }
    const [n, rev] = pos;
    if (/[\s~^:?*[\\]/.test(n)) this.die("fatal: '" + n + "' is not a valid tag name.");
    if (this.tags[n]) this.die("fatal: tag '" + n + "' already exists");
    if (ann && msg === null) this.die('This simulator cannot open an editor for the tag message. Add one: git tag -a ' + n + ' -m "message"');
    const id = rev ? this.resolve(rev) : this.headId();
    if (!id) this.die('fatal: Failed to resolve \'' + (rev || 'HEAD') + "' as a valid ref.");
    this.tags[n] = { id, annotated: ann, msg };
  }
  /* ---------- plumbing-ish listings ---------- */
  // Fake but stable 40-hex object id for a file's contents.
  blobId(text) { let h = ''; for (let i = 0; h.length < 40; i++) h += hash7('blob|' + i + '|' + text); return h.slice(0, 40); }
  // A pathspec matches the path itself, anything under it (a folder), or a glob where * also crosses /.
  pathspec(specs) {
    if (!specs.length) return () => true;
    const ms = specs.map(sp => {
      const d = this.path(sp);
      if (!d) return () => true;
      if (/[*?[]/.test(d)) { const re = new RegExp('^' + d.split('').map(ch => ch === '*' ? '.*' : ch === '?' ? '.' : /[.+^${}()|\]\\]/.test(ch) ? '\\' + ch : ch).join('') + '$'); return p => re.test(p); }
      return p => p === d || p.startsWith(d + '/');
    });
    return p => ms.some(m => m(p));
  }
  blame(a) {
    let range = null, quiet = false; const pos = [];
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '-L') range = a[++i]; else if (x.startsWith('-L')) range = x.slice(2);
      else if (x === '-s') quiet = true; else if (x === '--') continue;
      else if (x.startsWith('-')) this.die("error: unknown option '" + x + "'");
      else pos.push(x);
    }
    if (!pos.length) this.die('usage: git blame [-L <start>,<end>] [<rev>] [--] <file>');
    const rev = pos.length > 1 ? pos[0] : 'HEAD', raw = pos[pos.length - 1], f = this.path(raw);
    const start = rev === 'HEAD' && !this.headId() ? null : this.need(rev);
    if (!start || this.tree(start)[f] === undefined) this.die("fatal: no such path '" + raw + "' in " + rev);
    // Walk back along first parents. Each line keeps its position in the older version until the
    // commit where it was not present in the parent: that commit gets the blame.
    const text = lines(this.tree(start)[f]), owner = new Array(text.length).fill(null);
    let pos2 = text.map((_, i) => i), c = start;
    while (c && pos2.some((x, i) => x !== null && owner[i] === null)) {
      const C = this.C[c], par = C.parents[0];
      const mine = lines(C.tree[f]), prev = par && this.tree(par)[f] !== undefined ? lines(this.tree(par)[f]) : [];
      const map = new Array(mine.length).fill(null); let pi = 0, ci = 0;
      for (const op of lcsOps(prev, mine)) { if (op === '=') map[ci++] = pi++; else if (op === '-') pi++; else ci++; }
      pos2 = pos2.map((x, i) => {
        if (x === null || owner[i] !== null) return x;
        if (map[x] === null) { owner[i] = c; return null; }
        return map[x];
      });
      c = par;
    }
    let lo = 1, hi = text.length;
    if (range) { const m = String(range).match(/^(\d+)(?:,(\+?)(\d+))?$/); if (!m) this.die('fatal: -L parameter \'' + range + "' starting at line 1: bad format"); lo = +m[1]; hi = m[3] ? (m[2] ? lo + +m[3] - 1 : +m[3]) : text.length; if (lo < 1 || lo > text.length) this.die('fatal: file ' + raw + ' has only ' + text.length + ' lines'); hi = Math.min(hi, text.length); }
    const iso = seq => new Date(Date.UTC(2026, 10, 2, 9, 0) + seq * 37 * 60000).toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' +0000');
    const aw = Math.max(...owner.map(o => this.C[o].author.length)), nw = String(text.length).length;
    for (let i = lo - 1; i < hi; i++) {
      const C = this.C[owner[i]], id = (C.parents.length ? '' : '^') + C.id;
      this.p(id.padEnd(8) + ' (' + (quiet ? '' : C.author.padEnd(aw) + ' ' + iso(C.seq) + ' ') + String(i + 1).padStart(nw) + ') ' + text[i]);
    }
  }
  symbolicRef(a) {
    const short = a.includes('--short') || a.includes('-q'), pos = a.filter(x => !x.startsWith('-'));
    if (!pos.length) this.die('usage: git symbolic-ref [--short] <name> [<ref>]');
    if (pos[0] !== 'HEAD') this.die("fatal: ref " + pos[0] + " is not a symbolic ref");
    if (pos[1]) {
      if (!pos[1].startsWith('refs/heads/')) this.die("fatal: Refusing to point HEAD outside of refs/heads/");
      const b = pos[1].slice(11);
      // Like real Git, this only repoints HEAD: the index and your files stay as they are.
      this.head = { branch: b };
      return;
    }
    if (this.head.branch === undefined) this.die('fatal: ref HEAD is not a symbolic ref');
    this.p(short ? this.head.branch : 'refs/heads/' + this.head.branch);
  }
  lsFiles(a) {
    const f = { c: false, m: false, d: false, o: false, i: false, s: false, ex: false }; const pos = [];
    const map = { '-c': 'c', '--cached': 'c', '-m': 'm', '--modified': 'm', '-d': 'd', '--deleted': 'd', '-o': 'o', '--others': 'o', '-i': 'i', '--ignored': 'i', '-s': 's', '--stage': 's', '--exclude-standard': 'ex' };
    for (const x of a) {
      if (map[x]) f[map[x]] = true;
      else if (/^-[cmdois]{2,}$/.test(x)) x.slice(1).split('').forEach(ch => { f[map['-' + ch]] = true; });
      else if (x === '--') continue;
      else if (x.startsWith('-')) this.die("error: unknown option '" + x + "'\nusage: git ls-files [-c] [-m] [-d] [-o] [-i] [-s] [--exclude-standard] [<file>...]");
      else pos.push(x);
    }
    if (f.i && !f.ex) this.die('fatal: ls-files -i must be used with either -o or -c, and --exclude-standard (this simulator only reads .gitignore)');
    const ok = this.pathspec(pos.length ? pos : this.cwd ? ['.'] : []), I = this.index, W = this.work, out = [];
    const cs = this.op ? this.op.conflicts : new Set();
    if (!f.m && !f.d && !f.o) f.c = true;
    if (f.c || f.s) for (const p of keys(I).sort()) {
      if (!ok(p) || (f.i && !this.ignored(p))) continue;
      if (f.s) {
        if (cs.has(p)) { out.push('100644 ' + this.blobId(I[p] || '') + ' 2\t' + p); out.push('100644 ' + this.blobId(W[p] || '') + ' 3\t' + p); }
        else out.push('100644 ' + this.blobId(I[p]) + ' 0\t' + p);
      } else out.push(p);
    }
    if (f.d) for (const p of keys(I).sort()) if (ok(p) && W[p] === undefined) out.push(p);
    if (f.m) for (const p of keys(I).sort()) if (ok(p) && (W[p] !== I[p] || cs.has(p))) out.push(p);
    if (f.o) for (const p of keys(W).sort()) {
      if (I[p] !== undefined || !ok(p)) continue;
      const ig = this.ignored(p);
      if (f.i ? ig : !(f.ex && ig)) out.push(p);
    }
    // Like real Git, paths are shown relative to the current folder.
    out.forEach(l => { const t = l.lastIndexOf('\t'); this.p(t < 0 ? this.rel(l) : l.slice(0, t + 1) + this.rel(l.slice(t + 1))); });
  }
  lsTree(a) {
    const f = { r: false, d: false, t: false, l: false, name: false }; const pos = [];
    for (const x of a) {
      if (x === '-r') f.r = true; else if (x === '-d') f.d = true; else if (x === '-t') f.t = true;
      else if (x === '-l' || x === '--long') f.l = true; else if (x === '--name-only' || x === '--name-status') f.name = true;
      else if (/^-[rdtl]{2,}$/.test(x)) x.slice(1).split('').forEach(ch => { f[ch] = true; });
      else if (x === '--') continue;
      else if (x.startsWith('-')) this.die("error: unknown option '" + x + "'\nusage: git ls-tree [-r] [-d] [-t] [-l] [--name-only] <tree-ish> [<path>...]");
      else pos.push(x);
    }
    if (!pos.length) this.die('usage: git ls-tree [-r] [-d] [-t] [-l] [--name-only] <tree-ish> [<path>...]');
    const id = this.resolve(pos[0]);
    if (!id) this.die('fatal: Not a valid object name ' + pos[0]);
    const T = this.tree(id), files = keys(T).sort();
    const treeId = dir => this.blobId('tree|' + dir + '|' + files.filter(p => p.startsWith(dir + '/')).map(p => p + '\u0000' + T[p]).join('|'));
    const size = p => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(T[p]).length : T[p].length);
    const row = (kind, p) => {
      if (f.name) return p;
      const isT = kind === 'tree';
      return (isT ? '040000 tree ' + treeId(p) : '100644 blob ' + this.blobId(T[p])) + (f.l ? ' ' + String(isT ? '-' : size(p)).padStart(7) : '') + '\t' + p;
    };
    const dirs = new Set(); files.forEach(p => { const s = p.split('/'); for (let k = 1; k < s.length; k++) dirs.add(s.slice(0, k).join('/')); });
    // Entries directly inside folder `base` ('' is the top level).
    const children = base => {
      const pre = base ? base + '/' : '', seen = new Set(), r = [];
      for (const p of files) {
        if (!p.startsWith(pre)) continue;
        const rest = p.slice(pre.length), slash = rest.indexOf('/');
        const name = pre + (slash < 0 ? rest : rest.slice(0, slash));
        if (seen.has(name)) continue; seen.add(name); r.push([slash < 0 ? 'blob' : 'tree', name]);
      }
      return r;
    };
    let entries = [];
    const specs = pos.slice(1);
    if (f.r) {
      const ok = this.pathspec(specs);
      const all = files.map(p => ['blob', p]).concat([...dirs].map(d => ['tree', d])).sort((x, y) => x[1] < y[1] ? -1 : 1);
      entries = all.filter(([k, p]) => (k === 'tree' ? (f.t || f.d) : !f.d) && (ok(p) || specs.some(sp => sp.replace(/\/$/, '').startsWith(p + '/'))));
    } else if (!specs.length) entries = children('');
    else for (const sp of specs) {
      const d = sp.replace(/^\.\/?/, '').replace(/\/$/, '');
      if (sp.endsWith('/') && dirs.has(d)) entries.push(...children(d));
      else if (dirs.has(d)) entries.push(['tree', d]);
      else if (T[d] !== undefined) entries.push(['blob', d]);
    }
    if (f.d && !f.r) entries = entries.filter(e => e[0] === 'tree');
    entries.forEach(([k, p]) => this.p(row(k, p)));
  }
  remote(a) {
    const sub = a[0];
    if (!sub) { keys(this.remotes).forEach(r => this.p(r)); return; }
    if (sub === '-v' || sub === '--verbose') { keys(this.remotes).forEach(r => this.p(r + '\t' + this.remotes[r] + ' (fetch)\n' + r + '\t' + this.remotes[r] + ' (push)')); return; }
    if (sub === 'add') { const [n, url] = a.slice(1).filter(x => !x.startsWith('-')); if (!url) this.die('usage: git remote add <name> <url>'); if (this.remotes[n]) this.die('error: remote ' + n + ' already exists.'); this.remotes[n] = url; return; }
    if (sub === 'remove' || sub === 'rm') { const n = a[1]; if (!this.remotes[n]) this.die("error: No such remote: '" + n + "'"); delete this.remotes[n]; keys(this.rrefs).forEach(k => { if (k.startsWith(n + '/')) delete this.rrefs[k]; }); keys(this.upstream).forEach(b => { if (this.upstream[b].startsWith(n + '/')) delete this.upstream[b]; }); return; }
    if (sub === 'rename') { const [o, n] = a.slice(1); if (!this.remotes[o]) this.die("error: No such remote: '" + o + "'"); this.remotes[n] = this.remotes[o]; delete this.remotes[o]; keys(this.rrefs).forEach(k => { if (k.startsWith(o + '/')) { this.rrefs[n + k.slice(o.length)] = this.rrefs[k]; delete this.rrefs[k]; } }); keys(this.upstream).forEach(b => { if (this.upstream[b].startsWith(o + '/')) this.upstream[b] = n + this.upstream[b].slice(o.length); }); return; }
    if (sub === 'get-url') { if (!this.remotes[a[1]]) this.die("error: No such remote '" + a[1] + "'"); this.p(this.remotes[a[1]]); return; }
    if (sub === 'set-url') { const [n, url] = a.slice(1); if (!this.remotes[n]) this.die("error: No such remote '" + n + "'"); this.remotes[n] = url; return; }
    if (sub === 'show') { const n = a[1] || 'origin'; if (!this.remotes[n]) this.die("error: No such remote '" + n + "'"); this.p('* remote ' + n + '\n  Fetch URL: ' + this.remotes[n] + '\n  Push  URL: ' + this.remotes[n]); return; }
    this.die('usage: git remote [-v | add | remove | rename | get-url | set-url | show]');
  }
  repoFor(remote) {
    const url = this.remotes[remote];
    if (url === undefined) this.die("fatal: '" + remote + "' does not appear to be a git repository\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.");
    const k = repoKey(url), R = k && this.S[k];
    if (!R) this.die("remote: Repository not found.\nfatal: repository '" + url + "' not found");
    return R;
  }
  fetch(a) {
    const prune = a.includes('--prune') || a.includes('-p');
    const pos = a.filter(x => !x.startsWith('-'));
    const remotes = a.includes('--all') ? keys(this.remotes) : [pos[0] || (this.upstream[this.cur()] || '').split('/')[0] || 'origin'];
    for (const remote of remotes) {
      const R = this.repoFor(remote), L = [];
      for (const b of keys(R.branches).sort()) {
        const k = remote + '/' + b, old = this.rrefs[k], nw = R.branches[b];
        if (old === nw) continue;
        L.push(old ? (this.isAnc(old, nw) ? '   ' + old + '..' + nw + '  ' : ' + ' + old + '...' + nw + ' ') + b + ' -> ' + k + (this.isAnc(old, nw) ? '' : '  (forced update)') : ' * [new branch]      ' + b + ' -> ' + k);
        this.rrefs[k] = nw;
      }
      for (const t of keys(R.tags)) if (!this.tags[t]) { this.tags[t] = Object.assign({}, R.tags[t]); L.push(' * [new tag]         ' + t + ' -> ' + t); }
      if (prune) keys(this.rrefs).forEach(k => { if (k.startsWith(remote + '/') && !R.branches[k.slice(remote.length + 1)]) { delete this.rrefs[k]; L.push(' - [deleted]         (none)     -> ' + k); } });
      if (L.length) { this.p('From ' + this.remotes[remote]); L.forEach(l => this.p(l)); }
    }
  }
  pull(a) {
    let mode = a.includes('--rebase') || a.includes('-r') ? 'rebase' : a.includes('--no-rebase') ? 'merge' : a.includes('--ff-only') ? 'ff' : null;
    const pos = a.filter(x => !x.startsWith('-'));
    const b = this.cur(); if (b === undefined) this.die('You are not currently on a branch.\nPlease specify which branch you want to merge with.');
    let remote = pos[0], rb = pos[1];
    if (!remote) {
      const up = this.upstream[b];
      if (!up) this.die('There is no tracking information for the current branch.\nPlease specify which branch you want to merge with.\n\n    git pull <remote> <branch>\n\nIf you wish to set tracking information for this branch you can do so with:\n\n    git branch --set-upstream-to=origin/<branch> ' + b + '\n');
      remote = up.split('/')[0]; rb = up.slice(remote.length + 1);
    }
    if (!rb) { const up = this.upstream[b]; rb = up && up.startsWith(remote + '/') ? up.slice(remote.length + 1) : b; }
    if (this.op) this.requireClean('pull');
    this.fetch([remote]);
    const tid = this.rrefs[remote + '/' + rb];
    if (!tid) this.die("fatal: couldn't find remote ref " + rb);
    const hid = this.headId();
    if (!hid) { this.moveTo(tid); this.setHead(tid); return; }
    if (this.isAnc(tid, hid)) { this.p('Already up to date.'); return; }
    if (this.isAnc(hid, tid)) return this.doMerge(tid, remote + '/' + rb, {});
    if (!mode) mode = this.getCfg('pull.rebase') === 'true' ? 'rebase' : this.getCfg('pull.rebase') === 'false' ? 'merge' : this.getCfg('pull.ff') === 'only' ? 'ff' : null;
    if (!mode) this.die('hint: You have divergent branches and need to specify how to reconcile them.\nhint: You can do so by running one of the following commands sometime before\nhint: your next pull:\nhint:\nhint:   git config pull.rebase false  # merge\nhint:   git config pull.rebase true   # rebase\nhint:   git config pull.ff only       # fast-forward only\nhint:\nhint: You can also pass --rebase, --no-rebase,\nhint: or --ff-only on the command line to override the configured default per\nhint: invocation.\nfatal: Need to specify how to reconcile divergent branches.');
    if (mode === 'ff') this.die('fatal: Not possible to fast-forward, aborting.');
    if (mode === 'rebase') return this.rebase([remote + '/' + rb]);
    return this.doMerge(tid, remote + '/' + rb, { msg: "Merge branch '" + rb + "' of " + this.remotes[remote].replace(/\.git$/, '') });
  }
  push(a) {
    const u = a.includes('-u') || a.includes('--set-upstream'), force = a.some(x => x === '-f' || x === '--force' || x.startsWith('--force-with-lease'));
    const del = a.includes('--delete') || a.includes('-d'), tagsAll = a.includes('--tags');
    const pos = a.filter(x => !x.startsWith('-'));
    let remote = pos[0], specs = pos.slice(1);
    const b = this.cur();
    if (!remote) {
      if (!keys(this.remotes).length) this.die('fatal: No configured push destination.\nEither specify the URL from the command-line or configure a remote repository using\n\n    git remote add <name> <url>\n\nand then push using the remote name\n\n    git push <name>\n');
      const up = this.upstream[b];
      if (!up) this.die('fatal: The current branch ' + b + ' has no upstream branch.\nTo push the current branch and set the remote as upstream, use\n\n    git push --set-upstream origin ' + b + '\n');
      remote = up.split('/')[0]; specs = [b + ':' + up.slice(remote.length + 1)];
    } else if (!specs.length && !tagsAll) {
      const up = this.upstream[b];
      if (up && up.startsWith(remote + '/')) specs = [b + ':' + up.slice(remote.length + 1)];
      else if (u) specs = [b];
      else this.die('fatal: The current branch ' + b + ' has no upstream branch.\nTo push the current branch and set the remote as upstream, use\n\n    git push --set-upstream ' + remote + ' ' + b + '\n');
    }
    const R = this.repoFor(remote), url = this.remotes[remote];
    const L = ['To ' + url], after = []; let rejected = null, any = false;
    const wasEmpty = !keys(R.branches).length;
    for (let spec of specs) {
      if (del) {
        if (!R.branches[spec]) this.die("error: unable to delete '" + spec + "': remote ref does not exist\nerror: failed to push some refs to '" + url + "'");
        delete R.branches[spec]; delete this.rrefs[remote + '/' + spec]; L.push(' - [deleted]         ' + spec); any = true; continue;
      }
      let [src, dst] = spec.includes(':') ? spec.split(':') : [spec, spec];
      if (src === 'HEAD') { src = b; if (dst === 'HEAD') dst = b; }
      if (this.tags[src] && !this.branches[src]) {
        if (R.tags[src]) { L.push(' = [up to date]      ' + src + ' -> ' + src); continue; }
        R.tags[src] = Object.assign({}, this.tags[src]); L.push(' * [new tag]         ' + src + ' -> ' + src); any = true; continue;
      }
      const id = this.branches[src] || this.resolve(src);
      if (!id) this.die('error: src refspec ' + src + " does not match any\nerror: failed to push some refs to '" + url + "'" + (!this.headId() ? '\nhint: you have no commits yet. Commit something first.' : ''));
      const old = R.branches[dst];
      if (old === id) { if (u && this.branches[src]) { this.upstream[src] = remote + '/' + dst; after.push("branch '" + src + "' set up to track '" + remote + '/' + dst + "'."); } this.rrefs[remote + '/' + dst] = id; continue; }
      if (old && !this.isAnc(old, id) && !force) { rejected = this.rrefs[remote + '/' + dst] === old ? 'non-fast-forward' : 'fetch first'; L.push(' ! [rejected]        ' + src + ' -> ' + dst + ' (' + rejected + ')'); continue; }
      R.branches[dst] = id; this.rrefs[remote + '/' + dst] = id; any = true;
      L.push(!old ? ' * [new branch]      ' + src + ' -> ' + dst : this.isAnc(old, id) ? '   ' + old + '..' + id + '  ' + src + ' -> ' + dst : ' + ' + old + '...' + id + ' ' + src + ' -> ' + dst + ' (forced update)');
      if (!old && dst !== R.def && !wasEmpty) after.unshift('remote:\nremote: Create a pull request for \'' + dst + "' on GitHub by visiting:\nremote:      https://github.com/" + R.key + '/pull/new/' + dst + '\nremote:');
      if (u && this.branches[src]) { this.upstream[src] = remote + '/' + dst; after.push("branch '" + src + "' set up to track '" + remote + '/' + dst + "'."); }
    }
    if (tagsAll) for (const t of keys(this.tags)) if (!R.tags[t]) { R.tags[t] = Object.assign({}, this.tags[t]); L.push(' * [new tag]         ' + t + ' -> ' + t); any = true; }
    if (wasEmpty && keys(R.branches).length && !R.branches[R.def]) R.def = keys(R.branches)[0];
    if (!any && !rejected) { this.p('Everything up-to-date'); after.forEach(x => this.p(x)); return; }
    after.filter(x => x.startsWith('remote')).forEach(x => this.p(x));
    L.forEach(x => this.p(x));
    after.filter(x => !x.startsWith('remote')).forEach(x => this.p(x));
    if (rejected) {
      this.p("error: failed to push some refs to '" + url + "'");
      this.p(rejected === 'fetch first'
        ? "hint: Updates were rejected because the remote contains work that you do not\nhint: have locally. This is usually caused by another repository pushing to\nhint: the same ref. If you want to integrate the remote changes, use\nhint: 'git pull' before pushing again."
        : "hint: Updates were rejected because the tip of your current branch is behind\nhint: its remote counterpart. If you want to integrate the remote changes,\nhint: use 'git pull' before pushing again.");
      this.err = true;
    }
  }
  clone(a) {
    const pos = a.filter(x => !x.startsWith('-'));
    const url = pos[0]; if (!url) this.die('fatal: You must specify a repository to clone.');
    const k = repoKey(url), R = k && this.S[k];
    const name = pos[1] || (k ? k.split('/')[1] : url.split('/').pop().replace(/\.git$/, ''));
    if (!R) this.die("Cloning into '" + name + "'...\nremote: Repository not found.\nfatal: repository '" + url + "' not found");
    if (this.inited) this.die("fatal: this sandbox already contains a repository ('" + this.dir + "'). Press Reset to start over.");
    this.fresh(); this.inited = true; this.dir = name; this.remotes.origin = url;
    keys(R.branches).forEach(b => { this.rrefs['origin/' + b] = R.branches[b]; });
    keys(R.tags).forEach(t => { this.tags[t] = Object.assign({}, R.tags[t]); });
    const d = R.def;
    this.head = { branch: d };
    if (R.branches[d]) { this.branches[d] = R.branches[d]; this.bseq[d] = ++this.seq; this.upstream[d] = 'origin/' + d; this.index = Object.assign({}, this.tree(R.branches[d])); this.work = Object.assign({}, this.index); }
    this.p("Cloning into '" + name + "'...\nremote: Enumerating objects: done.\nReceiving objects: 100%, done.\n(simulator: you are now inside " + name + '/)');
  }
  grm(a) {
    const cached = a.includes('--cached'), r = a.includes('-r') || a.includes('-rf') || a.includes('-r'), paths = a.filter(x => !x.startsWith('-'));
    if (!paths.length) this.die('usage: git rm [--cached] [-r] <file>...');
    const cs = this.op ? this.op.conflicts : new Set();
    for (const raw of paths) {
      const p = this.path(raw);
      const hits = union(this.index, cs).filter(f => f === p || f.startsWith(p + '/') || p === '');
      if (!hits.length) this.die("fatal: pathspec '" + raw + "' did not match any files");
      if (hits.some(f => f !== p) && !r) this.die("fatal: not removing '" + raw + "' recursively without -r");
      for (const f of hits) { delete this.index[f]; cs.delete(f); if (!cached) delete this.work[f]; this.p("rm '" + f + "'"); }
    }
  }
  gmv(a) {
    const [x, y] = a.filter(v => !v.startsWith('-'));
    const s = this.path(x), t = this.path(y);
    if (this.index[s] === undefined) this.die('fatal: not under version control, source=' + x + ', destination=' + y);
    this.index[t] = this.index[s]; delete this.index[s];
    if (this.work[s] !== undefined) { this.work[t] = this.work[s]; delete this.work[s]; }
  }

  /* ---------- gh (GitHub CLI) ---------- */
  ghRepo() {
    const name = this.remotes.origin ? 'origin' : keys(this.remotes)[0];
    if (!name) this.die('none of the git remotes configured for this repository point to a known GitHub host.\n(simulator: add a remote first, e.g. git remote add origin https://github.com/you/repo.git)');
    return this.repoFor(name);
  }
  opts(a, spec) {
    const o = { _: [] };
    for (let i = 0; i < a.length; i++) {
      const x = a[i]; let hit = false;
      for (const k in spec) {
        const names = spec[k];
        if (names.includes(x)) { o[k] = names[0] === 'bool' ? true : a[++i]; hit = true; break; }
        const eq = names.find(n => n.startsWith('--') && x.startsWith(n + '='));
        if (eq) { o[k] = x.slice(eq.length + 1); hit = true; break; }
      }
      if (!hit) { if (x.startsWith('-')) this.die('unknown flag: ' + x); o._.push(x); }
    }
    return o;
  }
  closes(R, text) {
    const re = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi; let m; const out = [];
    while ((m = re.exec(text || ''))) { const iss = R.issues.find(x => x.n === +m[1]); if (iss && iss.state === 'OPEN') { iss.state = 'CLOSED'; out.push(iss.n); } }
    return out;
  }
  gh(a) {
    const area = a[0], sub = a[1], rest = a.slice(2).filter(x => typeof x === 'string');
    if (!area || area === 'help' || area === '--help' || area === '-h') return this.p(GH_HELP);
    if (area === '--version' || area === 'version') return this.p('gh version 2.63.0 (simulator)\nhttps://github.com/cli/cli/releases/tag/v2.63.0');
    if (sub === '--help' || sub === '-h') return this.p(GH_HELP);
    if (area === 'create') this.die('unknown command "create" for "gh"\n\nDid you mean this?\n\trepo create\n\n(simulator: the command is gh repo create <name> --public)');
    if (area === 'repo' && (sub === 'create' || sub === 'new')) return this.ghRepoCreate(rest);
    if (area === 'repo' && sub === 'clone') {
      const pos = rest.filter(x => !x.startsWith('-'));
      if (!pos[0]) this.die('cannot clone: repository argument required');
      const key = pos[0].includes('/') ? GitSim.repoKey('https://github.com/' + pos[0].replace(/^https:\/\/github\.com\//, '')) : 'you/' + pos[0].toLowerCase();
      if (!key || !this.S[key]) this.die('GraphQL: Could not resolve to a Repository with the name \'' + pos[0] + "'. (repository)");
      return this.clone(['https://github.com/' + this.S[key].key + '.git'].concat(pos[1] ? [pos[1]] : []));
    }
    if (area === 'auth') return this.p('github.com\n  ✓ Logged in to github.com account you (simulated)');
    if (area === 'repo' && sub === 'view' && rest[0] && !rest[0].startsWith('-')) {
      const key = GitSim.repoKey('https://github.com/' + (rest[0].includes('/') ? rest[0] : 'you/' + rest[0])), R2 = key && this.S[key];
      if (!R2) this.die('GraphQL: Could not resolve to a Repository with the name \'' + rest[0] + "'. (repository)");
      return this.p(this.repoCard(R2));
    }
    if (!this.inited) this.die('failed to run git: fatal: not a git repository (or any of the parent directories): .git');
    const R = this.ghRepo();
    if (area === 'repo') {
      if (sub !== 'view') this.die('simulator supports: gh repo create | clone | view');
      this.p(this.repoCard(R)); return;
    }
    if (area === 'browse') {
      const o = this.opts(a.slice(1).filter(x => typeof x === 'string'), { nob: ['bool', '--no-browser', '-n'], branch: ['--branch', '-b'] });
      const t = o._[0]; let url = 'https://github.com/' + R.key;
      if (t && /^#?\d+$/.test(t)) { const n = +t.replace('#', ''); url += (R.prs.find(q => q.n === n) ? '/pull/' : '/issues/') + n; }
      else if (t) url += '/tree/' + (o.branch || this.cur() || R.def) + '/' + this.path(t);
      else if (o.branch) url += '/tree/' + o.branch;
      return this.p(o.nob ? url : 'Opening ' + url.replace('https://', '') + ' in your browser.\n(simulator: there is no browser here. Real gh opens this page.)');
    }
    if (area === 'issue') {
      if (sub === 'list') { const open = R.issues.filter(i => i.state === 'OPEN'); if (!open.length) return this.p('no open issues in ' + R.key); this.p('Showing ' + open.length + ' open issue' + (open.length === 1 ? '' : 's') + ' in ' + R.key + '\n'); open.forEach(i => this.p('#' + i.n + '\t' + i.title)); return; }
      if (sub === 'create') { const o = this.opts(rest, { title: ['--title', '-t'], body: ['--body', '-b'] }); if (!o.title) this.die('simulator: pass --title "..." (interactive prompts are not supported)'); const n = R.next++; R.issues.push({ n, title: o.title, body: o.body || '', state: 'OPEN' }); this.p('https://github.com/' + R.key + '/issues/' + n); return; }
      const n = +String(rest[0] || '').replace('#', ''); const iss = R.issues.find(i => i.n === n);
      if (sub === 'view') { if (!iss) this.die('GraphQL: Could not resolve to an issue with the number of ' + n + '.'); this.p(iss.title + ' #' + n + '\n' + iss.state + '\n\n' + (iss.body || 'No description provided')); return; }
      if (sub === 'close') { if (!iss) this.die('GraphQL: Could not resolve to an issue with the number of ' + n + '.'); iss.state = 'CLOSED'; this.p('✓ Closed issue #' + n + ' (' + iss.title + ')'); return; }
      if (sub === 'reopen') { if (!iss) this.die('no issue #' + n); iss.state = 'OPEN'; this.p('✓ Reopened issue #' + n); return; }
      this.die('simulator supports: gh issue create|list|view|close');
    }
    if (area !== 'pr') this.die('unknown command "' + area + '" for "gh" (simulator supports browse, issue, pr, repo)');
    const prFor = x => {
      if (x !== undefined && x !== null && x !== '') { const n = +String(x).replace('#', ''); const pr = R.prs.find(q => q.n === n) || R.prs.find(q => q.head === x && q.state === 'OPEN'); if (!pr) this.die('GraphQL: Could not resolve to a PullRequest with the number of ' + x + '.'); return pr; }
      const pr = R.prs.find(q => q.head === this.cur() && q.state === 'OPEN') || R.prs.slice().reverse().find(q => q.head === this.cur());
      if (!pr) this.die('no pull requests found for branch "' + this.cur() + '"'); return pr;
    };
    if (sub === 'status') {
      const cur = this.cur(), line = pr => '  #' + pr.n + '  ' + pr.title + ' [' + pr.head + ']' + (pr.state === 'OPEN' ? '' : '\n   - ' + (pr.state === 'MERGED' ? 'Merged' : 'Closed'));
      const mine = R.prs.filter(q => q.state === 'OPEN' && (q.author || 'you') === 'you');
      const here = R.prs.slice().reverse().find(q => q.head === cur);
      this.p('\nRelevant pull requests in ' + R.key + '\n\nCurrent branch\n' + (here ? line(here) : '  There is no pull request associated with [' + cur + ']') +
        '\n\nCreated by you\n' + (mine.length ? mine.map(line).join('\n') : '  You have no open pull requests') +
        '\n\nRequesting a code review from you\n  You have no pull requests to review\n');
      return;
    }
    if (sub === 'create') {
      const o = this.opts(rest, { title: ['--title', '-t'], body: ['--body', '-b'], base: ['--base', '-B'], head: ['--head', '-H'], fill: ['bool', '--fill', '-f'], draft: ['bool', '--draft', '-d'], web: ['bool', '--web', '-w'] });
      const head = o.head || this.cur(), base = o.base || R.def;
      if (!R.branches[head]) this.die('aborted: you must first push the current branch to a remote, or use the --head flag\n(hint: git push -u origin ' + head + ')');
      if (head === base) this.die('pull request create failed: head and base are the same branch (' + head + '). Create a feature branch first.');
      if (!R.branches[base]) this.die("pull request create failed: base branch '" + base + "' does not exist on GitHub");
      let title = o.title; if (!title && o.fill) title = this.C[R.branches[head]].msg.split('\n')[0];
      if (!title) this.die('simulator: pass --title "..." and --body "..." (interactive prompts are not supported)');
      const ex = R.prs.find(q => q.head === head && q.base === base && q.state === 'OPEN');
      if (ex) this.die('a pull request for branch "' + head + '" into branch "' + base + '" already exists:\nhttps://github.com/' + R.key + '/pull/' + ex.n);
      if (this.isAnc(R.branches[head], R.branches[base])) this.die('pull request create failed: GraphQL: No commits between ' + base + ' and ' + head);
      const n = R.next++;
      R.prs.push({ n, title, body: o.body || '', head, base, state: 'OPEN', draft: !!o.draft });
      this.p('\nCreating pull request for ' + head + ' into ' + base + ' in ' + R.key + '\n\nhttps://github.com/' + R.key + '/pull/' + n); return;
    }
    if (sub === 'list') { const open = R.prs.filter(q => q.state === 'OPEN'); if (!open.length) return this.p('no open pull requests in ' + R.key); this.p('Showing ' + open.length + ' open pull request' + (open.length === 1 ? '' : 's') + ' in ' + R.key + '\n'); open.forEach(q => this.p('#' + q.n + '\t' + q.title + '\t' + q.head)); return; }
    if (sub === 'view') {
      const pr = prFor(rest.find(x => !x.startsWith('-')));
      const h = R.branches[pr.head], b = R.branches[pr.base];
      const n = h && b ? [...this.anc(h)].filter(x => !this.anc(b).has(x)).length : 0;
      let mergeable = '—'; if (pr.state === 'OPEN' && h && b) { const res = this.merge3(this.tree(this.mbase(b, h)), this.tree(b), this.tree(h)); mergeable = res.conflicts.length ? 'CONFLICTING' : 'MERGEABLE'; }
      this.p(pr.title + ' #' + pr.n + '\n' + pr.state + ' • ' + plural(n, 'commit') + ' into ' + pr.base + ' from ' + pr.head + (pr.state === 'OPEN' ? '\nMergeable: ' + mergeable : '') + '\n\n' + (pr.body || 'No description provided') + '\n\nhttps://github.com/' + R.key + '/pull/' + pr.n); return;
    }
    if (sub === 'close') { const pr = prFor(rest[0]); pr.state = 'CLOSED'; this.p('✓ Closed pull request #' + pr.n + ' (' + pr.title + ')'); return; }
    if (sub === 'checkout') {
      const pr = prFor(rest[0]); this.fetch(['origin']);
      if (this.branches[pr.head]) this.switchCmd([pr.head], false); else this.switchCmd(['-c', pr.head, 'origin/' + pr.head], false);
      return;
    }
    if (sub === 'merge') {
      const o = this.opts(rest, { merge: ['bool', '--merge', '-m'], squash: ['bool', '--squash', '-s'], rebase: ['bool', '--rebase', '-r'], del: ['bool', '--delete-branch', '-d'], auto: ['bool', '--auto'] });
      const pr = prFor(o._[0]);
      if (pr.state !== 'OPEN') this.die('Pull request #' + pr.n + ' (' + pr.title + ') was already ' + pr.state.toLowerCase());
      const method = o.squash ? 'squash' : o.rebase ? 'rebase' : o.merge ? 'merge' : null;
      if (!method) this.die('simulator: choose a merge method: --merge, --squash or --rebase (interactive prompts are not supported)');
      const h = R.branches[pr.head], b = R.branches[pr.base];
      if (!h) this.die('the head branch ' + pr.head + ' no longer exists on GitHub');
      const base = this.mbase(b, h);
      const res = this.merge3(this.tree(base), this.tree(b), this.tree(h), pr.base, pr.head);
      if (res.conflicts.length) this.die('X Pull request #' + pr.n + ' is not mergeable: the merge commit cannot be cleanly created.\nRun the following to resolve the merge conflicts locally:\n  git switch ' + pr.head + ' && git pull origin ' + pr.base + '\n  (fix the conflict, commit, git push), then merge again.');
      let nid;
      if (method === 'merge') nid = this.mk(res.tree, [b, h], 'Merge pull request #' + pr.n + ' from ' + R.owner + '/' + pr.head + '\n\n' + pr.title, 'GitHub');
      else if (method === 'squash') nid = this.mk(res.tree, [b], pr.title + ' (#' + pr.n + ')');
      else {
        const B = this.anc(b); let cur = b;
        for (const id of [...this.anc(h)].filter(x => !B.has(x) && this.C[x].parents.length < 2).sort((x, y) => this.C[x].seq - this.C[y].seq)) {
          const c = this.C[id]; const r = this.merge3(this.tree(c.parents[0]), this.tree(cur), c.tree); cur = this.mk(r.tree, [cur], c.msg, c.author);
        }
        nid = cur;
      }
      R.branches[pr.base] = nid; pr.state = 'MERGED'; pr.method = method; pr.mergedAs = nid;
      const closed = this.closes(R, pr.title + '\n' + pr.body);
      this.p('✓ ' + (method === 'squash' ? 'Squashed and merged' : method === 'rebase' ? 'Rebased and merged' : 'Merged') + ' pull request #' + pr.n + ' (' + pr.title + ')');
      closed.forEach(n => this.p('✓ Closed issue #' + n + ' (linked with "Closes #' + n + '")'));
      if (o.del) {
        delete R.branches[pr.head];
        if (this.branches[pr.head]) {
          if (this.cur() === pr.head) {
            if (!this.isClean()) this.die('X Could not delete local branch: you have uncommitted changes.');
            const t = this.branches[pr.base] || this.rrefs['origin/' + pr.base];
            this.moveTo(t); if (!this.branches[pr.base]) { this.branches[pr.base] = t; this.upstream[pr.base] = 'origin/' + pr.base; } this.head = { branch: pr.base };
          }
          delete this.branches[pr.head]; delete this.upstream[pr.head];
          this.p('✓ Deleted local branch ' + pr.head + ' and switched to branch ' + this.cur());
        }
        this.p('✓ Deleted remote branch ' + pr.head);
      }
      return;
    }
    this.die('simulator supports: gh pr create|list|view|status|merge|checkout|close');
  }
  repoCard(R) {
    return R.key + (R.visibility ? '  (' + R.visibility + ')' : '') + '\n' + (R.desc ? R.desc + '\n' : '') + '\nBranches: ' + (keys(R.branches).join(', ') || '(empty repository)') + '\nhttps://github.com/' + R.key;
  }
  ghRepoCreate(rest) {
    const o = this.opts(rest, { pub: ['bool', '--public'], priv: ['bool', '--private'], internal: ['bool', '--internal'], desc: ['--description', '-d'], source: ['--source', '-s'], remote: ['--remote', '-r'], push: ['bool', '--push'], clone: ['bool', '--clone', '-c'], readme: ['bool', '--add-readme'], conf: ['bool', '--confirm', '-y'] });
    let name = o._[0];
    if (!name && o.source) name = this.dir;
    if (!name) this.die('simulator: give the repository a name, e.g. gh repo create my-project --public (interactive prompts are not supported)');
    const vis = o.pub ? 'public' : o.priv ? 'private' : o.internal ? 'internal' : null;
    if (!vis) this.die('X `--public`, `--private`, or `--internal` required when not running interactively');
    if (name.includes('/') && name.split('/')[0].toLowerCase() !== 'you') this.die("GraphQL: you don't have permission to create repositories in '" + name.split('/')[0] + "' (createRepository)\n(simulator: you are logged in as 'you', so use you/" + name.split('/')[1] + ' or just ' + name.split('/')[1] + ')');
    const key = 'you/' + name.split('/').pop();
    if (this.S[key.toLowerCase()]) this.die('GraphQL: Name already exists on this account (createRepository)');
    if (o.source && !this.inited) this.die("current directory is not a git repository. Run `git init` to initialize it");
    if (o.push && !o.source) this.die('`--push` enabled but no `--source` specified');
    const R = this.serverRepo(key, { desc: o.desc || '' }); R.visibility = vis;
    if (o.readme) this.serverCommit(key, 'main', { 'README.md': '# ' + key.split('/')[1] + '\n' }, 'Initial commit', 'you');
    this.p('✓ Created repository ' + key + ' on GitHub\n  https://github.com/' + key);
    const url = 'https://github.com/' + key + '.git';
    if (o.source) {
      if (this.path(o.source) !== '' && this.path(o.source) !== this.cwd) this.die('simulator: use --source=. from inside your repository');
      const rn = o.remote || 'origin';
      if (this.remotes[rn]) this.die('X Unable to add remote "' + rn + '": it already exists');
      this.remotes[rn] = url; this.p('✓ Added remote ' + url);
      if (o.push) { const b = this.cur(); if (!this.branches[b]) this.die('X Unable to push: you have no commits yet'); this.push(['-u', rn, b]); this.p('✓ Pushed commits to ' + url); }
    } else if (o.clone) {
      if (this.inited) this.p('(simulator: this sandbox already holds a repository, so it was not cloned)');
      else this.clone([url]);
    }
  }

  /* ---------- setup helpers (used by exercises) ---------- */
  serverRepo(key, o) {
    const [owner, name] = key.split('/');
    this.S[key.toLowerCase()] = { key, owner, name, branches: {}, tags: {}, prs: [], issues: [], next: 1, def: 'main', desc: (o && o.desc) || '' };
    return this.S[key.toLowerCase()];
  }
  serverCommit(key, branch, files, msg, author) {
    const R = this.S[key.toLowerCase()]; const tip = R.branches[branch];
    const tree = Object.assign({}, this.tree(tip));
    keys(files).forEach(f => { if (files[f] === null) delete tree[f]; else tree[f] = files[f]; });
    const id = this.mk(tree, tip ? [tip] : [], msg, author || 'Ana');
    R.branches[branch] = id; return id;
  }
  forkRepo(src, dst) { const A = this.S[src.toLowerCase()]; const R = this.serverRepo(dst, { desc: 'Forked from ' + src }); R.branches = Object.assign({}, A.branches); R.forkOf = src; return R; }
  addIssue(key, title, body) { const R = this.S[key.toLowerCase()]; const n = R.next++; R.issues.push({ n, title, body: body || '', state: 'OPEN' }); return n; }
}

GitSim.repoKey = repoKey;
GitSim.lines = lines;
G.GitSim = GitSim;
if (typeof module !== 'undefined' && module.exports) module.exports = GitSim;
})(typeof window !== 'undefined' ? window : globalThis);
