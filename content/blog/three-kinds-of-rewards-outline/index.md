+++
title = "Three Kinds of Rewards: Plain-Language Outline"
date = 2026-12-15
description = "Working outline for the less technical version of the three-kinds-of-rewards post"
draft = true
[taxonomies]
tags = ["reinforcement-learning", "reward-design"]
[extra]
bibliography = "../three-kinds-of-rewards/refs.bib"
+++

<!-- WORKING OUTLINE, not for publishing. It shares refs.bib with the technical draft.
     The technical version lives at content/blog/three-kinds-of-rewards/index.md.
     Each section has: the one-sentence point, the beats to hit, an everyday analogy,
     and a "parked" note listing the technical material that moves to the appendix or the technical draft. -->

*Outline for a less technical rewrite. The full technical draft is [here](@/blog/three-kinds-of-rewards/index.md).*

**The one-sentence version of the post:** when we say "reward" in RL we mean three different things: telling the agent *what* to do, telling it *how* to do it, and helping it *learn*. Mixing them up is where a lot of reward-design pain comes from.

---

## 1. Introduction: "reward" is doing too many jobs

**Point:** Reward design is hard, and part of the reason is that one word covers three different jobs.

- Reward design = how we tell an RL agent what we want {{ cite(key="sutton2018") }}. People have worried about it for decades {{ cite(key="gullapalli1992, ng1999, knox2023reward") }}.
- In principle, a smart enough agent could learn from any reward {{ cite(key="silver2021reward") }}. In practice our agents start knowing nothing, can't try everything, and learn slowly.
- So we make two kinds of compromise:
  - We add hints ("shaping") to help the agent learn faster.
  - We make rewards more detailed so they say *how* we want the task done, not just whether it succeeded {{ cite(key="knox2026, bowling2023") }}.
- **The claim:** there are three kinds of reward:
  1. **Sparse:** says *what* the goal is, and very little about *how*.
  2. **Dense:** says *how*, too.
  3. **Shaping:** isn't supposed to change the answer at all, only to help the agent find it.
- Why I'm writing this: my thesis looked at agents through *where they spend their time* {{ cite(key="durugkar2023estimation") }}, and that lens makes the three kinds easy to tell apart.

**Analogy to consider:** grading a student. A pass/fail exam (sparse), a detailed rubric (dense), and the hints a tutor gives while the student practices (shaping).

---

## 2. The one picture you need: where the agent spends its time

**Point:** Describe a behavior by where the agent spends its time. Then the environment decides which behaviors are *possible*, and the reward decides which way is *up*.

- Any behavior (policy) can be summarized by how often the agent visits each situation.
- **The environment is the map.** It decides which "time budgets" are even possible. You can't spend all your time at the goal if it takes ten steps to get there.
- **The reward is a compass.** It points in a direction and says "more of this, less of that".
- The best behavior is the point on the map furthest in the compass direction.
- **The key distinction for the rest of the post:** a reward can point to the right place (a good *specification*) and still give no hint about which way to go from where the agent is now (a bad *learning signal*).

**Figure:** keep the interactive figure, but introduce it more gently (the triangle is "all the ways to split your time", the inner triangle is "the ones this world allows"). Or move it to the end as "for the curious".

**Parked:** visitation distribution definition, Bellman flow constraints, the polytope, the LP view, the aside on divergence objectives.

---

## 3. Sparse rewards: say *what*, not *how*

**Point:** A sparse reward only says whether you succeeded. That's honest and flexible, but it leaves the "how" entirely up to the agent and the environment.

- Example: +1 for reaching the goal, 0 otherwise. Or "tests pass", "puzzle solved".
- **Good:** you don't have to know how the task should be done. The environment fills in the details. This is why goal-reaching methods like it {{ cite(key="andrychowicz2017, eysenbach2021") }}.
- **Bad, part 1 (what you asked for):** every failure looks the same. "Failed honestly" and "cheated and got caught" both score zero {{ cite(key="knox2026") }}. The reward is silent on *how*, and the agent fills the silence with whatever is easiest.
- **Bad, part 2 (learning):** a beginner never succeeds, so it never gets any signal. It's like searching a flat desert for an oasis you can't see.
  - A perfect learner eventually stumbles off the plateau, but slowly {{ cite(key="mei2020, li2023") }}.
  - A nearsighted learner never does.

**Analogy:** a pass/fail exam with no feedback until you pass.

**Parked:** $J = d(G)/(1-\gamma)$, the level sets, gradient magnitudes, the 150-step number.

---

## 4. Dense rewards: say *how*

**Point:** A dense reward grades every step, which is useful but changes what "best" means. You get what you reward.

