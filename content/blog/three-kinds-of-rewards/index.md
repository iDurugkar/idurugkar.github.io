+++
title = "Sparse, Dense, and Shaping: Three Kinds of Rewards"
date = 2026-10-07
description = "A visitation-distribution view of the different roles reward plays in reinforcement learning"
draft = true
[taxonomies]
tags = ["reinforcement-learning", "reward-design"]
+++

<!-- DRAFT. Remove `draft = true` above to publish.
     Numbers quoted for the figure come from running polytope.js's own gradient ascent (lr = 1, start logits (-5, -5), gamma = 0.9);
     "converges" = reaches 95% of the optimal return under the reward being optimized. -->

## Introduction

**Reward design** is the problem of how to communicate a task of interest to an agent trained with reinforcement learning {{ cite(key="sutton2018") }}. It has held the field's attention for decades {{ cite(key="gullapalli1992, ng1999, silver2021reward, knox2023reward, knox2026") }}.

Reward design is hard partly because our learning algorithms are not ideal.
An ideal RL agent could take any reward function and learn the policy that maximizes it {{ cite(key="silver2021reward") }}.
A real algorithm that starts tabula rasa cannot explore the whole MDP {{ cite(key="puterman1994") }}. Sometimes exploring everywhere would be unsafe (robotics). Sometimes it would take impossibly long (the combinatorially large space of token sequences a language model could produce).
<!-- TODO: swap in your preferred "infeasible" example. -->
And an algorithm that learns slowly may get almost nothing from a reward it rarely or never experiences.

So we add a "shaping" reward {{ cite(key="ng1999, harutyunyan2015") }} to the "true" reward to speed up and assist learning {{ cite(key="booth2023, mataric1994") }}.
Potential-based reward shaping {{ cite(key="ng1999") }} is generally considered the principled way to do this, because it does not change the optimal policy.

Overly sparse rewards have a second problem: they may not communicate the behavior we want {{ cite(key="knox2026") }}. A reward that only says "success" or "failure" says nothing about which failures are acceptable. What we may want instead is a reward that ranks the agent's behaviors by how desirable they are {{ cite(key="bowling2023") }}.

I'm writing this post to work through the reward design problem from the perspective of my thesis {{ cite(key="durugkar2023estimation") }}.
The question is whether it helps to think about a reward through the distribution of state-action visitations (defined below) that are optimal under it. That view could tell us which policies are optimal. It might also let us compare rewards and judge which ones are easier to learn from.
Previous work has looked at some of these questions {{ cite(key="bowling2023, booth2023") }}. I'm hoping that separating the reward from the environment's dynamics will help me put them in context.

My claim is that "reward" covers three different jobs:

1. A **sparse** reward says *what* the task is and constrains very little about *how* to do it.
2. A **dense** reward also says *how*: it puts stronger preferences on the route the agent takes.
3. A **shaping** reward is not meant to change the solution at all. It is there to help the learning process.

The visitation distribution makes these differences precise. It also suggests a hypothesis about *how* shaping helps: shaping rewards move a policy whose visitation distribution is far from the optimal set, step by step, closer to it. At some point the true reward can take over.

## Setup: rewards and visitation distributions

For a policy $\pi$ in an MDP with discount $\gamma$ and start distribution $\mu_0$, the (normalized) discounted state-action visitation distribution is

$$
d^\pi(s, a) = (1 - \gamma) \sum_{t=0}^{\infty} \gamma^t \Pr(s_t = s, a_t = a \mid \pi, \mu_0).
$$

The RL objective is linear in this distribution:

$$
J(\pi) = \frac{1}{1-\gamma} \mathbb{E}_{(s,a) \sim d^\pi}\left[ r(s,a) \right] = \frac{1}{1-\gamma} \langle d^\pi, r \rangle.
$$

Not every distribution over state-action pairs can be achieved.
The achievable ones are exactly the nonnegative $d$ that satisfy the Bellman flow constraints

