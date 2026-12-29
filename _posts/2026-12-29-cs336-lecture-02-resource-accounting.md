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
[12. Evaluation]({% post_url 2026-12-29-cs336-lecture-12-evaluation %}) · [13. Data I — Sources and Datasets]({% post_url 2026-12-29-cs336-lecture-13-data-sources %}) · [14. Data II — Filtering, Deduplication and Mixing]({% post_url 2026-12-29-cs336-lecture-14-data-processing %})

A model's weights fit in GPU memory. Will training fit? How fast will it generate the next token? These questions require three separate estimates of memory capacity, arithmetic work and data movement.

## 1. Four quantities to keep separate

| Quantity | Unit | Question |
|---|---|---|
| Live storage | Bytes | Does the workload fit? |
| Arithmetic work | FLOPs | How many operations are required? |
| Memory traffic | Bytes transferred | How often must data move between memory and compute units? |
| Throughput | FLOP/s or tokens/s | How much work finishes per second? |

A 32 MiB matrix occupies 32 MiB whether we read it once or a hundred times. If every read comes from device memory, the latter transfers 3,200 MiB. That distinction is essential for understanding why a model can fit comfortably on a GPU and still decode slowly.

### 1.1 Read the tensor shapes first

Let B denote batch size, S sequence length, H head count and D the width of one head. A tensor with shape `[B, S, H, D]` contains B × S × H × D elements. At `[2, 2048, 32, 128]` that is 16,777,216 elements, or **32 MiB** in BF16.

```python
# Shape-only example using the meta device.
import torch
from einops import rearrange
x = torch.empty((2, 2048, 4096), device="meta", dtype=torch.bfloat16)
q = rearrange(x, "b s (h d) -> b h s d", h=32)
scores = q @ q.transpose(-2, -1)  # illustrative self-similarity
```

The result has shape `[2, 32, 2048, 2048]`. Materializing it in BF16 costs 512 MiB. Doubling S doubles the input size and quadruples the score size. Real attention uses separate query and key projections. Tiled implementations can avoid storing the entire score matrix.

### 1.2 Storage, views and layout

A dense tensor has a storage buffer, a shape, an offset and strides. A stride tells us how far to move in storage when a logical index increases by one. A contiguous 3 × 4 matrix has strides (4, 1). Its transpose has strides (1, 4) and can reuse the same storage.

```python
import torch

x = torch.arange(12, dtype=torch.float32).reshape(3, 4)
y = x.T
assert y.stride() == (1, 4)
assert y[2, 1].item() == x[1, 2].item() == 6
assert y.data_ptr() == x.data_ptr()
z = y.contiguous()
assert z.data_ptr() != x.data_ptr()
assert z.numel() * z.element_size() == 48
```

Adding up the logical sizes of x and y would count the same buffer twice. Calling contiguous on this transpose creates another allocation. A reshape can silently make a copy when the requested layout cannot be expressed by changing strides.

### 1.3 Use named dimensions to check a contraction

For attention scores, let i index queries, j index keys and d index features. In the equation below, d appears in both inputs and disappears from the output. That means multiply corresponding features and sum over d. The two position axes remain separate.

```python
import torch
from einops import rearrange, reduce

q, k = torch.randn(2, 5, 12), torch.randn(2, 5, 12)
q = rearrange(q, "b i (h d) -> b h i d", h=3)
k = rearrange(k, "b j (h d) -> b h j d", h=3)
scores = torch.einsum("bhid,bhjd->bhij", q, k)
assert scores.shape == (2, 3, 5, 5)
torch.testing.assert_close(scores, q @ k.transpose(-2, -1))
per_head = reduce(scores, "b h i j -> h", "mean")
assert per_head.shape == (3,)
```

Reducing over the key axis before softmax would erase the alternatives each query needs to compare. Writing down the output axes first makes this kind of error easier to spot.

## 2. Precision and the training budget

### 2.1 Range and rounding

| Format | Bytes | Exponent / fraction bits | Practical consequence |
|---|---|---|---|
| FP32 | 4 | 8 / 23 | Useful for sensitive accumulations |
| FP16 | 2 | 5 / 10 | Small gradients can underflow |
| BF16 | 2 | 8 / 7 | Broad range with coarser spacing |
| FP8 E4M3 | 1 | 4 / 3 | More precision than E5M2 |
| FP8 E5M2 | 1 | 5 / 2 | Wider range than E4M3 |

