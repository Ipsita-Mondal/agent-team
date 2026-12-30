# Agent Team

A tiny 3D office on your Mac where nine animal AI agents do your work.

![Mira the rabbit and her team of eight animals standing in the snow](docs/cover.jpg)

You type one line. Mira, the boss, plans it with the team, the right agents do the work, and she checks it. Emails and posts come back as drafts, and **nothing is sent until you press Approve**.

## Who works here

| Agent | Job |
|---|---|
| Mira (rabbit) | Boss: plans, hands out and checks the work |
| Scout (fox) | Finds leads |
| Quill (cat) | Writes emails, posts and copy |
| Juno (frog) | Social media |
| Tally (bear) | Plans and checklists |
| Ivy (deer) | Market research |
| Otto (duck) | Customer support |
| Bram (mouse) | Budgets and pricing |
| Lumi (sheep) | Creative ideas |

You can add your own agents too.

- **Jarvis** gives you a morning briefing: Mac health, Claude usage, GitHub repos, freelance leads and your budget. Say "I spent 250 on lunch" and he keeps count. He can sync the budget with a Google Sheet.
- **Dusty** sorts loose files on your Desktop and in Downloads into folders. Dusty never deletes, and you can undo it.
- The office has snow, rain, sun, sunset and night, a coffee machine and a game room.

## Run it

You need a Mac, [Node.js](https://nodejs.org) 22 or newer, and [Claude Code](https://claude.com/claude-code) signed in. The agents use that login, so there is no API key to add, and their work counts towards your plan's limits.

```bash
git clone https://github.com/Ipsita-Mondal/agent-team.git
cd agent-team
npm install
npm start
```

Optional extras:

- **Sending emails and posts, and the Google Sheet:** install the [Composio](https://composio.dev) command-line tool, sign in and connect your accounts. For email, also put your address in a file called `my-email.txt`.
- **GitHub check:** install the [GitHub CLI](https://cli.github.com) and sign in.

Run the tests with `npm test`.

## Your data

Your budget, leads, drafts and email address stay in `data/`, `outbox/` and `my-email.txt`, which git ignores. What you type goes to Claude, and anything you send or sync goes through Composio.

## Built with

Electron, three.js and plain Node.js.

The Instagram, LinkedIn and founder skills in `skills/` are by Jake Schincariol, under the [MIT License](skills/LICENSE). The idea was inspired by [@w_cr_bm](https://www.instagram.com/w_cr_bm) on Instagram.

## License

[MIT](LICENSE). The skills in `skills/` keep their own [MIT License](skills/LICENSE).
