+++
title = "Considerating state visitations when designing rewards"
date = 2026-12-27
description = "Some thoughts on reward design from the perspective of visitation distributions"
draft = true
[taxonomies]
tags = ["reinforcement-learning", "reward-design"]
[extra]
bibliography = "../three-kinds-of-rewards/refs.bib"
+++

<!-- What do I want to convey with this blog post? -->

As a researcher focused on reinforcement learning (RL), one of the important challenges that comes up when training an agent for a new problem is of how to design the environment so that we can train the agent with RL.
The most common paradigm for RL environments is to set it up as a Markov decision process, where an agent can observe the full state of the environment, take an action that causes the environment to transition to a new state, and also receive a scalar reward signal[^1]. 

The most challenging part of designing such an environment is generally coming up with the appropriate [reward function](https://arxiv.org/abs/2104.13906).
There are two reasons for why this task is challenging:
1) [It is hard](https://proceedings.neurips.cc/paper_files/paper/2021/hash/4079016d940210b4ae9ae7d41c4a2065-Abstract.html) to enumerate and consider all possible policies and their corresponding visitation distributions[^2], rank them relative to each other, and design a scalar reward that will convey that relative ranking to the learning algorithm.
2) The learning algorithm isn't perfect. Even though we have some great algorithms to optimize agent policies in the field, these algorithms generally make various tradeoffs to account for the learning setup and the environment itself. One of the major tradeoffs is that waiting for an agent to visit every possible state-action pair to give a strightforward and sparse reward at the most valuable state (where the problem is solved, for example) could be prohibitively expensive in sample complexity or impossible for vaious reasons[^3].

[^1]: Additional details for such a setup include the starting state distribution and the discount rate that the agent should incorporate to downweight future rewards when compared to immediate ones.
[^2]: The distribution of states or state-action pairs that the agent will visit when executing a particular policy
[^3]: like the initial policy not exploring effectively, balancing optimizing an exploration policy versus the exploitation policy, or simply because the environment is too complex.