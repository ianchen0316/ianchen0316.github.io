---
title: "CS336 Lecture 12 · Evaluation"
date: 2026-12-29 00:06:00 +0800
categories: ['Large Language Models']
tags: ['CS336']
section: study
study_domain: Large Language Models
note_type: Course note
description: "Compare perplexity, preference ratings and task success, then test a checkpoint improvement on paired cases."
math: true
mermaid: true
---

**Stanford CS336 · Language Modeling from Scratch**  
[1. Overview and Tokenization]({% post_url 2026-12-29-cs336-lecture-01-tokenization %}) · [2. Resource Accounting]({% post_url 2026-12-29-cs336-lecture-02-resource-accounting %}) · [3. Architectures and Hyperparameters]({% post_url 2026-12-29-cs336-lecture-03-architectures-and-hyperparameters %})  
**12. Evaluation** · [13. Data I — Sources and Datasets]({% post_url 2026-12-29-cs336-lecture-13-data-sources %}) · [14. Data II — Filtering, Deduplication and Mixing]({% post_url 2026-12-29-cs336-lecture-14-data-processing %})

## 1. Define what good means

Evaluation turns an abstract goal such as usefulness, reasoning ability, or safety into something we can observe and measure. Start with the decision the score should support. A researcher comparing training methods may measure time to reach a target validation loss on fixed data. A team selecting an assistant may measure task completion under a cost limit. A post-training team may track both domain improvements and regressions on general tasks.

