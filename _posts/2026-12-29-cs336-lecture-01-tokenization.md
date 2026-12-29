---
title: "CS336 Lecture 1 · Overview and Tokenization"
date: 2026-12-29 00:03:00 +0800
categories: ['Large Language Models']
tags: ['CS336']
section: study
study_domain: Large Language Models
note_type: Course note
description: "Follow a mixed-language string from UTF-8 bytes to BPE tokens and check what survives fine-tuning truncation."
math: true
mermaid: true
---

**Stanford CS336 · Language Modeling from Scratch**  
**1. Overview and Tokenization** · [2. Resource Accounting]({% post_url 2026-12-29-cs336-lecture-02-resource-accounting %}) · [3. Architectures and Hyperparameters]({% post_url 2026-12-29-cs336-lecture-03-architectures-and-hyperparameters %})  
[12. Evaluation]({% post_url 2026-12-29-cs336-lecture-12-evaluation %}) · [13. Data I — Sources and Datasets]({% post_url 2026-12-29-cs336-lecture-13-data-sources %}) · [14. Data II — Filtering, Deduplication and Mixing]({% post_url 2026-12-29-cs336-lecture-14-data-processing %})

How much text fits in a 4,096-token context? The answer depends on the tokenizer and the text. Even a two-character string can take four positions.

## 1. What a language model learns

### 1.1 The learning problem

Imagine training on a collection of documents with a fixed budget of GPU hours. We need a way to turn documents into prediction problems, a network that assigns probabilities to the answers, and a way to decide whether spending more compute improves those predictions.

For a sequence of tokens, the chain rule gives

$$
P(x_1,\ldots,x_T)=\prod_{t=1}^{T} P(x_t\mid x_{<t}).
$$

This identity makes a long sequence tractable as a series of classification problems over the same vocabulary. The model produces one score, or logit, per vocabulary entry. Softmax turns those scores into probabilities. Training minimizes the average negative log probability of the observed tokens.

$$
\mathcal L=-\frac{1}{T}\sum_{t=1}^{T}\log p_\theta(x_t\mid x_{<t}).
$$

Suppose the correct tokens at three scored positions receive probabilities 0.5, 0.25 and 0.125. The probability of the continuation is their product, 1/64. The average loss is log(64)/3 = log(4) nats per token. Exponentiating gives a perplexity of 4. A single low-probability target can contribute a large share of the loss.

### 1.2 Where the course components fit

| Design decision | Experiment | Quantity to track |
|---|---|---|
| Data preparation | Change the mixture of code and prose | Held-out loss on each domain |
| Tokenization | Train two vocabularies on the same documents | Bytes per token and sequence lengths |
| Architecture | Allocate more parameters to depth or width | Loss at matched training compute |
| Systems | Change the attention implementation | Tokens per second and peak memory |
| Scaling | Divide a fixed budget between parameters and tokens | Validation loss across small pilot runs |
| Post-training | Train on instruction and response pairs | Task success and behavior on unseen prompts |

These decisions interact. A faster training kernel can buy more updates under a time limit. A tokenizer that shortens sequences changes how much raw text those updates cover. Comparing runs requires stating what was held fixed.

### 1.3 From text to training examples

A tokenizer encodes text as a sequence of integer IDs. Each ID selects a row in the embedding table. During training we shift the sequence by one position. Given IDs `[17, 42, 9, 5]`, the inputs are `[17, 42, 9]` and the targets are `[42, 9, 5]`. A causal mask lets us train on all three predictions together without revealing the answers.

For a lossless tokenizer, the first correctness test is `decode(encode(text)) == text`. Try repeated spaces, newlines, accents and mixed scripts. If the pipeline normalizes text first, the original spelling may already be lost.

## 2. Choosing the unit of text

### 2.1 Code points, visible characters and bytes

A glyph on a screen can represent several Unicode code points. For example, the accented letter é can be stored as U+00E9 or as U+0065 followed by U+0301. The two spellings can look identical and produce different byte sequences. Unicode normalization can bring them to a common form. Whether that is desirable depends on whether the application needs to reproduce the exact input.

