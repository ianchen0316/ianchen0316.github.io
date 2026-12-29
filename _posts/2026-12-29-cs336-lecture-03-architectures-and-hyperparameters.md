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
[12. Evaluation]({% post_url 2026-12-29-cs336-lecture-12-evaluation %}) · [13. Data I — Sources and Datasets]({% post_url 2026-12-29-cs336-lecture-13-data-sources %}) · [14. Data II — Filtering, Deduplication and Mixing]({% post_url 2026-12-29-cs336-lecture-14-data-processing %})

## How the design decisions fit together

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

### 1.1 Follow one batch through a decoder

Use two sequences of four tokens, a vocabulary of 100 entries, width 12 and three attention heads. Each head receives four features per position. Start with ordinary multi-head attention.

| Stage | Shape | What one entry represents |
|---|---|---|
| Input IDs | (2, 4) | Vocabulary index |
| Embedding lookup | (2, 4, 12) | One feature of a token representation |
| Query, key or value after splitting heads | (2, 3, 4, 4) | One projected feature of one head |
| Attention scores | (2, 3, 4, 4) | Compatibility of a query position and a key position |
| Concatenated head outputs | (2, 4, 12) | Features gathered from the visible prefix |
| Block output | (2, 4, 12) | Updated residual stream |
| Final normalization and vocabulary projection | (2, 4, 100) | Logit for one possible next token |

The two middle tensors happen to have identical shapes. Their last axes have different meanings. Increasing the sequence length to six changes the query shape to (2, 3, 6, 4) and the score shape to (2, 3, 6, 6). This is a useful test when a wrong transpose appears to work on a small example.

### 1.2 Inside one block

A standard modern serial pre-normalized block is:

$$
u=x+\mathrm{Attention}(\mathrm{Norm}(x)),\qquad y=u+\mathrm{FFN}(\mathrm{Norm}(u)).
$$

The residual stream carries information across layers. Attention mixes information across token positions, whereas the FFN transforms features independently at each position. Causal masking prevents a token from attending to future tokens.

### 1.3 Training, prefill and decoding

Consider a training sequence consisting of a start marker, three words and an end marker. The first four tokens are inputs. The last four are labels. Every input position is known in advance, so one forward pass can produce four distributions. At position two the model sees the start marker and the first word. The next word is available as a label but hidden by the causal mask.

During prompt prefill, the model again processes several known tokens in parallel. It stores the keys and values for each layer. The final prompt position produces the distribution for the first generated token. Once a token is selected, the next call embeds that token, computes its projections in each layer and appends the new keys and values. The query at that step compares against the entire visible history.

Why store keys and values but omit old queries? A future token needs the old keys to calculate its attention weights and the old values to construct its output. The old queries have already determined the outputs of their own positions. Under causal attention those outputs cannot depend on newly appended tokens.

## 2. Residual connections and normalization

### 2.1 Pre-Norm vs Post-Norm

Post-Norm: $y=\mathrm{Norm}(x+F(x))$. Pre-Norm: $y=x+F(\mathrm{Norm}(x))$.

Pre-Norm provides an identity path for gradients, making deep networks easier to optimize. This does not guarantee stable training; initialization, learning rate and residual magnitudes still matter.

For a pre-normalized block, differentiating the residual addition gives a direct identity term.

$$
\frac{\partial y}{\partial x}=I+J_F J_{\mathrm{Norm}}.
$$

Here each J is a Jacobian evaluated at the corresponding input. The upstream gradient has a path that bypasses both transformations. In a post-normalized block the Jacobian is instead the normalization Jacobian multiplied by the sum of the identity and the branch Jacobian. That extra factor affects the direct path at every layer. Pre-normalization improves the path for gradients, although the residual stream can still grow with depth.

### 2.2 LayerNorm vs RMSNorm

$$
\mathrm{LayerNorm}(x)=\gamma\odot\frac{x-\mu}{\sqrt{\sigma^2+\epsilon}}+\beta
$$

$$
\mathrm{RMSNorm}(x)=\gamma\odot\frac{x}{\sqrt{d^{-1}\sum_i x_i^2+\epsilon}}
$$

LayerNorm centers and rescales features; RMSNorm rescales without subtracting the mean. RMSNorm typically has fewer operations and is widely used in modern LLMs. Neither normally mixes information across token positions.

### 2.3 A numerical normalization example

Take one token with features [1, 3]. Set the learned gain to one and bias to zero, and ignore epsilon for this calculation. The mean is 2 and the population variance is 1. LayerNorm therefore returns [−1, 1]. The root mean square is √5, so RMSNorm returns approximately [0.447, 1.342].

Adding 10 to both features leaves the centered result unchanged. RMSNorm now divides [11, 13] by √145. The common offset survives. This is the practical meaning of dropping the centering operation. Both operations still compute their statistics over the features of a single token.

## 3. Feed-forward networks and gating

A conventional FFN expands model width to intermediate width m and projects back:

$$
\mathrm{FFN}(x)=W_2\phi(W_1x).
$$

Ignoring biases, it has 2dm parameters. A SwiGLU FFN uses two input projections and one output projection:

