---
title: "CS336 Lecture 3 · Architectures and Hyperparameters"
date: 2026-12-29 00:01:00 +0800
categories: ['Large Language Models']
tags: ['CS336']
section: study
study_domain: Large Language Models
note_type: Course note
description: "Trace a decoder block and calculate how sharing key and value heads changes parameter counts and cache size."
math: true
mermaid: true
---

**Stanford CS336 · Language Modeling from Scratch**  
[1. Overview and Tokenization]({% post_url 2026-12-29-cs336-lecture-01-tokenization %}) · [2. Resource Accounting]({% post_url 2026-12-29-cs336-lecture-02-resource-accounting %}) · **3. Architectures and Hyperparameters**

## 0. Learning map

```mermaid
graph TD
 A[Decoder-only Transformer] --> B[Residual stream and normalization]
 A --> C[Feed-forward network]
 A --> D[Attention and position]
 B --> E[Training stability]
 C --> F[Parameter and compute budget]
 D --> G[KV cache and context length]
 E --> H[Hyperparameter selection]
 F --> H
 G --> H
```

The central question is how to design a language model that learns effectively, trains stably and runs efficiently. Architecture choices affect both statistical performance and hardware costs.

## 1. Transformer architecture

During training, every position predicts the next token under a causal mask. During inference, prefill processes the prompt in parallel and stores keys and values. Each decoding step then adds one position per sequence and attends to the cached history.

A decoder-only language model maps token IDs to embeddings, applies a stack of causal Transformer blocks, and projects final hidden states to vocabulary logits. Training predicts the next token; inference repeatedly samples or selects the next token.

Let B be batch size, T sequence length, d model width, L number of layers, V vocabulary size, h number of query heads, and d_h head dimension (usually d/h). Hidden states have shape (B,T,d).

A standard modern serial pre-normalized block is:

$$u=x+\mathrm{Attention}(\mathrm{Norm}(x)),\qquad y=u+\mathrm{FFN}(\mathrm{Norm}(u)).$$

The residual stream carries information across layers. Attention mixes information across token positions, whereas the FFN transforms features independently at each position. Causal masking prevents a token from attending to future tokens.

## 2. Residual connections and normalization

### 2.1 Pre-Norm vs Post-Norm

Post-Norm: $y=\mathrm{Norm}(x+F(x))$. Pre-Norm: $y=x+F(\mathrm{Norm}(x))$.

Pre-Norm provides an identity path for gradients, making deep networks easier to optimize. This does not guarantee stable training; initialization, learning rate and residual magnitudes still matter.

### 2.2 LayerNorm vs RMSNorm

$$\mathrm{LayerNorm}(x)=\gamma\odot\frac{x-\mu}{\sqrt{\sigma^2+\epsilon}}+\beta$$

$$\mathrm{RMSNorm}(x)=\gamma\odot\frac{x}{\sqrt{d^{-1}\sum_i x_i^2+\epsilon}}$$

LayerNorm centers and rescales features; RMSNorm rescales without subtracting the mean. RMSNorm typically has fewer operations and is widely used in modern LLMs. Neither normally mixes information across token positions.

## 3. Feed-forward networks and gating

A conventional FFN expands model width to intermediate width m and projects back:

$$\mathrm{FFN}(x)=W_2\phi(W_1x).$$

Ignoring biases, it has 2dm parameters. A SwiGLU FFN uses two input projections and one output projection:

$$\mathrm{SwiGLU}(x)=W_d[\mathrm{SiLU}(W_gx)\odot W_ux],\qquad \mathrm{SiLU}(z)=z\sigma(z).$$

It has 3dm parameters. Gating lets the model modulate features through an input-dependent multiplicative interaction. To match the parameter count of a conventional FFN with m=4d, use a gated width of approximately 8d/3 (often rounded for hardware alignment).

## 4. Attention and position

### 4.1 Scaled dot-product attention

$$\mathrm{Attention}(Q,K,V)=\mathrm{softmax}(QK^\top/\sqrt{d_h}+M)V$$

Q, K and V are learned projections; M is the causal mask. Scaling controls the magnitude of attention logits as head dimension grows. For dense attention, the score and value mixing computation scales as O(BT²d); projections scale as O(BTd²). FlashAttention avoids materializing the full score matrix in high-bandwidth memory but does not remove the quadratic arithmetic of exact dense attention.

### 4.2 Rotary positional embeddings (RoPE)

RoPE rotates pairs of query/key features by position-dependent angles. For one feature pair at position p:

$$R(p\theta)=\begin{bmatrix}\cos(p\theta)&-\sin(p\theta)\\\sin(p\theta)&\cos(p\theta)\end{bmatrix}.$$

Because $R(p\theta)^\top R(q\theta)=R((q-p)\theta)$, the query-key dot product can express relative positions. RoPE does not itself guarantee reliable extrapolation to arbitrarily long contexts.

