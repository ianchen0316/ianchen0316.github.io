---
title: "CS336 Lecture 14 · Data II — Filtering, Deduplication and Mixing"
date: 2026-12-29 00:04:00 +0800
categories: ['Large Language Models']
tags: ['CS336']
section: study
study_domain: Large Language Models
note_type: Course note
description: "Derive MinHash and LSH, allocate a fixed token budget and verify synthetic agent trajectories."
math: true
mermaid: true
---

**Stanford CS336 · Language Modeling from Scratch**  
[1. Overview and Tokenization]({% post_url 2026-12-29-cs336-lecture-01-tokenization %}) · [2. Resource Accounting]({% post_url 2026-12-29-cs336-lecture-02-resource-accounting %}) · [3. Architectures and Hyperparameters]({% post_url 2026-12-29-cs336-lecture-03-architectures-and-hyperparameters %})  
[12. Evaluation]({% post_url 2026-12-29-cs336-lecture-12-evaluation %}) · [13. Data I — Sources and Datasets]({% post_url 2026-12-29-cs336-lecture-13-data-sources %}) · **14. Data II — Filtering, Deduplication and Mixing**

Lecture 13 ended with 450 million web tokens, 45 million manual tokens and 25 million support Q&A tokens. Suppose we can train on 300 million tokens. Should we take a random sample, give every source equal weight, or repeat the most useful examples? To answer that question we need to understand how examples enter the pool, which ones convey distinct information and how much repetition the budget implies.

## 1. Choose what to preserve

### 1.1 Transformation, filtering and sampling

Consider a page with a navigation bar, a troubleshooting table and a code block. Removing navigation changes the text. Rejecting the page because almost none of its lines end in periods changes which documents survive. Drawing the page three times changes its influence during training. These operations affect different properties of the corpus.

| Operation | Decision | Evidence to retain |
|---|---|---|
| Transformation | Which parts of the record should become text? | Before-and-after sample and extractor version |
| Filtering | Is this example eligible and useful? | Decision, reason and score |
| Deduplication | Which passages repeat existing content? | Matched spans, cluster and representative |
| Mixing | How frequently should the example appear? | Source size, sampling probability and realized count |
| Synthesis | What new supervision can we create and verify? | Parent example, generator and validation result |

Keep one representation for training and a separate normalized representation for comparisons. Collapsing whitespace can help match duplicate prose. Doing it to Python source can destroy indentation. Lowercasing can erase distinctions between identifiers or units. Validate normalization on examples from each domain before applying it globally.

### 1.2 Order matters

Suppose 1,000 pages have a common footer. Comparing the raw pages overstates their similarity. Removing repeated boilerplate first improves the comparison. On the other hand, if the footer contains the policy version or jurisdiction, removing it can collapse records that should stay separate. Extract those fields before stripping the surrounding template.

## 2. Filtering as a prediction problem

### 2.1 Rules, language models and classifiers

Rules can identify empty documents, extreme repetition or decoding artifacts. Examine a rejected sample for each rule. A punctuation heuristic that works on English articles may remove code snippets, headings or useful short answers.

A reference language model gives another signal. Low perplexity means that the text is predictable under the reference distribution. A well-formed manual can have high perplexity because it introduces rare technical terms. A repeated menu can have low perplexity. The score measures familiarity and can be paired with other features such as repetition and source type.

A supervised classifier learns from examples labeled useful and unsuitable. If positives come from curated tutorials and negatives from arbitrary web pages, the model can learn the publisher's style. Evaluate the classifier on unseen sites and review rejected examples from minority domains. A threshold that maximizes document accuracy can still remove a large proportion of useful tokens.

### 2.2 A threshold experiment

Imagine 100 manually reviewed records, of which 40 are useful. Two thresholds yield the following validation results.

| Threshold | Useful kept | Unsuitable kept | Precision | Recall |
|---|---:|---:|---:|---:|
| Lenient | 36 | 24 | 60% | 90% |
| Strict | 24 | 6 | 80% | 60% |

Precision divides useful retained examples by all retained examples. Recall divides them by all useful examples. The strict setting improves precision at the cost of 12 useful records. If the corpus is small, training for the same number of tokens may require repeating the survivors. Evaluate the downstream result under the intended budget.

### 2.3 When document counts hide token costs

Suppose the 24 useful records kept by the strict filter are each 100 tokens long and the six unsuitable ones each contain 1,000 tokens. Only 2,400 of the 8,400 retained tokens are useful, about 28.6%. Track both document-weighted and token-weighted measurements. For response-only fine-tuning, also measure the labels that actually contribute to loss.

## 3. Exact and approximate duplicates

### 3.1 Choose the unit of comparison

Exact matching groups identical normalized strings. At scale, a compact fingerprint can locate candidate matches, and original normalized content can confirm equality. Comparing entire documents is efficient for mirrors. Comparing paragraphs also identifies copied sections inside otherwise different documents. Removing a repeated definition from every context except the first may leave later explanations unintelligible.