$$
\sum_{a} d(s, a) = (1-\gamma)\mu_0(s) + \gamma \sum_{s', a'} P(s \mid s', a') d(s', a') \quad \text{for all } s.
$$

These constraints carve out a convex polytope $\mathcal{D}$, which is the feasible set of the dual linear program for the MDP {{ cite(key="puterman1994, syed2008, nachum2020") }}.
<!-- related but distinct: the value-function polytope [Dadashi et al. 2019] lives in value space, not visitation space. -->
Its vertices are the visitation distributions of deterministic policies.

This picture separates two things the usual formulation tangles together:

- The **environment** (dynamics $P$ and start distribution $\mu_0$) decides the *shape* of $\mathcal{D}$: which behaviors are possible at all.
- The **reward** is a linear functional, a *direction* $r$, over the space of distributions. It decides which way is "up".

The set of optimal visitation distributions $\mathcal{D}^\star$ is where the polytope touches its highest level set in the direction $r$: a vertex, or a face if there are ties.
Solving an RL problem means getting from wherever the initial policy's $d^{\pi_0}$ sits to $\mathcal{D}^\star$. A learning algorithm does this by following some estimate of how $\langle d^\pi, r\rangle$ changes as it adjusts $\pi$.

The two halves of this picture can come apart.
A reward can be a perfectly good *specification* (it points to the right corner of the polytope) and still be a terrible *learning signal* (it is flat everywhere near where the agent currently is).
That gap is what the three kinds of reward below are about.

**An aside on non-linear objectives.** Rewards are not the only way to specify a task on $\mathcal{D}$. We can also ask the agent to match a target distribution by minimizing a divergence $D(d^\pi \Vert  d^\star)$, as in imitation {{ cite(key="ho2016") }}, state-marginal matching and exploration {{ cite(key="lee2019, hazan2019") }}, and goal-reaching {{ cite(key="durugkar2021, agarwal2023") }}. These objectives are not linear in $d^\pi$, so they are not "rewards" in the sense of this post {{ cite(key="zhang2020") }}. The local gradient of such an objective, though, plays exactly the role a dense reward does. I'll stick to linear objectives here.

### A running example

The figure below is the smallest MDP I could find where all three kinds of reward behave differently. It is a 3-state chain:

$$
s_0 \leftrightarrow s_1 \leftrightarrow s_2 \text{ (absorbing goal)}, \qquad \gamma = 0.9.
$$

The agent starts in $s_0$ and can move left or right; moving left from $s_0$ keeps it in $s_0$. A policy is just two numbers: $p = \Pr(\text{right} \mid s_0)$ and $q = \Pr(\text{right} \mid s_1)$. Rewards are on states, so we can draw $d^\pi$ over the three states, inside a triangle (the probability simplex).

The polytope $\mathcal{D}$ is the smaller triangle inside it, with three vertices:

| Deterministic policy | $d^\pi(s_0), d^\pi(s_1), d^\pi(s_2)$ |
|---|---|
| always left | $(1, 0, 0)$ |
| right at $s_0$ only (bounce between $s_0$ and $s_1$) | $(0.53, 0.47, 0)$ |
| always right | $(0.10, 0.09, 0.81)$ |

Even the best policy can't put all its mass on the goal: the first two steps are spent getting there.

The **left panel** shows visitation space, colored by $\langle d, r\rangle$. The **right panel** shows policy space $(p, q)$, colored by the objective the learner actually sees. The arrows show where one gradient step moves the policy, drawn in both spaces.
The learner is gradient ascent on a softmax (sigmoid) policy. It starts at $p = q \approx 0.007$, which is nearly "always left"; click the right panel to change the starting point.
The "Exact gradient" learner optimizes the full discounted return.
The "Short horizon" learner only sees the first $H$ steps of each rollout. It is a stand-in for any learner whose credit assignment is myopic: truncated rollouts, $n$-step returns with a bad bootstrap, limited exploration.