### 4.3 Serial versus parallel blocks

Serial blocks feed the attention residual output into the FFN. Parallel blocks compute attention and FFN branches from the same incoming state and add their outputs. Parallel branches can expose more scheduling opportunities but change the function learned by the network.

## 5. Inference efficiency: MHA, GQA and MQA

During autoregressive decoding, caching previous keys and values avoids recomputing them at each step. It does not eliminate attending to cached tokens.

| Design | Query heads | KV heads | Trade-off |
|---|---:|---:|---|
| MHA | h | h | Independent KV heads; largest cache |
| GQA | h | g | Groups of query heads share KV; intermediate cache |
| MQA | h | 1 | Smallest cache among these designs; stronger sharing |

For uniform layers, cache memory is approximately:

$$M_{KV}=2BLTg d_h s$$

where s is bytes per cache element. This excludes allocator overhead and padding. GQA with g=h/4 reduces cache size fourfold relative to MHA, holding the other quantities fixed.

Long-context alternatives include sliding-window attention (restrict direct attention to a local window) and sparse attention (select a subset of positions). They change connectivity and may trade retrieval quality for efficiency. They are distinct from efficient implementations of exact attention.

## 6. Hyperparameters and resource accounting

| Hyperparameter | Main consequence |
|---|---|
| Model width d | Representation size; dense projection parameters grow quadratically |
| Depth L | Sequential computation and representational composition |
| FFN width m | Per-token transformation capacity and parameter budget |
| Query/KV heads | Attention geometry and KV-cache size |
| Context length T | Available context, attention compute and cache size |
| Learning rate | Update magnitude and optimization stability |
| Batch size in tokens | Gradient noise, throughput and memory |
| Warmup and schedule | Early stability and later optimization behavior |
| Weight decay | Regularization and parameter update dynamics |
| Gradient clipping | Limits extreme gradient norms |

For a dense decoder with tied embeddings, MHA and SwiGLU, neglecting biases and normalization parameters:

$$N\approx Vd+L(4d^2+3dm).$$

With GQA, attention projections instead contribute approximately $2d^2+2dg d_h$ (assuming h d_h=d). Untied embeddings add another Vd. This shows why parameter count alone is insufficient to describe architecture: depth, width and head sharing can change latency and memory behavior at similar parameter budgets.

## 7. Training stability and empirical design

Architecture and optimizer choices are coupled. Warmup limits large early updates; learning-rate decay can support convergence; gradient clipping limits unusually large updates; appropriate initialization and normalization help keep activations and gradients controlled. Monitor training and validation loss, gradient norms, update norms, activation statistics and numerical overflow. Treat common design conventions as empirical starting points, not universal optima.

When comparing architecture variants, control the token budget, parameter or compute budget, data, optimizer and evaluation setup. A fixed-step comparison may be misleading when throughput differs.

## 8. Worked example: 5.80B dense model with GQA

Supplementary illustrative configuration (not a specific released checkpoint): L=32, d=4096, m=11008, h=32, g=8, d_h=128, V=32000, tied embeddings.

- Attention projections per layer: 41,943,040 parameters.
- SwiGLU per layer: 135,266,304 parameters.
- Total including tied embeddings: approximately 5.80B parameters (excluding small normalization terms). This is a 7B-class illustrative width/depth configuration, not exactly 7B; using MHA instead gives approximately 6.61B.
- BF16 KV cache for one sequence of 8192 tokens: 1 GiB with GQA, 4 GiB with MHA.

The example highlights how head sharing changes both parameter count and inference memory. KV cache scales linearly in batch size and context length, while dense attention prefill arithmetic scales quadratically with context length.

## 9. Connection to fine-tuning

When fine-tuning an existing checkpoint, preserve its architecture and tokenizer unless intentionally adapting them. Inspect the configuration for hidden size, number of layers, FFN size, KV heads and RoPE settings. LoRA changes trainable parameter count but does not remove the base forward computation or activation memory. Choose target modules according to the actual projection layout; longer sequences can substantially raise memory requirements. Evaluate stability and task performance rather than assuming pretraining hyperparameters transfer directly.

## 10. Summary and self-check

- Why does pre-normalization improve gradient flow?
- Why does SwiGLU use three projections, and how can its parameter budget be matched to an ordinary FFN?
- How does RoPE encode relative positions?
- Why does GQA reduce the KV cache without reducing the number of query heads?
- Why are parameter count and FLOPs insufficient to predict decoding latency?

## References

- [Official course schedule](https://cs336.stanford.edu/)
- [Lecture slides](https://github.com/stanford-cs336/lectures/blob/main/lecture_03.pdf)
- [Lecture recording](https://www.youtube.com/watch?v=lVynu4bo1rY)
- [Supplementary lecture overview](https://ickma2311.github.io/ML/CS336/lecture03-architectures-hyperparameters.html)
