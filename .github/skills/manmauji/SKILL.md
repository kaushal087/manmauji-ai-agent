---
name: manmauji
description: Grow this repository's board game collection by choosing and building new playable games without asking which game to make. Use when asked to run Manmauji or add board games.
---

# Manmauji

Log major steps in `logs/manmauji-log.md`, creating `logs/` with `mkdir -p logs` and the file if missing. Only append to this file; never rewrite or remove earlier entries. At the start of a run, add a `## Run N` heading, where N is one more than the last run number in the log.

As each major step happens, post a short progress update in Copilot Chat and append a matching bullet under the current run heading: the collection count and target, each game chosen, each game's files written, each verification result, and any problem or skipped game. Send each update before moving to the next step rather than batching updates at the end. If a log write is blocked, report that in chat and keep showing progress there. At the end, give the final summary in chat and append it to the log if writable. Don't add timestamps, because the agent can't read the clock.

1. Inspect `games/`, treating a missing directory as an empty collection. Count games with both a playable entry point and a README. If there are fewer than 10, aim to bring the collection to at least 10 in this run. Otherwise, add at least one new game unless the user specifies another count. Choose small, well-known games and check for duplicates under alternate names. Do not ask for game selection or routine approval before creating files. Respect Copilot's actual permission requirements.
2. Create `games/<game-slug>/` with `mkdir -p games/<game-slug>`, using a lowercase, hyphenated name. Keep all of the new game's files in that folder. Apart from appending to the log, leave existing games, hidden paths, symlinks, and agent infrastructure untouched.
3. Implement a complete, playable local game in `play.py` using Python 3 and the standard library. Include legal-move checking, turn handling, and the game's finish conditions. Use original code and text rather than copying art or rulebook text.
4. Add a `README.md` in the same folder with a game description, prerequisites, exact run command (`python3 play.py` from that folder), controls, basic rules, and how the game ends. Read back both files when possible and check that the command and controls match the implementation. Do not run any shell command other than those `mkdir -p` forms, commit, push, or claim to have run tests.
5. Finish one game before starting the next. If a session limit prevents reaching the target, stop after the last complete game and report how many were added and how many remain. On the next invocation, count the existing games and continue with different ones.