### 2.2 Working through a mixed-language string

| Text | Unicode code point | UTF-8 bytes in hex |
|---|---|---|
| A | U+0041 | 41 |
| 貓 | U+8C93 | E8 B2 93 |

A code-point tokenizer uses two IDs for `A貓`. A raw byte tokenizer uses four. The byte vocabulary needs only 256 entries before special tokens and can represent unseen characters. For decoding, join the bytes before interpreting them as UTF-8. A token boundary can split a character.

The first byte of a three-byte UTF-8 sequence starts with the bits 1110. Continuation bytes start with 10. Removing those prefixes from E8 B2 93 leaves the payload bits 1000, 110010 and 010011. Together they form hexadecimal 8C93, the code point for 貓.

```python
s = "A貓"
raw = s.encode("utf-8")
assert list(raw) == [65, 232, 178, 147]
assert raw.decode("utf-8") == s
assert len("é") == 1 and len("e\u0301") == 2
```

### 2.3 Vocabulary coverage and compression

A word vocabulary can store a frequent word in one slot. But a new identifier such as `batch_size_8192` may have no entry. Mapping every unknown word to the same ID loses information. A byte vocabulary gives an exact fallback for unfamiliar text, and learned subwords recover some of the efficiency of whole words.

**Compression** here means UTF-8 bytes divided by token count. The code-point representation gets 2 bytes per token on this example, and raw bytes get 1. On plain ASCII both get 1. A code-point vocabulary can be expensive to cover fully and still spends five positions on a common word like `hello`.

### 2.4 When is a larger vocabulary worth it?

A vocabulary of size V and hidden width d needs V × d embedding parameters. At d = 4096, adding 32,000 entries adds 131,072,000 parameters, or 250 MiB at two bytes per weight. Sharing the input embedding and output projection lets both operations use that one table. Computing a dense distribution still requires scoring every candidate.

Now suppose the larger vocabulary reduces a document from 1,000 to 800 tokens. The number of positions processed by the feed-forward network drops by 20%. A full attention score matrix shrinks from one million to 640,000 entries. The output layer may still get more expensive. Doubling V while multiplying sequence length by 0.8 increases the number of output logits by a factor of 1.6.

## 3. Byte-pair encoding

### 3.1 Training by repeated pair counting

Start with the bytes. Suppose the training corpus contains `low` three times and `lower` twice, each treated as a separate piece.

1. Both `l o` and `o w` occur five times. Break the tie by choosing `l o`, then add `lo` to the vocabulary.
2. Merge `lo w` into `low`. The five pieces now consist of three copies of `[low]` and two of `[low, e, r]`.
3. Stop here and count. The original 19 bytes take 9 tokens, or about **2.11 bytes per token**.

At inference, apply the learned merge priorities to new text. Recounting pairs on each input would change the meaning of the vocabulary.

### 3.2 Encoding unseen text

Assign the learned units IDs 256 and 257 in training order. To encode `lowest`, first replace the bytes for l and o with 256. Then replace 256 followed by the byte for w with 257. The result is `[257, 101, 115, 116]`. The suffix survives even though the training set contained no s or t. Decoding looks up each ID's bytes, joins them and decodes the complete buffer.

Consider competing rules for a+b and b+c, in that priority order. On `abc`, merging a+b leaves `[ab, c]`. Merging b+c first leaves `[a, bc]`. Both decode correctly. Only the first respects the learned priorities. A round-trip test alone cannot establish compatibility with a pretrained model.

### 3.3 Pre-tokenization and boundaries

Pre-tokenization decides where merges are allowed. Splitting letters from digits keeps `v` and `2` separate in `v2`, however often they occur together. Preserving a leading space with a word lets the model distinguish a word at the start of a string from one after a space.

A separate issue arises when the same pair overlaps itself. In `aaa` the pair aa occurs at two adjacent offsets. Replacing from left to right produces `[aa, a]`, so the actual length drops by one. Counting candidate positions and applying non-overlapping replacements are separate operations.

## 4. Build a small tokenizer

