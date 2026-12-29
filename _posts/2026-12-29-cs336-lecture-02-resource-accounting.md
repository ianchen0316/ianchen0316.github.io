---
title: "CS336 Lecture 2 · Resource Accounting"
date: 2026-12-29 00:02:00 +0800
categories: ['Large Language Models']
tags: ['CS336']
section: study
study_domain: Large Language Models
note_type: Course note
description: "Estimate training memory and FLOPs, then use the roofline model to explain why decoding slows down."
math: true
mermaid: true
---

**Stanford CS336 · Language Modeling from Scratch**  
[1. Overview and Tokenization]({% post_url 2026-12-29-cs336-lecture-01-tokenization %}) · **2. Resource Accounting** · [3. Architectures and Hyperparameters]({% post_url 2026-12-29-cs336-lecture-03-architectures-and-hyperparameters %})

A model's weights fit in GPU memory. Will training fit? How fast will it generate the next token? These questions require three separate estimates of memory capacity, arithmetic work and data movement.

## Read the tensor shapes first

Let B denote batch size, S sequence length, H head count and D the width of one head. A tensor with shape `[B, S, H, D]` contains B × S × H × D elements. At `[2, 2048, 32, 128]` that is 16,777,216 elements, or **32 MiB** in BF16.

```python
from einops import rearrange

# Separate heads, then put sequence positions next to head features.
q = rearrange(x, "b s (h d) -> b h s d", h=32)
scores = q @ q.transpose(-2, -1)  # illustrative self-similarity
```

The result has shape `[2, 32, 2048, 2048]`. Materializing it in BF16 costs 512 MiB. Doubling S doubles the input size and quadruples the score size. Real attention uses separate query and key projections. Tiled implementations can avoid storing the entire score matrix.

## Precision and the training budget

| Format | Bytes | Exponent / fraction bits | Practical consequence |
|---|---|---|---|
| FP32 | 4 | 8 / 23 | Useful for sensitive accumulations |
| FP16 | 2 | 5 / 10 | Small gradients can underflow |
| BF16 | 2 | 8 / 7 | Broad range with coarser spacing |
| FP8 E4M3 | 1 | 4 / 3 | More precision than E5M2 |
| FP8 E5M2 | 1 | 5 / 2 | Wider range than E4M3 |

Mixed precision lets matrix products use lower precision while selected reductions and optimizer updates retain higher precision. FP16 loss scaling moves small gradients into a representable range before backpropagation. Unscale them before clipping and updating.

For one possible AdamW setup, count 2 bytes for each BF16 weight, 2 for its gradient, 4 for a master weight and 8 for two FP32 moments. That totals **16 bytes per parameter**. A 7B model takes 14 GB for BF16 weights and about 112 GB for this training state, before activations and temporary buffers. Implementations vary. Checkpointing saves activation memory by recomputing part of the forward pass.

## Why decoding can be slow

Multiplying an m × k matrix by a k × n matrix costs about 2mkn FLOPs, counting a multiply and an addition separately. For a dense model with N active matrix parameters and T training tokens, a rough estimate is 2NT for the forward pass and another 4NT for the two backward products. The **6NT** shortcut leaves out costs such as long-context attention.

Consider a 4096 × 4096 BF16 weight matrix. Reading it once moves 32 MiB. One token requires about 33.6 million FLOPs, or **1 FLOP per byte** counting only weight traffic. Reusing those weights across 128 tokens raises that idealized ratio to 128. Activation and cache traffic lower the actual intensity.

The roofline bound is the smaller of peak compute throughput and memory bandwidth multiplied by arithmetic intensity. A hypothetical GPU with 200 TFLOP/s and 2 TB/s reaches the crossover at 100 FLOPs per byte. The single-token case can reach at most 2 TFLOP/s under these assumptions.

Training and prompt prefill can combine many positions into one matrix multiplication. During decoding, each sequence supplies only one new position per step. Batching independent requests increases reuse, while longer histories increase KV-cache traffic. That is why I measure prompt throughput and time per generated token separately.

[Stanford CS336 course materials](https://cs336.stanford.edu/)
