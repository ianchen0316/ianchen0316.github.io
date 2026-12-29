---
title: "CS336 Lecture 13 · Data I — Sources and Datasets"
date: 2026-12-29 00:05:00 +0800
categories: ['Large Language Models']
tags: ['CS336']
section: study
study_domain: Large Language Models
note_type: Course note
description: "Trace a web capture into a training example and audit extraction, provenance and source coverage."
math: true
mermaid: true
---

**Stanford CS336 · Language Modeling from Scratch**  
[1. Overview and Tokenization]({% post_url 2026-12-29-cs336-lecture-01-tokenization %}) · [2. Resource Accounting]({% post_url 2026-12-29-cs336-lecture-02-resource-accounting %}) · [3. Architectures and Hyperparameters]({% post_url 2026-12-29-cs336-lecture-03-architectures-and-hyperparameters %})  
[12. Evaluation]({% post_url 2026-12-29-cs336-lecture-12-evaluation %}) · **13. Data I — Sources and Datasets** · [14. Data II — Filtering, Deduplication and Mixing]({% post_url 2026-12-29-cs336-lecture-14-data-processing %})

A support assistant answers questions about subscriptions. Its training archive contains an official policy, translated copies, a customer forum, and an old version that gives a different refund deadline. What should count as a training example? The answer depends on whether the goal is to learn language, follow support procedures, or retrieve the policy in force on a particular date.

## 1. From a learning objective to a source

### 1.1 Three uses of the same document

A language model learns from the distribution of tokens it receives. Every decision about access, extraction, inclusion and repetition changes that distribution. A corpus that looks diverse by URL can teach the same passage thousands of times.

| Use | Unit presented to the system | Evidence of success |
|---|---|---|
| Continued pretraining | A sequence of domain text | Lower held-out loss on unseen domain documents |
| Supervised fine-tuning | A request, supplied evidence and an expected response | Correct use of evidence on new requests |
| Retrieval | A versioned passage selected at query time | The relevant version appears in the retrieved context |

For a deadline that changes frequently, keep the current deadline in a versioned reference collection. Training examples can teach the assistant to read the date, cite the rule and ask for missing information. A useful evaluation supplies a new deadline in the prompt and checks whether the answer follows it despite older examples.

### 1.2 The selection process begins before filtering

Imagine starting with all pages written in a language. Only a fraction are publicly reachable. A crawler discovers some of those through links, successfully fetches a subset, and extracts text from fewer still. A language detector and quality classifier then make additional selections. Content missing from the initial collection cannot be recovered by improving a downstream classifier.

```mermaid
flowchart TD
 A[Target behavior] --> B[Choose sources and collection dates]
 B --> C[Preserve raw records and provenance]
 C --> D[Extract text and structure]
 D --> E[Group related records]
 E --> F[Assign splits and sampling weights]
 F --> G[Train and evaluate by source]
 G --> H[Inspect gaps in coverage]
```

If a model struggles with Traditional Chinese support questions, first ask how many such documents were discovered, extracted, retained and actually sampled. Each stage suggests a different intervention. Increasing the final sampling weight cannot restore a table that disappeared during extraction.

## 2. Common Crawl and web archives

### 2.1 What is in a crawl?

A web crawl captures responses at particular times. A URL identifies a location, while a capture records what that location returned on a particular visit. The same URL may contain different policies in two months. A single policy may also appear under many URLs.

Common Crawl distributes several representations of a crawl. Pick one according to the information the downstream task needs.

| Representation | Contents of interest | Useful when | What to watch |
|---|---|---|---|
| WARC | Archived records including HTTP responses and payloads | You need your own HTML extraction | Parsing, decoding and storage cost |
| WAT | Derived metadata such as links and headers | You need link structure or source statistics | Metadata alone cannot reconstruct the article |
| WET | Extracted plain text | You want a quick text baseline | Structure discarded during extraction is hard to recover |

A practical first experiment samples the same captures from WARC and WET. Compare the outputs on articles, tables, code listings and multilingual pages. Check whether the title, units, headings and exceptions remain associated with the right values. A shorter extraction can have a higher apparent concentration of prose and still be a worse training example.

### 2.2 Extraction changes meaning

Consider a page with this table.

| Plan | Cancellation window | Exception |
|---|---:|---|
| Monthly | 7 days | No refund after activation |
| Annual | 30 days | Excludes promotional purchases |