<!-- Interactive figure: 3-state chain s0 <-> s1 <-> s2 (absorbing goal), gamma = 0.9. Source: polytope.js in this folder. -->
<div id="reward-polytope"></div>
<script src="polytope.js"></script>

## Sparse rewards

A sparse reward is nonzero only on a small set of states: reaching the goal, solving the puzzle, passing the unit tests.
With $r = \mathbb{1}[s \in G]$ for a goal set $G$, the objective collapses to

$$
J(\pi) = \frac{d^\pi(G)}{1 - \gamma}.
$$

The reward only cares how much visitation mass lands on the goal.
It is indifferent to how the remaining $1 - d^\pi(G)$ is spread over the other states.
The level sets of $\langle d, r\rangle$ are huge: in the figure ("Sparse") they are the horizontal bands, parallel to the $s_0$–$s_1$ edge.
With discounting, the only thing a sparse reward says about *how* is "sooner is better", because getting to the goal sooner leaves more discounted mass there.
This is what I mean by *minimal constraints on how*.

The visitation view makes it clear who is doing the specifying.
Over the full simplex, ignoring dynamics, the maximizers of a sparse reward form a whole face ("all mass on $G$"), and most of it is unreachable.
The polytope is what turns that face into a specific behavior.
With a sparse reward, **the environment determines most of what the optimal behavior looks like**, and the reward only says which corner of $\mathcal{D}$ to aim for.
This is a feature when we don't know, or don't want to say, how the task should be done. Goal-conditioned RL and hindsight relabeling {{ cite(key="andrychowicz2017") }}, and specifying tasks through examples of success {{ cite(key="eysenbach2021") }}, all lean on it.

It becomes a bug in two ways.

**Specification.** Everything outside $G$ is equally bad. In {{ citet(key="knox2026") }}'s analysis, a binary success metric scores "failed honestly" and "cheated and got caught" identically, so the reward gives no incentive against misconduct.
The reward is silent on how, and the agent fills that silence with whatever the dynamics and its inductive biases make easy.

**Learning signal.** Near the start, $d^\pi(G) \approx 0$ for every nearby policy, so the objective is almost flat. In the figure the whole bottom edge of the polytope, from "always left" to "bounce", has exactly zero value.
With the exact gradient, the learner starting near "always left" sees gradients of about $4 \times 10^{-3}$. It takes about 150 steps to reach 95% of the optimal return, nearly all of them spent creeping off the plateau. Softmax policy gradient does converge on such problems, but it can take exponentially long {{ cite(key="agarwal2021, mei2020, li2023") }}.
Switch to the short-horizon learner with $H = 2$ and it gets worse: the goal is two steps away, so the learner never sees a nonzero reward, and the gradient is zero everywhere. The sparse reward still specifies the right answer perfectly, but this learner cannot use it.

## Dense rewards

A dense reward is informative almost everywhere, and it is still *the objective*. Changing it changes which $d^\pi$ is optimal.
Geometrically it tilts the direction $r$ away from a coordinate axis. That breaks the ties a sparse reward leaves among non-goal states, and with them the indifference to routes.
This is what I mean by *stronger constraints on how*: a dense reward ranks the many ways of doing (or failing to do) the task, not just success against failure {{ cite(key="bowling2023") }}.
Which rankings over behaviors a Markov reward can express at all is itself an interesting question {{ cite(key="abel2021, bowling2023") }}.

The figure has two dense rewards:

