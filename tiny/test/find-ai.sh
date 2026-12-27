#!/usr/bin/env bash
# Puts the AI programs on this Mac as their makers say, and writes down which ones a new terminal finds. Only for a machine that is thrown away.
set -uo pipefail; H="$HOME"
one() { echo "== $1"; perl -e 'alarm 240; exec @ARGV' bash -c "$2" < /dev/null 2>&1 | tail -4; }
one Claude 'curl -fsSL https://claude.ai/install.sh | bash'; one Codex 'curl -fsSL https://chatgpt.com/codex/install.sh | sh'; one Grok 'curl -fsSL https://x.ai/cli/unified/install.sh | bash'
one Kimi 'curl -fsSL https://code.kimi.com/kimi-code/install.sh | bash'; one Cursor 'curl https://cursor.com/install -fsS | bash'; one OpenCode 'curl -fsSL https://opencode.ai/v2/install | bash'; one Copilot 'export NVM_DIR="$HOME/.nvm"; mkdir -p "$NVM_DIR"; touch "$HOME/.zshrc"; curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | PROFILE="$HOME/.zshrc" bash; . "$NVM_DIR/nvm.sh"; nvm install 22; nvm use 22; npm i -g @github/copilot'
there=; for n in claude codex grok kimi cursor-agent copilot opencode; do f=$(PATH="$H/.local/bin:$H/.grok/bin:$H/.kimi-code/bin:$H/.opencode/bin:/usr/bin:/bin" SHELL=/bin/zsh /bin/zsh -ilc "command -v $n" 2>/dev/null | tail -1) && [ -n "$f" ] && { echo "found $n at $f"; there="$there ${n%-agent}"; }; done
echo "to be found:$there"; echo "EXPECT=${there# }" >> "$GITHUB_ENV"; [ -n "$there" ]