A text extractor might emit “Monthly Annual 7 days 30 days No refund after activation Excludes promotional purchases.” All the words survive. The relationship between plan and exception is now ambiguous. A structured conversion can emit a sentence for each row using the column names. Preserve the article title and effective date with both sentences.

Test extraction with questions that require relationships. Can a reader determine whether an annual promotional purchase qualifies? Does the extracted text distinguish the seven-day rule from the thirty-day rule? Counting surviving characters misses both failure modes.

### 2.3 Decide what makes a record reproducible

Keep the source identifier and capture date separate from the policy's effective date. A page fetched in March can describe a change scheduled for July. For an audit, preserve a pointer to the permitted source snapshot, the extraction version and the transformation history. If source retention is restricted, record what can be retained and which steps can be reproduced.

| Field | Example | Question it answers |
|---|---|---|
| Capture ID | crawl-03-record-218 | Which observation did we use? |
| Document family | annual-refund | Which revisions and translations belong together? |
| Effective date | 2026-07-01 | When does the rule apply? |
| Language | zh-Hant | Which coverage group receives this text? |
| Extractor | table-aware-v2 | Which conversion produced the training text? |
| Review status | approved for this experiment | Which records may enter this run? |

## 3. Beyond general web text

### 3.1 Different sources teach different patterns

| Source | Potential signal | Typical collection problem |
|---|---|---|
| Wikipedia | Definitions, entities and expository structure | Templates, revisions and uneven topic coverage |
| Books | Long narrative and sustained argument | Edition overlap and uncertainty about permitted use |
| Scientific papers | Methods, mathematical notation and references | Reading order in PDFs, repeated versions and missing equations |
| Q&A communities | Problems paired with attempted solutions | Popular answers can be outdated or specific to one setting |
| Source repositories | Code, tests, interfaces and dependencies | Forks, generated files and vendored libraries |
| Product documentation | Procedures, terminology and exceptions | Mirrored pages and conflicting effective dates |

The same text can appear in several categories. A tutorial may reproduce a repository README, a forum answer may quote the tutorial, and a web crawl may contain all three. Source labels alone do not establish independence.

### 3.2 Code requires a different unit of context

Suppose a function calls a helper defined in another file and the test explains an edge case. Independent file sampling gives the model local syntax but may hide the reason the branch exists. Repository-level examples can preserve the relationship between implementation and test. They also cost more context, so record file boundaries and select dependencies deliberately.

A repository fork may contain almost all of the upstream project. Assigning train and evaluation examples by file path can place nearly identical implementations on both sides. For an evaluation of transfer to new projects, group related repositories first. For future-change prediction, freeze an earlier snapshot and exclude later fixes from the retrieved context.

### 3.3 Source review and provenance

Record the source terms, license information where available, attribution requirements and the scope of the intended use. Treat unresolved records as a separate review queue. A public URL alone does not document a decision about training use. For support tickets, remove unnecessary identifiers and use approved examples with enough context to interpret the answer. Keep raw customer content out of public teaching examples.

## 4. How corpus designs evolved

Read the following projects as different answers to a sampling problem. Their results reflect the combination of source, preprocessing, model and evaluation protocol.

| Project | Main design choice | Lesson for a new corpus |
|---|---|---|
| BERT training data | Combine books and Wikipedia | Document continuity matters for long passages |
| WebText | Use links selected through a community signal | Human attention is a scalable proxy with community bias |
| CCNet | Combine language identification, deduplication and language-model scoring | Similarity to a reference corpus becomes part of the definition of quality |
| C4 | Apply explicit rules to web text | Simple rules are inspectable, but exclusions accumulate |
| The Pile | Combine named components across domains | Retain component labels so performance can be analyzed by source |
| RefinedWeb and FineWeb | Invest in extraction, filtering and deduplication of web data | Processing choices deserve controlled experiments |
| Dolma | Document a mixture and the processing used to build it | Source-level accounting makes later changes easier to interpret |
| DCLM | Compare curation methods under shared training and evaluation conditions | Train smaller models to test data choices |
| Nemotron-CC | Combine multiple quality signals and reformulate selected material | Investigate the trade-off between selectivity and usable volume |
| The Stack | Organize a large source-code collection | Preserve repository relationships and licensing metadata |
| Common Pile | Focus on openly licensed and public-domain sources | Source eligibility can guide collection from the beginning |