- **"Dense": $r = (0, 0.5, 1)$.** This rewards progress toward the goal. In this chain the optimum is still "always right", so it agrees with the sparse reward about the answer. It disagrees about everything else: the bounce policy is now better than standing still. The landscape near the start has a slope, gradients are about 10× larger, and the exact learner converges in about 40 steps instead of 150.
- **"Dense (misspecified)": $r = (0, 1, 0.3)$.** This rewards the intermediate state more than the goal. Now the optimum *moves*: the bounce policy, which never reaches the goal, gets return $4.7$ against $3.3$ for "always right". The learner happily converges there in about 25 steps. In visitation terms, the dense reward rotated $r$ far enough that a different vertex of $\mathcal{D}$ became the top. This is the cartoon version of the bicycle that learned to ride in circles {{ cite(key="randlov1998") }}, and of reward hacking more generally {{ cite(key="skalse2022") }}: the proxy's optimum and the intended optimum are different points on the polytope.

The "Dense" example points to a nuance I think matters.
The $0.5$ on $s_1$ helped learning and didn't change the optimum. It *behaved* like a shaping reward, but only because of this MDP's dynamics.
Put the same state reward in a chain where you can loop through $s_1$ indefinitely and it could easily change the answer.
Whether a non-potential-based reward term changes the optimal set is a joint property of the reward and the polytope.
Potential-based shaping is special because it is guaranteed not to, for *every* set of dynamics {{ cite(key="ng1999") }}.
So the line between "dense" and "shaping" can't be drawn by looking at the reward alone, unless the shaping is potential-based.
This is also how trial-and-error reward design goes wrong: a designer tunes "helpful" dense terms against one learner in one environment, and they quietly change what is optimal {{ cite(key="booth2023, knox2023reward") }}.

Dense rewards also only help where they are informative *within the learner's reach*.
Try "Dense" with $H = 2$: the learner quickly learns to step right from $s_0$, because it sees the $0.5$. But it never learns to step right from $s_1$, because the goal reward is still beyond its horizon. It ends up at the bounce vertex.

## Shaping rewards

A shaping reward is added to help learning *without* changing the set of optimal policies.
The standard construction is potential-based {{ cite(key="ng1999") }}:

$$
F(s, s') = \gamma \Phi(s') - \Phi(s)
$$

for some potential function $\Phi$ over states.

In visitation space this is easy to see. Applying the flow constraints, the shaping term telescopes:

$$
\langle d^\pi, F \rangle = -(1 - \gamma) \mathbb{E}_{s \sim \mu_0}\left[\Phi(s)\right] \quad \text{for every } \pi.
$$

That is, **a potential-based shaping reward is constant over the entire polytope**. It adds the same number to every achievable $d^\pi$. Restricted to $\mathcal{D}$, it points in no direction at all: it is orthogonal to every direction you can move within the polytope. So it doesn't move $\mathcal{D}^\star$, and it doesn't even change the gradient of $J$.
The figure shows this directly. With the exact-gradient learner, "Sparse" and "Sparse + shaping" ($\Phi = (0, 5, 10)$) produce *identical* trajectories: same 150 steps, same path. The left panel doesn't bother drawing the shaping term, because there is nothing to draw.

So if shaping is invisible to the objective, how does it ever help?
It helps learners that **don't** optimize the exact objective, which is every practical learner.
Take the short-horizon learner. Its shaped $H$-step objective telescopes too, but now the telescoping leaves a residue:

$$
J_H^\Phi(\pi) = \mathbb{E}\left[\sum_{t=0}^{H-1} \gamma^t r(s_t) \right] + \gamma^H \mathbb{E}\left[\Phi(s_H)\right] - \mathbb{E}_{\mu_0}\left[\Phi(s_0)\right].
$$

The potential acts as a **terminal value estimate**. It tells a learner that can only see $H$ steps ahead how good the state it ends up in is.
This is the same thing as initializing the value function with $\Phi$ {{ cite(key="wiewiora2003") }}. It is why shaping reduces the effective reward horizon {{ cite(key="laud2003") }}, and why a good heuristic can shorten the horizon an RL algorithm has to reason over {{ cite(key="cheng2021, gupta2022") }}.
If $\Phi = V^\star$, even a one-step-greedy learner is exact.

