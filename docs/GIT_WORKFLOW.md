# Git workflow

How work moves from an idea to `main` in this repo. The short version:

1. `main` is always working and deployable. Nobody commits to it directly.
2. Every change happens on a short-lived **branch** named after what it does.
3. Commit messages follow **Conventional Commits**. On a branch, commits are checkpoints: as many or as few as you like.
4. A branch reaches `main` only through a **pull request (PR)**, **squash merged**: the whole PR becomes one commit on `main`, titled with the PR title.
5. Each finished milestone gets a **version tag** and a GitHub **release**.

All commits are made by the owner. Claude Code writes code and proposes commits, but is blocked from staging, committing, branching or pushing (see [Working with Claude Code](#working-with-claude-code)).

---

## 1. One-time setup

### Git identity

Use your GitHub **noreply** address so your personal email isn't published in a public history. Find it at GitHub → Settings → Emails (it looks like `12345678+username@users.noreply.github.com`) and tick **Keep my email addresses private**.

```bash
git config --global user.name "Juan Miguel Páez"
git config --global user.email "ID+USERNAME@users.noreply.github.com"
git config --global init.defaultBranch main   # new repos start on main
git config --global pull.ff only              # pull never creates surprise merge commits
git config --global fetch.prune true          # forget remote branches deleted on GitHub
git config --global core.editor "code --wait" # VS Code for commit messages (optional)
git config --global --list                    # check
```

### GitHub CLI

Install `gh` from <https://cli.github.com>, then:

```bash
gh auth login        # GitHub.com → HTTPS → log in with a web browser
gh auth status       # check
```

`gh` also configures git so `git push` over HTTPS works without passwords.

### Optional: verified commits

GitHub shows a **Verified** badge on signed commits. With an SSH key you already use for GitHub:

```bash
git config --global gpg.format ssh
git config --global user.signingkey ~/.ssh/id_ed25519.pub
git config --global commit.gpgsign true
```

Then add the same public key at GitHub → Settings → SSH and GPG keys → **New SSH key → Key type: Signing key**.

---

## 2. Create the repository (first time only)

```bash
cd ~/Dev/BudgetApp
git init                         # creates .git/, you're on branch main
git status                       # everything is "untracked"
```

**First commit on `main`: only the repo basics.** This is the one time you commit to `main` directly.

```bash
git add README.md .gitignore .gitattributes .editorconfig .nvmrc
git status                       # green = staged, red = not staged
git commit -m "chore: initialize repository"
```

**Publish it on GitHub:**

```bash
gh repo create wallet_co --private --source=. --remote=origin --push \
  --description "Mobile-first personal finance PWA that simulates real bank products"
```

**Then your first branch and PR**, to practise the full loop with low stakes:

```bash
git switch -c docs/project-foundation        # create + move to a new branch

git add docs/SPEC.md docs/adr
git commit -m "docs: add v1 product spec and architecture decisions"

git add CLAUDE.md .claude
git commit -m "chore(claude): add Claude Code instructions, rules and permissions"

git add .github
git commit -m "chore(github): add issue and pull request templates"

git add docs/GIT_WORKFLOW.md
git commit -m "docs: add git workflow guide"

git log --oneline --graph --all              # see your branch ahead of main
git push -u origin docs/project-foundation   # -u: remember where this branch pushes
gh pr create --web                           # opens the PR form with the template
```

On GitHub: review the **Files changed** tab, then **Squash and merge**. Back in the terminal:

```bash
git switch main
git pull                                      # bring the squashed commit down
git branch -D docs/project-foundation         # delete the local branch (-D: see §3)
git log --oneline                             # the whole PR is one commit
```

### Repository settings on GitHub

- **Settings → General → Pull Requests:** allow only **squash merging** (untick merge commits and rebase merging), set its default commit message to **Pull request title and commit details**, and tick **Automatically delete head branches**. From the terminal:

  ```bash
  gh repo edit --enable-squash-merge --enable-merge-commit=false --enable-rebase-merge=false --delete-branch-on-merge
  gh api -X PATCH repos/Juanmipaez/wallet_co -f squash_merge_commit_title=PR_TITLE -f squash_merge_commit_message=COMMIT_MESSAGES
  ```
- **Settings → Rules → Rulesets → New branch ruleset** targeting the default branch: **Restrict deletions**, **Block force pushes**, **Require a pull request before merging** (0 required approvals, since you work alone; under *Additional settings*, **Allowed merge methods: Squash** only, matching the setting above, or GitHub blocks every merge). After CI exists (M0), also **Require status checks to pass**.
  - On a free account, rules on a **private** repo aren't enforced. Make the repo public when you're ready to show it, or get GitHub Pro free through the GitHub Student Developer Pack.
- **Issues → Milestones:** create `M0 — Skeleton` … `M4 — Polish` from [SPEC §4](SPEC.md#4-milestones). Each feature becomes an issue in its milestone.

---

## 3. The daily loop

```bash
# 1. Start from an up-to-date main
git switch main
git pull

# 2. Create a branch for ONE issue
git switch -c feat/12-quick-add

# 3. Work with Claude Code. Look at what changed:
git status
git diff                     # unstaged changes, line by line

# 4. Commit: one commit for the task is fine, more if you want checkpoints
git add -A
git commit -m "feat(tx): add quick-add sheet"

# 5. Push and open a PR. Its title becomes the commit on main.
git push -u origin feat/12-quick-add
gh pr create --web           # write "Closes #12" in the body

# 6. On GitHub: Squash and merge. Then clean up
git switch main
git pull
git branch -D feat/12-quick-add
```

After a squash merge, `main` holds a new commit with the same changes, not your branch's commits, so `git branch -d` refuses ("not fully merged"). Once the PR shows **Merged**, `-D` is safe: the work is on `main`.

A branch should live hours or a few days, not weeks. If an issue is big, split it.

### Keeping a branch up to date

If `main` moved while you worked:

```bash
git switch main && git pull
git switch -                  # back to your branch
git merge main                # bring main's changes in; fix conflicts if any
```

---

## 4. Conventions

### Branch names

`<type>/<issue-number>-<short-description>`, lowercase and kebab-case (drop the number when there's no issue):

| Type | For | Example |
|---|---|---|
| `feat/` | new functionality | `feat/12-quick-add` |
| `fix/` | bug fixes | `fix/31-gmf-rounding` |
| `refactor/` | code changes with no behavior change | `refactor/20-split-card-engine` |
| `test/` | tests only | `test/18-bbva-fixture` |
| `docs/` | documentation | `docs/spec-card-method` |
| `chore/` | tooling, config, deps | `chore/m0-scaffold` |
| `ci/` | CI workflows | `ci/m0-github-actions` |

### Commit messages: [Conventional Commits](https://www.conventionalcommits.org)

```
<type>(<scope>): <summary in imperative, lowercase, no period, ≤ 72 chars>

<optional body: WHY the change, not what. Wrap at 72.>

<optional footer: Closes #12 / BREAKING CHANGE: …>
```

- **Types:** `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `perf`, `style`, `ci`, `build`.
- **Scopes in this repo:** `finance`, `db`, `auth`, `ui`, `budget`, `accounts`, `categories`, `tx`, `fx`, `pwa`, `i18n`, `cron`, `claude`, `github`, `deps`.
- Imperative mood: "add", not "added" or "adds". Test: *"If applied, this commit will … add quick-add keypad sheet."*

Good:

```
feat(finance): post daily savings interest from E.A. rate
fix(db): add missing RLS policy on transaction_labels
test(finance): cover BBVA statement interest fixture
```

Bad: `update`, `fixes`, `WIP`, `changes to stuff`, one commit with ten unrelated files.

### Pull requests

- One issue per PR. **The title becomes the commit on `main`**, so it must be a valid Conventional Commit: `feat(tx): add quick-add sheet`, not `Ci/migrate on merge`.
- Fill in the template; link the issue with `Closes #N` so it closes on merge.
- Read your own **Files changed** tab before merging: it's where most mistakes show up.
- CI must be green before merging (from M0).

### Why squash merge

Until M1 this repo used merge commits, which keep every branch commit, so each one had to be clean and build on its own. Splitting every task into several such commits cost a lot of time on a solo project and gave little back. With **squash merge**:

- `main` gets one commit per PR, each a Conventional Commit that links to its PR (and the PR to its issue), so `git log --oneline` reads like a changelog.
- Commits on a branch are just checkpoints; they stay visible in the PR on GitHub.
- Every commit on `main` passed CI, which makes `git revert` and `git bisect` simple.

History before M2 (`v0.2.0` and earlier) keeps its merge commits; that's fine, nothing gets rewritten.

---

## 5. Releases

At the end of each milestone:

```bash
git switch main && git pull
git tag -a v0.1.0 -m "M0: skeleton"
git push origin v0.1.0
gh release create v0.1.0 --title "v0.1.0 — M0 Skeleton" --generate-notes
```

Versioning follows [SemVer](https://semver.org): `v0.1.0` = M0, `v0.2.0` = M1, … `v1.0.0` = v1 complete. A bug fix between milestones bumps the last number (`v0.2.1`).

---

## 6. Fixing mistakes

| Situation | Command | Note |
|---|---|---|
| See what happened | `git log --oneline --graph --decorate --all` | Your map. Use it often. |
| Unstage a file | `git restore --staged <file>` | Changes stay in the file. |
| Throw away changes in a file | `git restore <file>` | ⚠️ Can't be undone. |
| Fix the last commit's message (not pushed) | `git commit --amend` | |
| Add a forgotten file to the last commit (not pushed) | `git add <file> && git commit --amend --no-edit` | |
| Undo the last commit but keep the changes | `git reset --soft HEAD~1` | Only if not pushed. |
| Started working on `main` by mistake (not committed) | `git switch -c feat/x` | Your changes move with you. |
| Committed on `main` by mistake (not pushed) | `git branch feat/x` then `git reset --hard origin/main` then `git switch feat/x` | The commits are safe on `feat/x`; `main` goes back to GitHub's version. |
| Need to switch branches with unfinished work | `git stash push -m "wip"` … `git stash pop` | |
| Undo a commit that's already on `main` | `git revert <sha>` on a new branch, then PR | Never rewrite pushed history. |
| "I lost a commit" | `git reflog` | Git keeps a log of everywhere HEAD has been. |

Rule of thumb: **anything not pushed can be rewritten; anything pushed gets a new commit instead.**

---

## Working with Claude Code

- `.claude/settings.json` denies `git add`, `commit`, `push`, `pull`, `merge`, `rebase`, `reset`, `checkout`, `switch`, `stash`, `tag`, `gh pr create/merge` and similar, and turns off Claude Code's built-in commit instructions and attribution. Claude can still read history (`git status`, `diff`, `log`, `show`).
- At the end of each task Claude proposes the commit (Conventional Commit message plus the exact `git add` / `git commit` commands) and the PR title and description. You review the diff, then run them yourself (or adjust them).
- If Claude sees you're on `main`, it stops and suggests a branch name first.
- **Use Claude Code locally** (terminal, VS Code or the desktop app) for this repo. Cloud sessions on claude.ai/code work on their own branch and commit and push for you, with Claude as co-author, which is what this workflow avoids.
- Deny rules match the commands Claude usually writes, not every possible spelling, so they're a guardrail, not a security boundary. Glance at what Claude runs.
