<p align="center">
  <img src="marketing/previews/hero.png" alt="Offsuit, a Texas Hold'em trainer. The table shows pocket kings on a king-high flop." width="100%">
</p>

# Offsuit

**A Texas Hold'em trainer that grades every decision you make.**

Play no-limit hands against opponents with real tendencies. After each decision the coach tells you
what it cost, in big blinds, and why. Those verdicts add up into a list of your leaks, and the
drills and lessons work on the ones that cost you the most.

Offsuit is a desktop app, built and tested on macOS. It is free, open source, and runs entirely on
your machine. It has no account, no server and no telemetry.

## What you get

| | |
| --- | --- |
| <img src="marketing/previews/feature-verdict.png" alt="A coaching verdict on a river call. The call needed 30 percent pot share and the hand had 24 percent."> | <img src="marketing/previews/feature-leaks.png" alt="The home screen after 36 hands, with the costliest leaks ranked by big blinds lost."> |
| **A verdict on every decision.** The coach prices each call against the range that bets, then shows what the call needed and what your hand had. | **Your leaks, ranked by cost.** Graded hands roll up into leaks. Home suggests the one to fix next and links straight to its repair drill. |
| <img src="marketing/previews/feature-drills.png" alt="A preflop chart drill beside a lesson on pot odds."> | <img src="marketing/previews/feature-equity-ranges.png" alt="The equity calculator and the range editor."> |
| **Drills and 24 lessons.** Preflop charts, pot odds, hand reading, board reading and spot recognition. You commit to an answer before you see the method. | **An equity calculator and a range editor.** Run a hand against a hand, a range or any two cards. Paint a range, save it, then drill it. |

<p align="center">
  <img src="marketing/previews/feature-themes.png" alt="The same hand on four table themes named Glass, Dusk, Library and Obsidian." width="100%">
</p>

### The table

- A full no-limit Hold'em engine with blinds, side pots, all-ins and showdowns.
- Opponents come from six rule-based archetypes, from the nit to the maniac. Their labels stay
  hidden until the hand ends, so you have to read them from how they play.
- Coach mode asks you to commit to an action and a confidence level before you act. On a costly
  mistake it asks for one line of reasoning before it shows the verdict.
- Every deal comes from a seed, so the same seed replays the same hand.
- Keyboard first. `F` folds, `C` checks or calls, `R` raises and `Enter` deals the next hand.

### Training

- **Lessons.** 24 short lessons in four phases, from the rules to range play. None is locked.
- **Drills.** Scenario spots, poker math (pot odds, alpha, MDF, SPR and combos), hand reading,
  board reading, speed and stress drills, and preflop charts for every seat.
- **Leak repair.** Each leak gets a set of positions that vary one thing at a time, and it comes
  back on a spaced schedule until it sticks.
- **Assessment.** A block of hands with the feedback held back until the end, to measure how you
  play without the coach.

### Study tools

- **Equity calculator.** Hero hand, optional board, and a villain who holds a specific hand, a
  range you paint, or any two cards. A specific hand is enumerated exactly. A range is a Monte
  Carlo estimate.
- **Preflop charts.** A 13 by 13 grid for each seat, with the rules that generate it beside it.
- **Range editor.** Paint a range, name it and save it. Then let the trainer deal hands and ask
  whether each one is in the range.

### Progress

- A hand history with a decision by decision review of any hand.
- Bankroll, VPIP, PFR and big blinds lost to mistakes.
- Everything is saved to one local file with rolling backups. You can export it, import it or
  delete it from Settings.

## Install

### Download

Download the macOS build from the Releases page and drag Offsuit into Applications.

The build is not notarized. The first time you open it, right-click the app and choose Open, or
allow it under System Settings, Privacy and Security.

### Build from source

You need Node.js 22 or newer.

```bash
git clone https://github.com/PranavG19/offsuit.git
cd offsuit
npm install
npm start
```

`npm start` builds the app and launches it. To package a macOS app yourself, run:

```bash
npm run dist:mac
```

The DMG and ZIP land in `release/`.

## How the grader works

The coach is a heuristic grader. It is not a solver, and it does not claim to be one.

1. **Preflop** decisions are checked against position charts for opening, defending and
   responding to a 3-bet.
2. **When you face a bet**, the grader estimates your equity against a model of the hands that
   bet, not against two random cards. A betting range is stronger than a random hand, so grading
   against random cards would flatter every call.
3. **It compares price to equity.** The pot odds say how often the call has to win. If your equity
   falls short, the verdict shows both numbers and the cost in big blinds.
4. **It names the principle** behind the mistake, such as pot odds, position, or value against
   bluff. That name is what the leak list counts.

Equity against a specific hand is exact. Equity against a range is a seeded Monte Carlo estimate.
The villain range is a fixed model, so treat the big blind figures as teaching feedback and not
as game theory optimal answers.

## FAQ

**Is it free?**
Yes. The app and the source are free under the MIT license.

**Does it need an account or the internet?**
No. The app blocks every network request that is not a local file, and your profile never leaves
your machine.

**Does it use real money?**
No. The chips are play chips. Offsuit is a training tool and not a poker site.

**Is the coach a solver?**
No. It is a rule-based grader built to teach pot odds, position and range thinking. See
[How the grader works](#how-the-grader-works).

**Which platforms does it run on?**
It is an Electron app, so the source builds on macOS, Windows and Linux. The packaged download is
for Apple silicon Macs, and that is the only platform it has been tested on.

**Can I play against friends?**
No. Offsuit is single player.

## Development

```bash
npm run typecheck   # strict TypeScript
npm test            # unit tests (Vitest)
npm run e2e         # end to end tests against the built app (Playwright)
```

The poker engine, grader and lesson content live in `src/core` and do not depend on Electron.
`src/renderer` holds the screens, written in plain TypeScript and CSS with no UI framework.
`src/main` holds the Electron shell and the profile store. The app has no runtime dependencies.

The images in this README come from the real app. `marketing/play.mjs` plays a seeded session to
build a profile, `marketing/capture.mjs` drives the app to each screen, and
`marketing/compose.mjs` lays the captures out as cards.

## License

[MIT](LICENSE)