In the figure, the sparse reward with $H = 2$ gives zero gradient everywhere. Add $\Phi = (0, 5, 10)$ and the same learner converges in about 80 steps. It's actually faster than the exact learner without shaping, because $\Phi$ gives it a steep slope right at the start.
The trajectory is worth watching. The policy first slides along the bottom edge of the polytope toward the bounce vertex ($p$ increases while $q$ stays put), then turns and climbs toward the goal vertex.
The potential first pulls the agent's visitation mass onto $s_1$, and only once the agent is spending time in $s_1$ does the next step toward $s_2$ become worth learning.

## How shaping helps: a hypothesis

That trajectory is the picture I have in mind for shaping in general.

Here is the claim, stated loosely.
A practical learner at policy $\pi$ only "sees" a neighborhood $\mathcal{N}(\pi) \subset \mathcal{D}$ of visitation distributions around $d^\pi$. The neighborhood is limited by its horizon, its exploration noise, and how many samples it has.
It can only improve if $\langle d, r\rangle$ varies noticeably, relative to the noise, inside $\mathcal{N}(\pi)$.
With a sparse reward and $d^\pi$ far from $\mathcal{D}^\star$, it doesn't.
A shaping reward is useful *at* $\pi$ if it supplies a direction inside $\mathcal{N}(\pi)$ that points toward $\mathcal{D}^\star$.
Following it moves $d^\pi$ to somewhere new, with a new neighborhood, and the process repeats.
**Shaping doesn't change where we're going. It moves the agent, region by region, from where it is to somewhere the true reward can be seen.**

Three things follow, and the figure can illustrate each of them.

**1. A potential only has to be right locally, and it can strand you if it's not right farther along.**
Ng et al.'s invariance is a statement about the exact objective. For a myopic learner, a shaping reward *can* change where learning stops.
Set $\Phi = (0, 5, 0)$ in the figure's editor (a potential that knows $s_1$ is progress but has no opinion about the goal) and run the $H = 2$ learner.
It moves off "always left" and then stalls at $p = 0.5, q \approx 0$, with $d \approx (0.68, 0.30, 0.02)$.
<!-- why p = 0.5: with H = 2 the learner maximizes Pr(s_2 = s1) = (1 - p) p. -->
This potential is good near the start and useless after that.

**2. But stranding closer is still progress.**
From where $\Phi = (0, 5, 0)$ leaves the agent, the *unshaped* sparse reward is much easier to learn from.
<!-- numbers: steps to 95% of optimal return on the sparse reward, starting near "always left" vs. at the stalled point (p = 0.5, q = 0.007) reached after 100 steps of the H = 2 learner with Phi = (0, 5, 0). -->
To reproduce this in the figure, switch back to "Sparse", click near $(p, q) = (0.5, 0)$ in the right panel, and compare against the default start.

| Learner on the sparse reward | From "always left" | From where $\Phi = (0,5,0)$ stalled |
|---|---|---|
| $H = 3$ | ~14,000 steps | ~340 steps |
| $H = 5$ | ~2,700 steps | ~90 steps |
| exact | ~150 steps | ~10 steps |

The partial potential did its job. It moved $d^\pi$ into the region where the true reward has a slope.

**3. So maybe what we want is a *sequence* of shaping rewards.**
If any one potential is only informative over part of the polytope, we could use a series $\Phi_1, \Phi_2, \ldots$, each guiding the agent from a band of $\mathcal{D}$ farther from $\mathcal{D}^\star$ into a band closer to it. The true reward handles the last stretch.
The more information about the optimal behavior a potential carries (the closer it is to $V^\star$), the larger the region it works over. But a potential that good is about as hard to get as solving the problem.
This is, amusingly, closer to the original meaning of "shaping": the animal-training practice of rewarding *successive approximations* of a target behavior, which is how it first entered RL {{ cite(key="gullapalli1992, dorigo1994") }}.
Dynamic potential-based shaping {{ cite(key="devlin2012") }} shows that a time-varying potential can keep the invariance guarantee, so a sequence like this doesn't have to give up the "doesn't change the answer" property.
<!-- TODO: is there a cleaner way to state the "bands"? e.g. level sets of distance-to-D* under some divergence, with Phi_k informative on band k. -->