For near duplicates, represent a document as a set of overlapping sequences of k words, called shingles. Small k increases the chance of matching common phrases. Large k is more sensitive to local edits. A set ignores how many times a phrase occurs, so use a separate repetition measure if frequency matters.

### 3.2 Compute Jaccard similarity by hand

Take two token sequences, “annual plan refund within thirty days” and “annual plan refund within seven days”. Each has five distinct bigrams. The shared ones are “annual plan”, “plan refund” and “refund within”. The union contains seven bigrams.

$$
J(A,B)=\frac{|A\cap B|}{|A\cup B|}=\frac{3}{5+5-3}=\frac37.
$$

This pair illustrates a limitation of text overlap. A longer common introduction would push similarity toward one while the changed deadline would remain decisive. For versioned policies, compare critical fields before discarding a near match.

### 3.3 Why MinHash estimates Jaccard similarity

Comparing all pairs among a million documents requires roughly 500 billion comparisons. We want an inexpensive summary whose agreement probability reflects similarity.

Imagine placing every distinct shingle in a uniformly random order. The signature of a set is its earliest shingle in that order. Look at the earliest element of the union. If it belongs to both sets, their signatures match. If it belongs to just one set, the signatures differ. Every union element has the same chance of being first, so the match probability is exactly the fraction in the intersection.

Repeat with k independent orderings. The fraction of matching entries estimates Jaccard similarity. Under the idealized independent model its standard error is

$$
\mathrm{SE}(\hat J)=\sqrt{J(1-J)/k}.
$$

At similarity 0.5 and 100 entries the standard error is 0.05. Reducing it to 0.025 needs 400 entries. Increasing signature length buys precision at a storage and computation cost.

### 3.4 Turn signatures into candidates with LSH

Locality-sensitive hashing divides a signature into b bands of r rows each. A pair becomes a candidate when all entries agree in at least one band. For similarity s, one row matches with probability s. Under independence, a complete band matches with probability s raised to r. The probability that all bands fail is the product of their failure probabilities.

$$
P(\mathrm{candidate}\mid s)=1-(1-s^r)^b.
$$

With 20 bands and five rows per band, the signature has 100 entries.

| Similarity | Candidate probability |
|---:|---:|
| 0.2 | 0.64% |
| 0.5 | 47.0% |
| 0.8 | 99.96% |

More bands give additional chances to match. More rows per band make each match harder. With a fixed signature length, these choices trade recall against verification cost. A candidate still needs verification. A pair that never becomes a candidate cannot be recovered by a later exact check.

### 3.5 Reproduce the estimator in Python

The following small simulation generates explicit random orderings so the probability argument is visible. A production system would avoid permuting a vocabulary for every comparison.

```python
from random import Random

def bigrams(text):
    words = text.lower().split()
    return set(zip(words, words[1:]))

def simulate(a, b, trials=5000):
    universe = sorted(a | b)
    if not a or not b:
        raise ValueError("Need at least one shingle per document")
    rng = Random(336)
    hits = 0
    for _ in range(trials):
        rng.shuffle(universe)
        first_a = next(x for x in universe if x in a)
        first_b = next(x for x in universe if x in b)
        hits += first_a == first_b
    return hits / trials

def candidate(s, bands=20, rows=5):
    return 1 - (1 - s**rows)**bands

a = bigrams("annual plan refund within thirty days")
b = bigrams("annual plan refund within seven days")
exact = len(a & b) / len(a | b)
assert exact == 3/7
assert abs(simulate(a, b) - exact) < 0.03
for s in [0.2, 0.5, 0.8]:
    print(s, round(candidate(s), 5))
```

### 3.6 Clustering and evaluation leakage

If A resembles B and B resembles C, A and C may still be substantially different. Grouping a whole connected component is conservative for keeping related items in one split. Keeping only one representative from that component can discard valid diversity. Use separate criteria for split grouping and deletion.

A short evaluation question embedded in a long tutorial can have low document-level Jaccard similarity even when every question shingle appears in the tutorial. Check containment by dividing overlap by the size of the smaller set. Also review common boilerplate so standard instructions do not trigger unnecessary exclusions.

## 4. Allocate a finite training budget

### 4.1 Derive the effective number of epochs

Let N denote the available token count in a source, p its fraction of sampled training tokens and T the total training budget. The expected number of source tokens drawn is pT. Dividing by the available volume gives the effective number of passes.

$$
E_i=\frac{p_i T}{N_i},\qquad \sum_i p_i=1.
$$

One effective epoch is a volume measurement. Sampling with replacement can revisit some records and miss others. A shuffled traversal without replacement can guarantee coverage before repeating. If the loader draws documents uniformly, unequal lengths can make the realized token fractions very different from the document probabilities.