### 4.1 Why a quality proxy needs validation

A classifier trained to distinguish encyclopedia articles from random web pages can learn to reward formal prose. If the target is technical support, a terse error message followed by a two-line fix may be more valuable than a polished introduction. Inspect examples near the decision threshold and measure what fraction of each domain survives.

A fair comparison trains two pilot models with the same tokenizer, initialization protocol, token budget and evaluation cases. One uses the original corpus and the other uses the candidate filter. If filtering leaves too little text, record repetitions. Otherwise differences in repetition may be mistaken for differences in quality.

## 5. Count usable tokens at every stage

Assume an illustrative collection with three sources. The counts below are millions of tokens under one fixed tokenizer. Each column counts what remains after the previous operation.

| Source | Extracted | After quality review | After deduplication |
|---|---:|---:|---:|
| General web | 1,000 | 600 | 450 |
| Manuals | 100 | 90 | 45 |
| Support Q&A | 40 | 30 | 25 |
| Total | 1,140 | 720 | 520 |

Manuals retain 90% through quality review but lose half their remaining tokens during deduplication. Before acquiring more manuals, inspect whether repeated headers, translated copies or mirrored pages account for the loss. If a deduplicator removes distinct product variants, the apparent gain in efficiency can hide a coverage problem.

```python
sources = {
    "web": (1000, 600, 450),
    "manuals": (100, 90, 45),
    "qa": (40, 30, 25),
}
total = sum(row[-1] for row in sources.values())
assert total == 520
for name, (raw, reviewed, unique) in sources.items():
    assert 0 <= unique <= reviewed <= raw
    print(name, round(unique / raw, 3), round(unique / total, 3))
```

Support Q&A retains 62.5% of its initial volume but contributes only 4.8% of the final tokens. Retention answers how much survived within a source. Share answers how often the source appears if each retained token is sampled equally. Lecture 14 changes that second quantity deliberately.

## 6. From documents to supervised examples

### 6.1 Split families before generating variants

Start with a source policy and identify translations, revisions, summaries and examples derived from it. Assign the family to one partition before generating paraphrases. Give every derived example its parent's family ID. A random split after generation can make a test question look new even though its answer appeared repeatedly in training.

Choose a split that matches the intended claim. A family holdout measures transfer to unfamiliar policies. A time split measures performance on later versions. To test whether the assistant uses new evidence, include the new passage in the evaluation prompt and keep the corresponding answer out of training.

### 6.2 Construct examples that expose missing evidence

For the annual-plan table, write three cases. The first states that the purchase was a regular annual subscription. The second changes only the purchase type to promotional. The third omits the purchase type. A good response to the third case explains the condition or asks a clarifying question. Training only on fully specified cases can teach a model to supply an answer even when the necessary fact is missing.

For each case, preserve the question, evidence passage, answer, evidence location and grading rule. Count supervised answer tokens separately from prompt tokens. A thousand long articles with one-word labels provide a very different learning signal from a thousand worked explanations.

## 7. Exercises and worked answers

**Can two corpora with equal token counts have different information content?** Yes. A collection of ten copies of one manual has the same volume as ten different manuals of equal length. Inspect duplicate groups and coverage of distinct procedures before comparing volume.

**Which archive representation should support a study of broken table extraction?** Start from WARC to recover the HTML and compare alternative parsers. Use WET as a baseline. WAT can help select pages by metadata but cannot restore the table structure.

**A model performs well on English manuals and poorly on Chinese FAQs. What should be measured first?** Break the collection ledger down by language and document type. Check extraction quality, filter retention, unique tokens, sampled tokens and held-out error rates. A drop at extraction calls for a different fix than a drop at sampling.

## Course materials and further reading

[Lecture recording](https://www.youtube.com/watch?v=-qm0ln33G24) · [Lecture trace](https://cs336.stanford.edu/lectures/?trace=lecture_13) · [Teaching code](https://github.com/stanford-cs336/lectures/blob/main/lecture_13.py)

[Common Crawl data overview](https://commoncrawl.org/get-started) · [DataComp-LM](https://arxiv.org/abs/2406.11794) · [FineWeb](https://arxiv.org/abs/2406.17557)