**A corollary: the closer you start, the less shaping you need.**
Starting from $p = q = 0.5$ instead of near "always left", the exact learner solves the sparse problem in about 4 steps instead of 150.
If the initial policy's visitation distribution is already near $\mathcal{D}^\star$, a bit of noisy exploration (a noisy perturbation of $d^\pi$) is enough to find the true reward's slope, and there is little left for shaping to do.
<!-- TODO (speculative, maybe cut): this may be part of why RL on pretrained language models works with sparse, binary, "verifiable" rewards. Pretraining puts d^{pi_0} close enough to the optimal set that the sparse signal is visible. It is also why the *specification* problem with those rewards [Knox et al. 2026] matters more than the learning problem. -->

There is a tension in this picture, and I don't think it's an accident.
The *specifying* rewards (sparse and dense) are the ones we want to be meaningful independent of the dynamics: they say what we want, wherever the agent is.
The *shaping* reward is useful exactly to the extent that it encodes knowledge about the dynamics: where the agent is, what's reachable from there, and which way is closer to $\mathcal{D}^\star$.
Potential-based shaping is dynamics-independent in what it *preserves*, and has to be dynamics-dependent in what it *provides*.

## Putting it together

| | Effect on the objective over $\mathcal{D}$ | Effect on $\mathcal{D}^\star$ | Effect on learning |
|---|---|---|---|
| **Sparse** | Depends only on $d^\pi(G)$; indifferent elsewhere | The environment determines most of it; the reward picks the corner | Flat far from $\mathcal{D}^\star$; can be invisible to a myopic learner |
| **Dense** | Tilts the direction to rank routes and failures | Can move it, intentionally or not (misspecification) | Slope everywhere, toward *its own* optimum |
| **Shaping** (potential-based) | Adds a constant over the whole polytope | Unchanged, for any dynamics | Changes only the learner's surrogate objective; helps by moving $d^\pi$ toward where the true reward is visible |

Another way to say this: the first two kinds of reward answer "what should the agent do?", and the third answers "how should *this* agent, starting *here*, get there?".
That second question is about the agent as much as the task, which is close to the "optimal reward" framing of {{ citet(key="singh2009") }}: the best reward to give a bounded agent is often not the one that defines the task.

### Open questions

<!-- These are your original Q1-Q4, rephrased with my tentative answers. Edit or cut freely. -->

- **Is the optimal set a subset of what the reward allows on its own?** Not literally. The reward-alone maximizers (e.g. "all mass on $G$") usually aren't achievable. The optimal set is where $\mathcal{D}$ touches the highest level set it can reach. A better question might be how much of the "how" in $\mathcal{D}^\star$ comes from $r$ and how much from $P$.
- **Is a reward "sparse" because it leaves a large set of behaviors tied, so that the dynamics do most of the narrowing?** I think so, and that suggests measuring sparseness relative to the dynamics rather than by counting nonzero entries.
- **What should we actually want from a reward?** For specification: the right $\mathcal{D}^\star$. For learning: a guidance field over $\mathcal{D}$ that is noise-free and steep from wherever the agent starts. These are different requirements, and the second one depends on the learner and the starting point.
- **Do we need a series of shaping rewards**, each one guiding from farther away? And can such a series be learned (from the agent's own experience, from demonstrations, or from a pretrained model) instead of hand-designed?

<!-- TODO for the example: the 3-state chain has only one route to the goal, so "constraints on how" is mostly about speed. A better example might have two routes (e.g. a short path past a hazard and a long safe one). Then the sparse reward prefers the short route, a dense hazard penalty flips it, and shaping speeds up whichever route is optimal without choosing between them. The polytope becomes 3D, but could be shown as a projection onto (d(route A), d(route B)). -->