### 4.2 Compare three policies on the same 300M-token run

| Source | Available, M | Proportional draw, M | Equal draw, M | Equal draw with two-pass cap, M |
|---|---:|---:|---:|---:|
| Web | 450 | 259.62 | 100 | 160 |
| Manuals | 45 | 25.96 | 100 | 90 |
| Support Q&A | 25 | 14.42 | 100 | 50 |

Proportional sampling gives every source about 0.577 effective epochs. Equal allocation increases support exposure to four epochs and manuals to 2.22. A UniMax-style cap first limits Q&A to 50M. The remaining 250M would divide into 125M each, but manuals can supply at most 90M. Web receives the remaining 160M.

```python
def capped_equal(sizes, budget, cap):
    if budget < 0 or cap <= 0 or any(n <= 0 for n in sizes.values()):
        raise ValueError("Invalid size or budget")
    if budget > cap * sum(sizes.values()):
        raise ValueError("Budget exceeds total capacity")
    result = {}
    ordered = sorted(sizes, key=sizes.get)
    for i, name in enumerate(ordered):
        share = budget / (len(ordered) - i)
        result[name] = min(share, cap * sizes[name])
        budget -= result[name]
    return result

sizes = {"web": 450, "manuals": 45, "qa": 25}
draws = capped_equal(sizes, 300, 2)
assert draws == {"web": 160, "manuals": 90, "qa": 50}
assert sum(draws.values()) == 300
```

The algorithm visits the smallest sources first because they reach their limits first. Once a source can accept an equal share, every larger source can accept it too. Real loaders need a rounding policy for whole sequences and should record the achieved mixture.

### 4.3 Make pilot experiments reflect repetition

A pilot with 30M training tokens and a one-third Q&A share consumes 10M Q&A tokens. Against the full 25M pool that is only 0.4 epochs. The intended 300M run would repeat the pool four times. The pilot misses the very effect we want to measure.

For a repetition-sensitive pilot, use a representative 2.5M-token Q&A subset so 10M tokens again correspond to four passes. Repeat with multiple subsets to see how much the result depends on the selected examples. Compare held-out performance by domain and check whether general capability deteriorates as specialist exposure increases.

## 5. Synthetic supervision and agent trajectories

### 5.1 Separate generation from verification

A generator can create paraphrases, questions from documents, worked solutions or complete action sequences. More examples from one parent do not necessarily introduce new facts. Keep the parent ID and split assignment, then validate the property the example is supposed to teach.

For the subscription example, vary the plan, purchase type and effective date. Generate a reference answer from the relevant policy row. Check the duration and exception against structured fields, then review whether the wording introduces any promise the policy never made. Track rejection rates by case type. A verifier that approves only easy cases can silently remove the hardest examples.

### 5.2 A trajectory contains decisions and observations

| Step | Example | Training role |
|---|---|---|
| Request | “Does my annual purchase qualify?” | Context |
| Assistant action | Look up the policy for the purchase date | Candidate supervised action |
| Tool observation | Annual plan, promotional purchases excluded | Supplied evidence |
| Assistant reply | Ask whether the purchase was promotional | Candidate supervised response |
| Outcome check | No eligibility claim before the missing detail arrives | Evaluation signal |

A trajectory teaches how the assistant responds to observations. In an assistant-only loss, mask the tool output while keeping it visible as context. A successful final answer can still follow unnecessary or incorrect intermediate actions. Validate the outcome, inspect consequential decisions and record the environment version needed to replay the task.

### 5.3 Rejection sampling changes the task mixture

Suppose the generator succeeds on 90 of 100 straightforward requests and 10 of 100 ambiguous requests. Keeping only successful trajectories changes an initially balanced dataset to 90% straightforward examples. Compare attempted and accepted counts. Generate more ambiguous cases, improve the verifier or obtain reviewed examples for the missing behavior.

## 6. Exercises and worked answers

**How can we raise candidate recall at fixed signature length?** Change 20 bands of five rows to 25 bands of four. At similarity 0.5 the candidate probability rises from about 47% to 80%. More weak matches will reach verification too.

**Can 300M tokens be drawn with a two-pass cap if web data is removed?** Manuals and Q&A together provide only 70M unique tokens. The cap permits 140M. Lower the budget, collect more data or explicitly revise the cap.

**Does generating five paraphrases solve overexposure?** It increases surface variety. If each example depends on the same policy fact, exposure to that fact can remain high. Count parent families and evaluate on unfamiliar policies.

## Course materials and further reading

[Lecture recording](https://www.youtube.com/watch?v=5sxHosTLPF8) · [Lecture trace](https://cs336.stanford.edu/lectures/?trace=lecture_14) · [Teaching code](https://github.com/stanford-cs336/lectures/blob/main/lecture_14.py) · [UniMax](https://arxiv.org/abs/2304.09151)