$$
\mathrm{SwiGLU}(x)=W_d[\mathrm{SiLU}(W_gx)\odot W_ux],\qquad \mathrm{SiLU}(z)=z\sigma(z).
$$

It has 3dm parameters. Gating lets the model modulate features through an input-dependent multiplicative interaction. To match the parameter count of a conventional FFN with m=4d, use a gated width of approximately 8d/3 (often rounded for hardware alignment).

### 3.1 What the gate contributes

Think of the two expanded vectors as a proposed set of features and a set of coefficients computed from the same input. Suppose the up projection produces [2, −3] and the gate projection produces [0, 2]. SiLU maps the latter to approximately [0, 1.762]. Elementwise multiplication gives [0, −5.285] before the down projection. A gate can suppress one feature and amplify another. Its coefficients need not sum to one.

### 3.2 Compare budgets fairly

A conventional FFN at width 4096 with intermediate width 16,384 uses 134,217,728 weights. Keeping that same intermediate width for SwiGLU would add a third matrix and increase the budget by 50%. Equating the budgets gives 3dm = 8d². The exact matched width is 10,922.67. Rounding to 11,008 gives 135,266,304 weights. Compare these two widths when asking whether gating helps at roughly equal cost.

## 4. Attention and position

### 4.1 Scaled dot-product attention

$$
\mathrm{Attention}(Q,K,V)=\mathrm{softmax}(QK^\top/\sqrt{d_h}+M)V
$$

Q, K and V are learned projections; M is the causal mask. Scaling controls the magnitude of attention logits as head dimension grows. For dense attention, the score and value mixing computation scales as O(BT²d); projections scale as O(BTd²). FlashAttention avoids materializing the full score matrix in high-bandwidth memory but does not remove the quadratic arithmetic of exact dense attention.

#### Why divide by the square root of the head width?

Assume query and key coordinates are independent, centered and have unit variance. Each product then has variance one. Summing the products over the head dimension gives variance equal to that dimension. Dividing by its square root restores unit variance. Without this scaling, increasing head width can make the largest score dominate softmax early in training.

#### Work through one row

Suppose the second query in a three-token sequence has scaled logits [0, log(3), 10]. The third entry refers to the future. Applying the mask before exponentiation changes that entry to negative infinity. The remaining unnormalized weights are [1, 3, 0]. Dividing by four gives [0.25, 0.75, 0].

If the visible values are [2, 0] and [0, 4], the resulting head output is [0.5, 3]. A large future score cannot affect either coordinate. Masking after softmax without renormalizing would let the future logit change the denominator and shrink the visible contributions.

### 4.2 Rotary positional embeddings (RoPE)

RoPE rotates pairs of query/key features by position-dependent angles. For one feature pair at position p:

$$
R(p\theta)=\begin{bmatrix}\cos(p\theta)&-\sin(p\theta)\\\sin(p\theta)&\cos(p\theta)\end{bmatrix}.
$$

Because $R(p\theta)^\top R(q\theta)=R((q-p)\theta)$, the query-key dot product can express relative positions. RoPE does not itself guarantee reliable extrapolation to arbitrarily long contexts.

For a concrete pair, put the query at position 5 and the key at position 2. Their relative rotation is −3θ. Moving both to positions 105 and 102 preserves that angle. Different feature pairs use different frequencies, so the model can combine signals that vary over short and long distances.

A cache implementation normally stores the key after rotation at its original position. The new query must use its absolute position in the full sequence. Resetting the position counter to zero on every single-token call gives an incorrect relative angle even if every tensor shape is valid.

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

$$
M_{KV}=2BLTg d_h s
$$

where s is bytes per cache element. This excludes allocator overhead and padding. GQA with g=h/4 reduces cache size fourfold relative to MHA, holding the other quantities fixed.

### 5.1 Sharing keys without sharing attention weights

With eight query heads and two KV heads, queries 0–3 use the first key and value projections, and queries 4–7 use the second. Two queries in the same group still produce different dot products against the same keys. They can therefore select different mixtures of the shared values.

The cache formula follows by counting two tensors per layer, each containing B sequences, g heads, T positions and one head-width vector per position. Multiply by the bytes per scalar and the number of layers. Query head count affects the score computation even when it drops out of the cache formula.

### 5.2 What grows with context?

For a prompt of length T, causal attention has T(T+1)/2 visible query-key pairs per head. One additional decoding step has only T+1 pairs per head. The work of a single step grows linearly with history. Repeatedly extending a sequence by many tokens accumulates that cost. Reducing KV heads saves storage and can reduce memory traffic while leaving the number of query rows unchanged.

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

$$
N\approx Vd+L(4d^2+3dm).
$$

With GQA, attention projections instead contribute approximately $2d^2+2dg d_h$ (assuming h d_h=d). Untied embeddings add another Vd. This shows why parameter count alone is insufficient to describe architecture: depth, width and head sharing can change latency and memory behavior at similar parameter budgets.

## 7. Training stability and empirical design