The lecture comes before the data unit because the behavior you want shapes what training data is worth collecting. A corpus that improves next-token prediction and one that improves customer-support workflows can serve different goals. [Stanford lecture trace](https://cs336.stanford.edu/lectures/?step=1&trace=lecture_12)

```mermaid
flowchart TD
    A["Behavior of interest"] --> B["Task distribution and test protocol"]
    B --> C["Predict tokens"]
    B --> D["Answer prompts"]
    B --> E["Act in an environment"]
    C --> F["Perplexity"]
    D --> G["Accuracy or preference"]
    E --> H["Verified outcomes"]
```

## 2. Perplexity and conditional perplexity

An autoregressive model assigns a probability to each observed token given the preceding tokens. For a held-out sequence with $N$ scored tokens, the average negative log-likelihood $\ell$ and perplexity are

$$
\ell=-\frac1N\sum_{i=1}^N \log p_\theta(x_i\mid x_{<i}),
\qquad \operatorname{PPL}=\exp(\ell).
$$

$x_i$ is the observed token, $x_{<i}$ is its preceding context, $\theta$ denotes the model parameters, and $\log$ is the natural logarithm. Perplexity is the inverse of the geometric mean probability assigned to the observed tokens. If the probabilities of two target tokens are $0.5$ and $0.125$, their geometric mean is $0.25$ and perplexity is $4$. To score a corpus, sum the log losses and divide by the total number of scored tokens before exponentiating.

**In-distribution versus transfer.** Early benchmarks often used a train and test split from one corpus, such as Penn Treebank or WikiText. GPT-2 illustrated zero-shot transfer by training on WebText and evaluating on standard corpora. For direct token-level comparisons, use consistent tokenization, context handling, and corpora. With different tokenizers, normalizing negative log-likelihood by the number of bytes in the same scored text gives a common unit. [Lecture recording near 6:00](https://www.youtube.com/watch?v=JpAxdTWQJxM&t=360s)

**Conditional perplexity** gives the model prompt $q$ and scores only the $M$ tokens of reference answer $y$.

$$
\operatorname{PPL}(y\mid q)
=\exp\!\left(-\frac1M\sum_{i=1}^M\log p_\theta(y_i\mid q,y_{<i})\right)
=p_\theta(y\mid q)^{-1/M}.
$$

With “The capital of Taiwan is” as the prompt, scoring only “ Taipei” focuses the metric on the fact. The reference tokens are supplied as context for later reference tokens. A generated-answer test can give credit to valid alternative phrasings. LAMBADA focuses on predicting a final word in context and HellaSwag asks the model to select a plausible continuation. [LAMBADA](https://arxiv.org/abs/1606.06031) · [HellaSwag](https://arxiv.org/abs/1905.07830)

**The entropy argument.** Expected log loss under a true distribution $t$ decomposes as $H(t,p)=H(t)+D_{\mathrm{KL}}(t\parallel p)$. Matching $p$ to $t$ minimizes expected log loss, giving minimum perplexity $e^{H(t)}$ when entropy is measured in nats per prediction unit. Whether a lower loss produces useful behavior depends on what the data distribution represents. Average held-out loss can improve while accuracy on a rare target task deteriorates. [Lecture recording near 9:47](https://www.youtube.com/watch?v=JpAxdTWQJxM&t=587s)

### 2.1 What if the model gives a different, equally good answer?

Suppose a support article says that a subscription expires in 30 days. The reference begins with “Thirty” and the model prefers “30”. Both completions could convey exactly the same fact. To isolate the difference, imagine that each spelling is one token and that the common suffix has the same conditional probability in both models.

| First token | Model A | Model B |
|---|---:|---:|
| Thirty | 0.60 | 0.20 |
| 30 | 0.10 | 0.75 |
| Everything else | 0.30 | 0.05 |

On the recorded first token A incurs −log(0.60) ≈ 0.511 nats and B incurs −log(0.20) ≈ 1.609. Yet B assigns 95% probability to the two accepted openings, compared with 70% for A. The ordering reverses when we change the question from predicting a particular spelling to predicting an accepted opening.

In a real task the acceptable outputs may have different lengths, and a correct opening can lead to a false conclusion. Score the complete answer against a rubric. For this example, extract the duration, verify the unit, and check that the answer cites the relevant policy version. Keep reference loss as a separate measure of fit.

### 2.2 Why corpus perplexity needs a weighted average

Consider a one-token answer whose correct token gets probability 1/16 and a nine-token answer whose tokens each get probability 1/2. Their individual perplexities are 16 and 2. Averaging them yields 9. Pooling the observations gives four bits of surprise for the first answer and nine bits for the second. The corpus therefore has 13/10 bits per token and perplexity about 2.46.

```python
from math import log2, isclose

def score(rows):
    bits = 0.0
    n = 0
    for row in rows:
        for p in row:
            if not 0 < p <= 1:
                raise ValueError("Expected positive target probabilities")
            bits -= log2(p)
            n += 1
    if not n:
        raise ValueError("No scored tokens")
    return bits / n, 2 ** (bits / n)

loss, ppl = score([[1/16], [1/2] * 9])
assert isclose(loss, 1.3) and isclose(ppl, 2.462289, abs_tol=1e-6)
```

The example uses base-two logs for readability. With model logits, compute log-softmax directly to avoid rounding tiny probabilities to zero. Gather the entry for the next observed token, exclude padding and prompt targets, then sum across batches before dividing. If the scored text occupies 20 UTF-8 bytes, the same result is 13/20 = 0.65 bits per byte.

### 2.3 Context is part of the measurement

A model with a short context loses access to earlier evidence. When evaluating a long document with overlapping windows, score each target once. For a window of six tokens, first use positions 1–6 to score 2–6. Then use 4–9 to score 7–9. Positions 4–6 provide context in the second window. Scoring them twice would give some passages more weight simply because of where the windows started.

## 3. Exams and abstract reasoning

Exams give the benchmark designer control over subject and difficulty and make answers easy to grade. As models approach the ceiling, harder questions help distinguish them. Realistic deployment tasks can require open-ended answers even when an exam on the same subject is difficult.

| Benchmark | What it measures |
|---|---|
| MMLU | Broad academic and professional knowledge across 57 subjects. [Paper](https://arxiv.org/abs/2009.03300) |
| MMLU-Pro | More demanding questions, with up to ten options and less room for guessing. [Paper](https://arxiv.org/abs/2406.01574) |
| GPQA | Expert-written questions in physics, chemistry, and biology designed to be difficult even with search. [Paper](https://arxiv.org/abs/2311.12022) |
| Humanity’s Last Exam | Expert-level questions, including multimodal items, multiple-choice answers, and short answers. [Paper](https://arxiv.org/abs/2501.14249) |
| ARC-AGI | Adaptation to unfamiliar tasks with less dependence on factual recall. The earlier versions use grid transformations and ARC-AGI-3 uses interactive environments. [ARC Prize](https://arcprize.org/arc-agi) |

An exam evaluator can rank choices by likelihood or generate a response and extract the chosen option. Scores depend on this choice, along with examples in the prompt, decoding, and how much reasoning time or how many attempts the model gets. [Official lecture notes](https://github.com/stanford-cs336/lectures/blob/main/lecture_12.py)

### 3.1 Two ways to grade a multiple-choice problem

One protocol compares the conditional probabilities of candidate labels. Another lets the model generate a solution and extracts the final answer. The first can suffer from label preferences. The second adds reasoning budget, formatting and extraction errors. A model that writes the right value without the required label can fail only the second protocol.

Shuffle choices while preserving the answer key, report how often the selected meaning changes, and audit a sample of parse failures. When scoring full option strings, longer options accumulate more log-probability terms. Length normalization changes the decision rule, so record which rule produced the score.

## 4. Chat and preference judging

Several responses to “Help me write an email asking for an extension” may be good. Pairwise judging asks which response is better. A rubric makes the decision more specific by checking whether the email makes the request clearly, gives a deadline, and uses a suitable tone.

| Benchmark | How it gets a judgment |
|---|---|
| Chatbot Arena | Users vote on anonymous responses from two models. The resulting preference reflects those users and prompts, and can combine style and correctness. [Paper](https://arxiv.org/abs/2403.04132) |
| AlpacaEval | An LLM judge compares a candidate to a baseline response. Length-controlled AlpacaEval adjusts for the judge's preference for longer answers. [Paper](https://arxiv.org/abs/2404.04475) |
| WildBench | An LLM judge uses a checklist for prompts sampled from real conversations. [Paper](https://arxiv.org/abs/2406.04770) |

The lecture illustrates pairwise ranking with $P(A\succ B)=1/(1+10^{(R_B-R_A)/400})$, where $R_A,R_B$ are Elo-style ratings and $A\succ B$ means A is preferred. Equal ratings give an expected win probability of 50% in the binary model. Agreement with human votes checks whether an automated judge tracks human preferences. Factual correctness can be audited separately. [Lecture recording near 33:00](https://www.youtube.com/watch?v=JpAxdTWQJxM&t=1980s)

### 4.1 Derive an Elo-style rating difference

Let Δ denote A's rating minus B's. Rearranging the preference equation yields odds of ten raised to Δ/400. For a decisive win fraction w strictly between zero and one, the two-model estimate is

$
\Delta=400\log_{10}\left(\frac{w}{1-w}\right).
$

| A's rating advantage | Odds for A | Predicted preference |
|---:|---:|---:|
| −200 | 0.316 to 1 | 24.0% |
| 0 | 1 to 1 | 50.0% |
| 100 | 1.778 to 1 | 64.0% |
| 200 | 3.162 to 1 | 76.0% |
| 400 | 10 to 1 | 90.9% |

If A wins 75 of 100 decisive comparisons, the estimated gap is about 191 points. Adding 100 points to both ratings leaves all predictions unchanged. With many models, fit a common set of ratings across the comparison graph. Disconnected groups cannot be placed relative to each other from votes alone.

The scale describes an expected result across the prompt mixture. A 75% aggregate can conceal a reversal on Chinese prompts or on questions requiring citations. Report ties, prompt counts and subgroup results. A sequential Elo update also needs a step size. Fitting all votes together avoids dependence on the order in which votes arrive.

### 4.2 Audit a judge

Present the same pair twice with the order reversed. A judge that chooses the first slot both times has changed its preferred answer. Track this separately from disagreement with human reviewers. Next, compare a concise correct response with a fluent response that introduces an unsupported exception. Ask for a factual verdict before collecting the overall preference. This exposes whether presentation quality is masking a factual error.

## 5. Agents and task outcomes

An agent combines the model with a **scaffold** that manages tool calls, state, retries, and context. The system acts in an environment and receives feedback. SWE-bench checks whether a generated repository patch passes tests. Terminal-Bench checks tasks performed in terminal environments. MLE-bench tests workflows drawn from Kaggle competitions. The lecture also mentions CyBench as a domain-specific benchmark. [SWE-bench](https://arxiv.org/abs/2310.06770) · [Terminal-Bench](https://www.tbench.ai/) · [MLE-bench](https://arxiv.org/abs/2410.07095)

To study the effect of swapping the model, keep the scaffold, tools, and budget fixed. To compare end-to-end systems, record those differences and report success alongside time, attempts, and cost. A test that only checks whether a file exists may accept an empty file when the task calls for a complete report. Agent traces and independent outcome checks expose such grader failures. [Agentic Benchmark Checklist](https://arxiv.org/abs/2507.02825)

### 5.1 Repeated attempts change the question

If one independent attempt succeeds with probability 0.4, three attempts succeed at least once with probability 1 − 0.6³ = 0.784. The user benefits from that number only when there is a reliable way to identify a successful attempt. A deterministic unit test can sometimes do this. A user asking an unfamiliar factual question may have no equivalent verifier.

For a fixed pool of ten sampled solutions containing four successes, the chance that a uniformly selected pair includes at least one success is 1 − (6 × 5)/(10 × 9) = 2/3. This calculation samples without replacement from the pool. Record the number of attempts, whether they share state, and how the final answer was selected.

## 6. Safety, realism, and validity

| Design question | What to examine |
|---|---|
| **Safety** · What behavior counts as a failure? | HarmBench studies responses to harmful requests in a red-teaming setting. AIR-Bench derives risk categories from regulations and policies. In a deployment evaluation, measure harmful compliance and benign over-refusal on distinct sets of examples. [HarmBench](https://arxiv.org/abs/2402.04249) · [AIR-Bench](https://arxiv.org/abs/2407.17436) |
| **Realism** · Does the test resemble actual use? | GDPval uses tasks from professionals and MedHELM incorporates clinical workflows. Clio illustrates how aggregated patterns from real conversations can inform task design while addressing privacy. [GDPval](https://arxiv.org/abs/2510.04374) · [MedHELM](https://arxiv.org/abs/2505.23802) · [Clio](https://arxiv.org/abs/2412.13678) |
| **Contamination** · Could the model have seen the test? | Audit known data for overlap, report what was found, and use fresh or private examples. Dates help control exposure, though solutions or similar questions can circulate earlier. [LiveCodeBench](https://arxiv.org/abs/2403.07974) · [Lecture notes](https://github.com/stanford-cs336/lectures/blob/main/lecture_12.py) |
| **Grader validity** · Does credit correspond to success? | Review ambiguous questions, weak tests, and invalid labels. SWE-bench Verified adds human review of tasks. Inspect both successes and failures, especially when a leaderboard difference is small. [SWE-bench Verified](https://openai.com/index/introducing-swe-bench-verified/) · [Agentic Benchmark Checklist](https://arxiv.org/abs/2507.02825) |

## 7. Apply it to fine-tuning

Suppose you fine-tune a model to answer support questions from supplied documents. Compare the original and fine-tuned checkpoints on the same held-out cases with identical document retrieval, answer formatting policy, and generation budget. Use a development split to select the checkpoint. When several examples come from the same case or document family, keep the group together when splitting.

| What you want to learn | What to measure |
|---|---|
| Does the model assign more probability to reference answers? | Response-only validation loss |
| Does it answer accurately with the correct evidence? | Required facts and citation correctness, scored against the relevant passages |
| Do people prefer the answer? | Blind pairwise review, with usefulness and factual accuracy graded separately |
| Where does performance change? | Results by topic, language, and whether evidence is missing |
| Does the improvement justify the budget? | Task quality alongside latency and token use |

If validation loss improves but answer accuracy stays flat, inspect the outputs for changes in style, wording, and use of evidence. The evaluation can reveal which failures a later training run should target.

**Connection to DeepSeek-V3.2.** To compare thinking and non-thinking modes, use the same tasks and grader. Record the mode, generation budget, tokens consumed, and latency with the quality score. A fixed-budget comparison answers whether one mode delivers better results under the same constraint. A comparison using each mode’s preferred budget answers which setup performs best at its respective cost. [DeepSeek-V3.2 model card](https://huggingface.co/deepseek-ai/DeepSeek-V3.2)

### 7.1 Compare checkpoints on paired cases

Suppose both checkpoints answer the same 100 questions. Both pass 60 and both fail 15. Only the original passes 10, and only the new model passes 15. The original scores 70%, the new model 75%. The five-point change comes entirely from 25 disagreements. Reviewing those cases reveals both 15 improvements and 10 regressions.

Under a simple null hypothesis that either model is equally likely to win each independent disagreement, the number of wins for the new model follows a binomial distribution with 25 trials and success probability 0.5. A two-sided exact test gives about 0.42. Those observations leave considerable uncertainty about the direction of the effect.

```python
from math import comb

def paired_p(wins, losses):
    n = wins + losses
    tail = sum(comb(n, k) for k in range(min(wins, losses) + 1))
    return min(1.0, 2 * tail / 2**n)

assert round(paired_p(15, 10), 3) == 0.424
```

If several questions come from one policy, resample whole policy families together when estimating uncertainty. The 100 rows may represent far fewer independent sources. Decide in advance whether a rare but costly regression should block deployment regardless of aggregate accuracy.

## 8. Exercises and worked answers

**A checkpoint halves perplexity. How much loss did it save?** The difference in base-two log loss is one bit per scored token. This holds when the scored tokens and context protocol are identical.

**An evaluator always prefers longer responses. Can reversing their order fix this?** Reversal tests position bias. To isolate length bias, compare answers matched on facts and vary only verbosity. Have reviewers verify that the extra sentences preserve the same substantive content.

**A support assistant improves only when retrieval changes. What experiment separates the causes?** Run both checkpoints against both retrieval configurations on identical cases. Compare checkpoints within each retrieval condition and retrievers within each checkpoint. A gap that depends on the pairing is evidence of an interaction.

## Course materials

[Lecture recording](https://www.youtube.com/watch?v=JpAxdTWQJxM) · [Lecture trace](https://cs336.stanford.edu/lectures/?trace=lecture_12) · [Teaching code](https://github.com/stanford-cs336/lectures/blob/main/lecture_12.py)