- Example: points for getting closer, penalties for unsafe moves.
- **Good:** it ranks behaviors, not just success vs. failure {{ cite(key="bowling2023") }}. It's also much easier to learn from, because there's a slope everywhere.
- **Bad:** it changes the answer. Reward the wrong thing and the agent optimizes the wrong thing. The classic example is the simulated bicycle that learned to ride in circles to collect "progress" reward {{ cite(key="randlov1998") }}, and reward hacking in general {{ cite(key="skalse2022") }}.
- **The subtle bit:** a "helpful" bonus might leave the answer alone in one environment and change it in another. You can't tell by looking at the reward alone; it depends on the world. This is how trial-and-error reward tuning goes wrong {{ cite(key="booth2023") }}.

**Analogy:** a rubric. Students learn faster, but they also learn to write to the rubric.

**Parked:** the "Dense" and "Dense (misspecified)" presets and their numbers; "a dense reward tilts the compass".

---

## 5. Shaping rewards: help learning, don't change the answer

**Point:** A shaping reward is a hint, not a goal. The surprising part is that a perfect learner can't even see it. It only helps learners that are nearsighted, which is all real ones.

- The standard recipe (potential-based shaping {{ cite(key="ng1999") }}): give each situation a "promise" score, and reward the agent for moving to more promising situations.
- **Why it can't change the answer:** the bonuses and penalties cancel out over any complete run, like elevation gain on a round trip. Every behavior gets the same total adjustment.
- **So how does it help?** Real learners only look a few steps ahead. Shaping tells them how promising the place they end up is, so they don't have to see all the way to the goal {{ cite(key="laud2003, wiewiora2003, cheng2021") }}.
- In the figure: with a perfect learner, shaping changes nothing at all; the paths are identical. With a nearsighted learner, the sparse reward alone gives *nothing*, and shaping solves it.

**Analogy:** a "you're getting warmer" game. It doesn't move the hidden object, it just makes it findable.

**Parked:** $F = \gamma\Phi(s') - \Phi(s)$, the telescoping derivation, the $H$-step objective with the $\Phi(s_H)$ term.

---

## 6. My hypothesis: shaping as stepping stones

**Point:** Shaping works by moving the agent step by step into a region where the real reward becomes visible. That suggests we may want a *series* of hints rather than one perfect one.

- A learner only sees what's near its current behavior. If the real reward is flat there, it's stuck.
- A good hint points the right way *from here*. Following it takes the agent somewhere new, where the next hint (or the real reward) takes over.
- **A partial hint can strand you, but closer.** In the figure, a hint that only knows about the halfway point leaves the agent stuck halfway. From halfway, though, the real reward is 10 to 40 times faster to learn from.
- **So: a series of hints**, each one handing off to the next. This is actually the original meaning of "shaping" in animal training, rewarding successive approximations, and how it first came into RL {{ cite(key="gullapalli1992, dorigo1994") }}. Hints that change over time can keep the "don't change the answer" guarantee {{ cite(key="devlin2012") }}.
- **Corollary: start closer, need fewer hints.** An agent that already behaves roughly right can find the real reward with a bit of random exploration.
  - Speculative, maybe cut: is this why pretrained language models can learn from simple pass/fail rewards?
- **The tension:** the "what" and "how" rewards should be independent of the world. A good hint has to *know* about the world. It's world-independent in what it preserves and world-dependent in what it provides.

**Analogy:** stepping stones across a river, or training wheels, then a hand on the back of the seat, then nothing.

**Parked:** the neighborhood $\mathcal{N}(\pi)$, the $\Phi = (0,5,0)$ experiment and the steps table, the "bands" of the polytope.

---

## 7. Putting it together

**Point:** Two kinds of reward answer "what should the agent do?". The third answers "how does *this* agent, starting *here*, get there?".

| | What it tells the agent | Does it change the best behavior? | How it affects learning |
|---|---|---|---|
| **Sparse** | Whether you succeeded | Picks the goal; the world fills in the how | Silent until you succeed |
| **Dense** | How well you're doing at every step | Yes, for better or worse | A slope everywhere, toward *its own* idea of best |
| **Shaping** | Which way is promising from here | No | Turns "can't see the goal" into "can see the next step" |

- The third question is about the learner as much as the task, which connects to "where do rewards come from?" {{ cite(key="singh2009") }}.

---

## 8. Open questions (keep short in the plain version)

- How much of "how the task gets done" comes from the reward, and how much from the world?
- Should "sparse" be measured relative to the world, not by counting nonzero rewards?
- Can a series of hints be *learned* (from experience, demonstrations, or a pretrained model) instead of hand-designed?

---

## Appendix / technical version

Everything marked "Parked" goes here, or stays in the [technical draft](@/blog/three-kinds-of-rewards/index.md): the visitation distribution, the polytope, the shaping derivation, the figure's presets and step counts.

<!-- Running-example idea for the plain version: a delivery robot that has to reach a door, either through a crowded lobby (short) or around the parking lot (long, safe).
     Sparse = "reach the door" (takes the lobby). Dense = add a penalty for bumping people (takes the parking lot).
     Shaping = "you're getting closer" hints that speed up whichever route is best without choosing between them.
     This is also the two-route example the technical figure is missing. -->
