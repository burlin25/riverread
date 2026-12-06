# RiverRead

RiverRead is an interactive Texas Hold'em equity trainer. It presents a hand and community cards, asks the player to estimate their share of the pot, and then compares that estimate with a Monte Carlo simulation.

**Live app:** https://felt-poker-trainer.burlingamejosh.chatgpt.site/

## What it demonstrates

- Monte Carlo simulation across 20,000 possible showdowns
- Poker hand evaluation and draw detection
- Equity calculations that include split pots
- Plain-language explanations of outs, draw strength, and opponent pressure
- Responsive interface design, animated cards, and timed practice modes
- Web Worker processing so simulations do not block the interface

## How it works

For each practice hand, RiverRead removes the known cards from the deck, randomly deals valid opponent hands, completes the community board, and evaluates the resulting showdowns. A full win contributes one equity point, while a tie contributes the player's proportional share of the pot.

The result panel reports:

- Probability of winning outright
- Probability of tying for the best hand
- Probability of losing
- Total equity, including split pots
- Current made hand and draw strength
- Outs and estimated chance of completing the draw

## Run locally

The project is a static web app with no build step.

```bash
python3 -m http.server 8000 --directory dist
```

Then open `http://localhost:8000`.

## Project structure

```text
dist/
  index.html        Page structure
  styles.css        Responsive table and result design
  app.js            Practice flow, timer, and interface behavior
  engine.js         Poker hand evaluation
  explanation.js    Made-hand and draw explanations
  equity-worker.js  Monte Carlo equity simulation
  cards/            Playing-card artwork
```

## Statistical note

The displayed equity is an estimate based on random simulation, so repeated runs can differ slightly. Increasing the number of simulated showdowns would reduce sampling variability at the cost of additional computation.

## Card artwork

Card image attribution is available in [`dist/credits.txt`](dist/credits.txt).

## Review my mistakes

Open **Review my mistakes** below the table to revisit the last 20 practice hands
missed by more than five percentage points. Pick a hand and submit a new estimate;
the previous answer stays hidden until submission. The comparison uses the saved
simulation result, so sampling variation does not affect the comparison. Reviews
are untimed and do not change practice totals, average error, or streaks. Choose
**Return to practice** to resume normal hands.

Missed hands are saved only in this browser. Existing practice statistics are
preserved, but older history cannot be reconstructed because it did not store
cards. If browser storage is unavailable, a message explains that new progress
may last only for the session.

Run the automated checks with Node.js:

```sh
node --test tests/*.test.mjs
```
