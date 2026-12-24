# Running the Manmauji agent

Manmauji is a GitHub Copilot agent that builds polished browser board games
with high-resolution canvas graphics, animations, and original music and sound
effects. Each game runs offline in any modern browser, with no installs or
build step.

## Run it

1. Open this repository folder by itself in VS Code and sign in to GitHub
   Copilot.
2. Open Copilot Chat. In the agent dropdown below the chat input, select
   **Manmauji**. If it's missing, run **Chat: Open Customizations** from the
   Command Palette and check the **Agents** tab for errors.
3. Send:

   > Start building the board game collection.

4. Approve this repository folder when it first asks to read or edit files
   (see [Let it run without prompts](#let-it-run-without-prompts)).
5. Watch progress live in Copilot Chat. A record is also saved in
   `logs/manmauji-log.md`. When it finishes, open a game's `index.html` in a
   browser, or run this from the repository root on macOS:

   ```sh
   open games/<game-folder>/index.html
   ```

   Click once to enable audio, because browsers block sound until you
   interact with the page.

The agent uses your signed-in Copilot plan and its normal usage limits. No
separate API key, Docker, or Ollama is required.

Manmauji aims to keep at least ten browser games in `games/`. Each game folder
contains `index.html`, `style.css`, `game.js`, and a `README.md`; folders
missing any of these are reported as incomplete and don't count. Each game
includes:

- legal-move checking, win and draw detection, restart, and an in-game rules
  panel
- local two-player mode and a computer opponent for competitive games
- canvas graphics scaled for Retina and 4K displays, with responsive layouts,
  move animations, and win effects
- original background music and sound effects generated with the Web Audio API,
  with music and sound toggles and a volume control
- mouse, touch, and keyboard controls, plus reduced-motion support

Older terminal games with only `play.py` remain playable with `python3 play.py`
from their folders. They do not count toward the browser-game target. Run
Manmauji again to continue or add more games. It chooses the games without
asking for approval; normal Copilot permission prompts still apply.

Each run shows major steps in chat as they happen: the starting game count and
target, each game chosen and written, verification results, and any problems or
skipped games. Those updates and the final summary are also appended to a
numbered section in `logs/manmauji-log.md`.

The [agent profile](../.github/agents/manmauji.agent.md) enables read, search,
edit, and terminal tools. The file tools can create and change files but not
folders, so the agent is instructed to use the terminal only for
`mkdir -p logs` and `mkdir -p games/<game-slug>`. The
[skill](../.github/skills/manmauji/SKILL.md) limits its writes to new game
folders and the log by instruction. Turn on **Sandbox** (below) so terminal
commands are also limited at the OS level.

## Let it run without prompts

1. In the chat input's permissions picker, keep **Manual permissions** and
   turn on **Sandbox**. Sandboxed terminal commands can write only to this
   workspace and some developer caches, and they run without a prompt. To make
   this the default for new sessions, set `chat.agent.sandbox.enabled` to `on`.
2. When Manmauji first asks to read or edit a file in this repository, open
   the approval dropdown, select the folder option, and choose **Always
   Allow**. The folder approval covers this Git repository, so later file
   edits here won't prompt, while edits outside it still will. Read and edit
   approvals are separate.

If sandboxing is off, each `mkdir` command prompts unless you approve it. Check
that the command is a `mkdir -p` under `games/` or `logs/` before approving.
Avoid **Allow all**, which skips prompts everywhere in the session.

## Keep it creating games

Approve the repository folder once with **Always Allow** and keep **Sandbox**
on, as described above.
That approval also applies to future sessions, so later runs don't prompt for
work in this repository.

- **Within one run:** select **Autopilot** in the chat input's mode picker
  before sending the request. Copilot keeps working without waiting for your
  next message until the run's target is met.
- **Across runs:** in the Agents window, open **Automations** and create a
  local automation. Choose this repository as the workspace, **Manmauji** as
  the agent, **Manual permissions**, and the prompt *Add new board games to
  the collection.* Pick a recurring schedule, such as hourly. Each run adds at
  least one game not already in `games/`.

A local automation runs only while your computer is awake and VS Code is
available. A run still waits for you if it requests anything the saved folder
approval doesn't cover, such as access outside this repository.