Mixed precision lets matrix products use lower precision while selected reductions and optimizer updates retain higher precision. FP16 loss scaling moves small gradients into a representable range before backpropagation. Unscale them before clipping and updating.

Near 1, adjacent normal BF16 values are spaced by 2⁻⁷, about 0.0078125. Adding 0.001 to a weight of 1 and rounding immediately to BF16 can leave the stored value unchanged. A higher-precision master weight can accumulate small updates until they affect the rounded copy. This is a precision problem. A gradient that is too small to represent at all is a range problem.

### 2.2 Why optimizers allocate memory

Plain SGD applies a scaled gradient. AdaGrad adds a running sum of squared gradients for each parameter. With an initial accumulator of zero,

$$
a_t=a_{t-1}+g_t^2,\qquad
w_{t+1}=w_t-\eta\frac{g_t}{\sqrt{a_t}+\epsilon}.
$$

For gradients 3 and 4, the accumulator becomes 9 and then 25. Ignoring epsilon, the two update magnitudes are 1 and 0.8 times the learning rate. The accumulator survives between steps. Adam uses two moving averages, one for the gradient and one for its square. AdamW also applies decoupled weight decay.

### 2.3 A memory ledger

For one possible AdamW setup, count 2 bytes for each BF16 weight, 2 for its gradient, 4 for a master weight and 8 for two FP32 moments. That totals **16 bytes per parameter**. A 7B model takes 14 GB for BF16 weights and about 112 GB for this training state, before activations and temporary buffers. Implementations vary. Checkpointing saves activation memory by recomputing part of the forward pass.

| Component | Lifetime | 7B example, decimal GB |
|---|---|---:|
| BF16 parameters | Entire run | 14 |
| BF16 gradients | Backward through update | 14 |
| FP32 master weights | Entire run | 28 |
| Two FP32 moments | After initialization | 56 |
| Saved intermediate tensors | Forward until used in backward | Shape-dependent |

A first-step memory failure can occur when an optimizer lazily creates moment tensors. A failure that appears only for long sequences points toward activations or temporary buffers. Measure at the end of forward, backward and optimizer step to separate these cases.

## 3. Counting forward and backward work

### 3.1 Derive the matrix multiplication cost

For X of shape m × k and W of shape k × n, each of the mn outputs uses k multiplications and k − 1 additions. The exact elementary count is mn(2k − 1). Performance accounting typically charges two operations per multiply-accumulate.

Let G be the gradient of the scalar loss with respect to Y = XW. Each input feature contributes to every output feature, so its gradient sums over the n output columns. Each weight contributes at every input row, so its gradient sums over m.

$$
\frac{\partial\mathcal L}{\partial X}=GW^\top,\qquad
\frac{\partial\mathcal L}{\partial W}=X^\top G.
$$

| Product | Output shape | Approximate FLOPs |
|---|---|---:|
| XW | m × n | 2mkn |
| G times transposed W | m × k | 2mkn |
| Transposed X times G | k × n | 2mkn |

The backward pass costs approximately twice the forward pass when both gradients are needed. Freezing W removes its gradient product. The input gradient can still be necessary to reach trainable layers earlier in the network.

### 3.2 From one layer to a run

Multiplying an m × k matrix by a k × n matrix costs about 2mkn FLOPs, counting a multiply and an addition separately. For a dense model with N active matrix parameters and T training tokens, a rough estimate is 2NT for the forward pass and another 4NT for the two backward products. The **6NT** shortcut leaves out costs such as long-context attention.

For 1B dense parameters and 20B training tokens, this gives 1.2 × 10²⁰ FLOPs. At a sustained 100 TFLOP/s, that is 1.2 million seconds, about 13.9 days. Using the GPU's advertised maximum in this division gives an optimistic lower bound under the model. Checkpoint writes, communication and data stalls add wall time.

## 4. Arithmetic intensity and the roofline

### 4.1 Derive the bound

Let F be operations, D bytes moved, P peak FLOP/s and W bandwidth in bytes/s. Even with perfect overlap, elapsed time must cover both the arithmetic and the transfers.

$$
t\geq\max(F/P,D/W),\qquad F/t\leq\min(P,W\cdot F/D).
$$

The ratio F/D is arithmetic intensity. The two bounds meet at P/W. Below that point, cutting memory traffic can raise the ceiling. Above it, faster arithmetic can raise the ceiling. Neither bound guarantees that a real kernel reaches it.

