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

How much text fits in a 4,096-token context? The answer depends on the tokenizer and the text. Even a two-character string can take four positions.

## From text to training examples

A tokenizer encodes text as a sequence of integer IDs. Each ID selects a row in the embedding table. During training we shift the sequence by one position. Given IDs `[17, 42, 9, 5]`, the inputs are `[17, 42, 9]` and the targets are `[42, 9, 5]`. A causal mask lets us train on all three predictions together without revealing the answers.

For a lossless tokenizer, the first correctness test is `decode(encode(text)) == text`. Try repeated spaces, newlines, accents and mixed scripts. If the pipeline normalizes text first, the original spelling may already be lost.

## One string, three representations

| Text | Unicode code point | UTF-8 bytes in hex |
|---|---|---|
| A | U+0041 | 41 |
| 貓 | U+8C93 | E8 B2 93 |

A code-point tokenizer uses two IDs for `A貓`. A raw byte tokenizer uses four. The byte vocabulary needs only 256 entries before special tokens and can represent unseen characters. For decoding, join the bytes before interpreting them as UTF-8. A token boundary can split a character.

**Compression** here means UTF-8 bytes divided by token count. The code-point representation gets 2 bytes per token on this example, and raw bytes get 1. On plain ASCII both get 1. A code-point vocabulary can be expensive to cover fully and still spends five positions on a common word like `hello`.

## How byte-pair encoding learns a vocabulary

Start with the bytes. Suppose the training corpus contains `low` three times and `lower` twice, each treated as a separate piece.

1. Both `l o` and `o w` occur five times. Break the tie by choosing `l o`, then add `lo` to the vocabulary.
2. Merge `lo w` into `low`. The five pieces now consist of three copies of `[low]` and two of `[low, e, r]`.
3. Stop here and count. The original 19 bytes take 9 tokens, or about **2.11 bytes per token**.

At inference, apply the learned merge priorities to new text. Recounting pairs on each input would change the meaning of the vocabulary.

Pre-tokenization decides where merges are allowed. Splitting letters from digits keeps `v` and `2` separate in `v2`, however often they occur together. Preserving a leading space with a word lets the model distinguish a word at the start of a string from one after a space.

## What I check before fine-tuning

Use the checkpoint's tokenizer, special IDs and chat template. Two vocabularies of equal size can assign entirely different meanings to ID 42. Measure token lengths **after** formatting, then inspect examples near the cutoff. If truncation removes the assistant response, the example may contribute no supervised targets.

A useful exercise is to compare the median length and fraction truncated for English prose, Chinese prose and source code. A single average compression ratio can hide which examples lose their answers.

[Lecture recording](https://www.youtube.com/watch?v=JuoVZkPBiKk)