Architecture and optimizer choices are coupled. Warmup limits large early updates; learning-rate decay can support convergence; gradient clipping limits unusually large updates; appropriate initialization and normalization help keep activations and gradients controlled. Monitor training and validation loss, gradient norms, update norms, activation statistics and numerical overflow. Treat common design conventions as empirical starting points, not universal optima.

When comparing architecture variants, control the token budget, parameter or compute budget, data, optimizer and evaluation setup. A fixed-step comparison may be misleading when throughput differs.

### 7.1 Design an ablation

Suppose a gated model trains faster in steps but more slowly in seconds. Record validation loss against both processed tokens and wall time. Compare a conventional FFN with the matched gated width from Section 3. Keep data order, tokenizer, effective token batch, evaluation split and learning-rate schedule fixed for the initial comparison. Repeat promising settings with several seeds.

| Observation | First diagnostic | Follow-up experiment |
|---|---|---|
| Loss spikes during warmup | Plot gradient norm before clipping and update size relative to weight size | Lower the peak rate or extend warmup, one change at a time |
| Stable training loss, rising validation loss | Break out validation loss by data source | Check the mixture and generalization across checkpoints |
| Tokens per second fall on long batches | Compare actual lengths, padding and peak memory | Bucket by length and measure useful tokens per second |
| Quality changes after enabling caching | Compare cached and full-prefix logits | Check positions, masks and KV head mapping |

A fixed recipe tests whether a change drops into the existing setup. A separate tuning budget for each variant answers a different question about the best result each architecture can attain.

## 8. Worked example: 5.80B dense model with GQA

Supplementary illustrative configuration (not a specific released checkpoint): L=32, d=4096, m=11008, h=32, g=8, d_h=128, V=32000, tied embeddings.

### 8.1 Derive the parameter count

The query heads together span 32 × 128 = 4096 features. The key and value projections each span only 8 × 128 = 1024 features.

| Component | Calculation | Parameters |
|---|---|---:|
| Query and output | 2 × 4096 × 4096 | 33,554,432 |
| Key and value | 2 × 4096 × 1024 | 8,388,608 |
| Gate, up and down | 3 × 4096 × 11008 | 135,266,304 |
| One block | Sum of the three rows | 177,209,344 |
| All 32 blocks | 32 × 177,209,344 | 5,670,699,008 |
| Shared embedding | 32000 × 4096 | 131,072,000 |
| Total before norms | Blocks plus embedding | 5,801,771,008 |

### 8.2 Change only the KV head count

Switching to 32 KV heads increases the two KV matrices from 8,388,608 to 33,554,432 parameters per layer. Across 32 layers the difference is 805,306,368 weights, giving 6,607,077,376 in total.

For BF16 cache storage, each additional token in one sequence needs 2 × 32 × 8 × 128 × 2 = 131,072 bytes, or 128 KiB. At 8,192 tokens this is exactly 1 GiB. With 32 KV heads it is 4 GiB. With one KV head it would be 128 MiB. These estimates exclude weights and temporary allocations.

The example highlights how head sharing changes both parameter count and inference memory. KV cache scales linearly in batch size and context length, while dense attention prefill arithmetic scales quadratically with context length.

## 9. Connection to fine-tuning

When fine-tuning an existing checkpoint, preserve its architecture and tokenizer unless intentionally adapting them. Inspect the configuration for hidden size, number of layers, FFN size, KV heads and RoPE settings. LoRA changes trainable parameter count but does not remove the base forward computation or activation memory. Choose target modules according to the actual projection layout; longer sequences can substantially raise memory requirements. Evaluate stability and task performance rather than assuming pretraining hyperparameters transfer directly.

### 9.1 Estimate the size of a low-rank adapter

For a projection from input width p to output width q, a rank-r update uses two small matrices with r(p + q) trainable entries. At rank 16, the query projection in the example needs 16 × (4096 + 4096) = 131,072 entries. The narrower value projection needs 16 × (4096 + 1024) = 81,920. Adapting both in all 32 blocks gives 6,815,744 trainable parameters. This count assumes separate projections, frozen base weights and no other trainable modules.

## 10. Exercises and worked answers

**Which tensors change if the number of query heads doubles at fixed model width?** With a full-width query projection the head width halves. Each head still has a T × T score matrix, so an explicitly stored score tensor doubles. If KV head count remains fixed and uses the new head width, the cache halves. State which dimensions are fixed before making a memory claim.

**How can we test a causal mask?** Disable dropout and change one token in the middle of a sequence. Compare logits at every earlier position. They should agree within numerical tolerance. A difference signals a future-information path or a problem with the test setup.

**How can we validate a KV cache?** Run the full prefix and record its last logits. Separately prefill all but the final token, then process the final token using the cache. Compare the two last-position vectors before sampling. Repeat across several lengths. This catches many off-by-one errors more reliably than comparing generated text.

## References

- [Official course schedule](https://cs336.stanford.edu/)
- [Lecture slides](https://github.com/stanford-cs336/lectures/blob/main/lecture_03.pdf)
- [Lecture recording](https://www.youtube.com/watch?v=lVynu4bo1rY)
- [Supplementary lecture overview](https://ickma2311.github.io/ML/CS336/lecture03-architectures-hyperparameters.html)