This implementation accepts a list of already separated pieces. Each piece contributes its full frequency. Ties go to the pair with the smallest numeric IDs. Real implementations can cache pair counts and update affected neighbors instead of scanning the whole corpus at each step.

```python
from collections import Counter

def merge(ids, pair, token):
    out, i = [], 0
    while i < len(ids):
        if tuple(ids[i:i+2]) == pair:
            out.append(token)
            i += 2
        else:
            out.append(ids[i])
            i += 1
    return out

def train(pieces, steps):
    rows = [list(p.encode("utf-8")) for p in pieces]
    vocab = [bytes([i]) for i in range(256)]
    rules = []
    for _ in range(steps):
        counts = Counter(pair for row in rows
                         for pair in zip(row, row[1:]))
        if not counts:
            break
        pair = min(counts, key=lambda p: (-counts[p], p))
        token = len(vocab)
        vocab.append(vocab[pair[0]] + vocab[pair[1]])
        rules.append((pair, token))
        rows = [merge(row, pair, token) for row in rows]
    return vocab, rules

vocab, rules = train(["low"] * 3 + ["lower"] * 2, 2)

def encode_piece(s):
    ids = list(s.encode("utf-8"))
    for pair, token in rules:
        ids = merge(ids, pair, token)
    return ids

def decode(ids):
    return b"".join(vocab[i] for i in ids).decode("utf-8")

assert encode_piece("lowest") == [257, 101, 115, 116]
assert merge([97] * 3, (97, 97), 256) == [256, 97]
for sample in ["", "lowest", "A貓", "  a\nb"]:
    assert decode(encode_piece(sample)) == sample
```

The training pieces here omit separators by design. A document tokenizer must retain whitespace and punctuation in its pieces. Otherwise no decoder can restore the missing bytes.

## 5. Preparing a fine-tuning dataset

### 5.1 Control tokens and loss masks

An end-of-document ID marks a boundary. A role marker distinguishes a user's text from an assistant's reply. Reserve those IDs separately from the learned merges and decide explicitly when the encoder may interpret control strings. Literal text in a document can resemble a control string.

For a response-only objective, build the mask in the same coordinate system as the labels. Here the assistant reply is one token long.

| Input position | Next-token target | Include in loss? |
|---|---|---|
| User marker | Question | No |
| Question | Assistant marker | No |
| Assistant marker | Answer | Yes |
| Answer | End marker | Yes |

The question still influences the prediction through attention. Masking a label only removes its direct loss term. If a training framework shifts labels internally, shifting them again will train the wrong alignment.

### 5.2 A practical audit

Use the checkpoint's tokenizer, special IDs and chat template. Two vocabularies of equal size can assign entirely different meanings to ID 42. Measure token lengths **after** formatting, then inspect examples near the cutoff. If truncation removes the assistant response, the example may contribute no supervised targets.

A useful exercise is to compare the median length and fraction truncated for English prose, Chinese prose and source code. A single average compression ratio can hide which examples lose their answers.

## 6. Exercises and worked answers

**Can we compare two tokenizers by per-token perplexity?** Suppose model A spends 120 nats on 60 tokens and B spends 100 nats on 40 tokens for the same 200 bytes. A looks better per token, with 2 versus 2.5 nats. B spends fewer nats per byte, 0.5 versus 0.6. Use a shared raw corpus, consistent boundary conventions and a common unit when comparing the encoded sequence scores.

**What would a third merge learn?** After the first two merges in the example, both (low, e) and (e, r) occur twice. The code chooses (e, r) because 101 is smaller than 257. The corpus now uses seven tokens. Try changing the tie-breaker and encoding `lowering`.

**Why might tokenizing fragments separately change the result?** Encoding `lo` and `w` separately rules out the final merge. If a chunk boundary is arbitrary, encode the complete piece before dividing its IDs into training windows.

## Course materials

[Lecture 1 teaching code](https://github.com/stanford-cs336/lectures/blob/main/lecture_01.py) · [Lecture recording](https://www.youtube.com/watch?v=JuoVZkPBiKk)
