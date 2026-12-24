# Manmauji

Manmauji is a GitHub Copilot agent that builds classic board games.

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
5. Watch progress in `logs/manmauji-log.md`. When it finishes, play a game:

   ```sh
   cd games/<game-folder>
   python3 play.py
   ```

The agent uses your signed-in Copilot plan and its normal usage limits. No
separate API key, Docker, or Ollama is required.

Manmauji aims to build at least ten games in `games/`, each with a `play.py`
and a `README.md` explaining how to run it with `python3`. Run it again to
continue or add more games. It chooses the games without asking for approval;
normal Copilot permission prompts still apply.

Each run appends a numbered section to `logs/manmauji-log.md` with its major
steps: the starting game count, each game chosen and written, verification
results, problems, and a final summary.

The [agent profile](.github/agents/manmauji.agent.md) enables only read,
search, and edit tools. In Copilot, `edit` covers creating new files and
folders as well as changing existing files. The
[skill](.github/skills/manmauji/SKILL.md) limits
its edits to new game folders and the log by instruction, not by an OS sandbox.

## Let it run without prompts

Keep the session on **Manual permissions**. When Manmauji first asks to edit
a file in this repository, open the approval dropdown, select the folder
option, and choose **Always Allow**. The folder approval covers this Git
repository, so later edits here won't prompt, while edits outside it still
will. Read approvals are separate; approve the repository folder for reads the
same way if prompted. Avoid **Allow all**, which skips prompts everywhere in
the session.

## Keep it creating games

Approve the repository folder once with **Always Allow**, as described above.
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