| Operation | Idealized traffic at two bytes per element | Intensity |
|---|---|---|
| Elementwise addition of two vectors | Read two, write one | 1/6 FLOP per byte |
| Dot product of length k | Read 4k bytes, write one scalar | About 1/2 FLOP per byte |
| Square n × n matrix product | Read two matrices, write one | About n/3 FLOPs per byte |

These are optimistic traffic counts for the specified memory boundary. Matrix multiplication benefits because a loaded value participates in many output products.

### 4.2 Why decoding can be slow

Consider a 4096 × 4096 BF16 weight matrix. Reading it once moves 32 MiB. One token requires about 33.6 million FLOPs, or **1 FLOP per byte** counting only weight traffic. Reusing those weights across 128 tokens raises that idealized ratio to 128. Activation and cache traffic lower the actual intensity.

The roofline bound is the smaller of peak compute throughput and memory bandwidth multiplied by arithmetic intensity. A hypothetical GPU with 200 TFLOP/s and 2 TB/s reaches the crossover at 100 FLOPs per byte. The single-token case can reach at most 2 TFLOP/s under these assumptions.

Training and prompt prefill can combine many positions into one matrix multiplication. During decoding, each sequence supplies only one new position per step. Batching independent requests increases reuse, while longer histories increase KV-cache traffic. That is why I measure prompt throughput and time per generated token separately.

### 4.3 Include input and output traffic

With m rows and a square projection of width d, one read of each input and one output write cost 2(d² + 2md) bytes in BF16. The intensity becomes md/(d + 2m). At m = 128 and d = 4096, this is about 120.5 FLOPs per byte. At m = 1, the estimate stays close to one. This is why the weight-only approximation works best for very small batches.

## 5. Fit a training step into memory

### 5.1 Gradient accumulation

Suppose a batch of 64 sequences exceeds memory but eight fit. Run eight microbatches, accumulate their gradients and update once. For a token-averaged objective, unequal numbers of valid labels require weighting by token count. Averaging eight means equally gives a short sequence too much influence.

```python
import torch.nn.functional as F

def accumulated_step(model, optimizer, batches):
    # Each pair contains input IDs and already shifted labels.
    batches = list(batches)
    count = sum((y != -100).sum().item() for _, y in batches)
    if count == 0:
        raise ValueError("No supervised tokens")
    optimizer.zero_grad(set_to_none=True)
    for x, y in batches:
        logits = model(x)  # [batch, sequence, vocabulary]
        total = F.cross_entropy(
            logits.flatten(0, 1), y.flatten(),
            ignore_index=-100, reduction="sum")
        (total / count).backward()
    optimizer.step()
```

Calling backward after each forward releases that microbatch's graph. Waiting until the end to backpropagate through a list of losses retains all the graphs. Clip gradients once after accumulation if the goal is to clip the effective batch gradient.

### 5.2 Activation checkpointing

For a chain of 16 equal blocks, keep the input to each group of four blocks. During backward, replay a group to recover its intermediate values, use them to compute gradients and discard them. In a simplified model with one equal-size saved state per block, the live state count scales like 16/4 boundary states plus roughly four local states. Real peaks depend on what each operation saves. Replaying stochastic layers also requires consistent random state.

### 5.3 Validate a performance estimate

Warm up the workload, clear peak memory statistics, synchronize the GPU before starting the timer and synchronize again after the measured steps. GPU operations are asynchronous. A CPU timer around a kernel launch alone can measure how quickly work was queued. Report shapes, dtype, device, valid tokens per second and peak allocated bytes alongside the estimate.

## 6. Exercises and worked answers

**How much does a longer context cost?** At fixed batch size, doubling sequence length doubles residual activation storage and quadruples an explicit attention score tensor. Holding the total token count fixed by halving the batch leaves residual storage unchanged and doubles the score storage.

**Why might accumulation fail to solve an out-of-memory error?** The 112 GB example already exceeds an 80 GB device before adding activations. Splitting the batch cannot shrink the persistent optimizer states. Sharding, changing state precision or training a smaller subset of parameters addresses that part of the budget.

**How busy is the GPU?** A 1B dense model processing 10,000 training tokens/s delivers an estimated 60 TFLOP/s of model work. Relative to a 200 TFLOP/s peak at the same precision, model FLOPs utilization is about 30%. This ratio alone cannot identify the bottleneck.

## Course materials

[Lecture 2 teaching code](https://github.com/stanford-cs336/lectures/blob/main/lecture_02.py) · [Course schedule](https://cs336.stanford.edu/)
