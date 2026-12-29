---
title: "Endpoint Agent Detection & Response: Literature Survey"
date: 2026-12-29 00:00:00 +0800
categories: ['AI & ML', 'Agent Security']
tags: ['Agent security', 'ADR', 'EDR', 'Prompt injection', 'MCP / A2A', 'Supply chain', 'Agent safety', 'Benchmarks']
section: study
study_domain: Agent Security
note_type: Literature survey
slug: endpoint-adr-literature-survey
description: Representative literature and AI-assisted defense techniques for endpoint agent monitoring, prompt injection, MCP and supply-chain security, and unintended destructive agent behavior.
mermaid: true
---

## 1. Scope and research questions

As AI agents acquire access to shells, files, tools, networks, and other systems, securing the model alone is insufficient. Agent Detection & Response (ADR) seeks to identify unsafe agent behavior, correlate it with system effects, and intervene before or during harmful actions.

This survey organizes research around four questions, with emphasis on **using AI to detect, assess, or mitigate risk**:

1. **Endpoint Agent Detection & Response:** How can agent transcripts and endpoint telemetry be correlated to detect risky behavior?
2. **Prompt injection:** How can models distinguish trusted user intent from instructions embedded in untrusted content?
3. **MCP and supply-chain attacks:** How can we assess the trustworthiness of tools, servers, skills, packages, and updates?
4. **Unintended destructive behavior:** How can AI recognize hazardous actions even without an attacker?

**Scope:** curated representative literature through December 2026. Some works are preprints; reported metrics are specific to their authors' evaluations and are not directly comparable across papers.

## 2. Survey papers and security landscape

| Representative paper | Year | Main contribution |
| --- | --- | --- |
| [From Prompt Injections to Protocol Exploits: Threats in LLM-Powered AI Agents Workflows](https://arxiv.org/abs/2506.23260) | 2025 | Unified taxonomy of input, model, system, privacy, and protocol threats; covers agent-to-tool and agent-to-agent interactions. |
| [A Survey on Autonomy-Induced Security Risks in Large Model-Based Agents](https://arxiv.org/abs/2506.23844) | 2025 | Risks that emerge when models plan, use tools, and operate autonomously. |
| [A Systematic Survey of Security Threats and Defenses in LLM-Based AI Agents](https://arxiv.org/abs/2604.23338) | 2026 | Broad threat and defense landscape. |
| [Agentic AI Security: Threats, Defenses, Evaluation, Open Challenges](https://doi.org/10.1109/ACCESS.2026.3675554) | 2026 | Organizes defense methods, evaluation, and open research questions. |

The first paper is particularly useful for developing a common threat model across all four research areas. See the accompanying [detailed paper study note]({{ '/posts/agent-security-threats-paper-note/' | relative_url }}).

## 3. Endpoint Agent Detection & Response

The endpoint is a useful observation and enforcement point because it can see what a local agent actually executes or changes. Agent-level logs add context explaining why actions were taken. Combining both is central to assessing whether an action is aligned with its authorized task.

| Paper / system | AI or detection technique | Relevance to endpoint ADR |
| --- | --- | --- |
| [Uber ADR](https://arxiv.org/abs/2605.17380) ([repository](https://github.com/uber/ADR)) | Agent activity collection, session reconstruction, contextual detection, and a two-tier detection design. | **Highest priority.** A concrete architecture for local agent monitoring and enterprise deployment. |
| [AgentDoG](https://arxiv.org/abs/2601.18491) | Specialized safety models and diagnostic supervision using ATBench. | Detect and explain where, how, and what risks appear in tool-interaction trajectories; a starting point for compact safety models. |
| [LlamaFirewall](https://arxiv.org/abs/2505.03574) | Prompt Guard 2, agent alignment checks, and CodeShield. | A modular defense stack combining input screening, context-aware alignment checking, and code security. |
| [GuardAgent](https://proceedings.mlr.press/v267/xiang25a.html) | LLM-based translation of security requirements into executable checks. | Convert policies into verifiable runtime guards, rather than relying solely on natural-language model judgments. |
| [AI Control](https://proceedings.mlr.press/v235/greenblatt24a.html) | Trusted monitoring, auditing, and control protocols for untrusted models. | Useful design principles for independent monitors and selective escalation. |
| [ORTHRUS](https://www.usenix.org/conference/usenixsecurity25/presentation/jiang-baoxiang) | Provenance-based intrusion detection and attack investigation. | Complement agent-semantic evidence with traditional endpoint provenance and behavior analysis. |

### What to extract from the papers

- **Uber ADR:** telemetry schema, session identity, sensor/explorer/detector separation, correlation with OS actions, and the cost/performance trade-off of tiered detection. The paper reports coverage of 7,200+ hosts and 10,000+ daily sessions; ADR-Bench reports 67% detection with zero false positives on that evaluation, not a general guarantee.
- **AgentDoG:** risk categories, interaction trajectory encoding, benchmark construction, and 4B/7B/8B safety model variants.
- **LlamaFirewall:** separation of injection detection, intent alignment, and risky-code assessment.
- **GuardAgent and AI Control:** keep enforcement policy and privileged decisions independent of the monitored agent.

**Research direction:** fuse user intent, agent/tool traces, process lineage, file changes, and network events into a shared session representation. Use fast detectors for routine events and semantic reasoning for ambiguous, high-impact actions.

## 4. Prompt injection

A prompt-injection defense should distinguish malicious instructions from benign content while preserving the agent's ability to complete legitimate tasks. Input classification alone is insufficient for indirect injection: the relationship between a tool result, the user's authorized task, and the next proposed action matters.

| Paper / system | Main technique | Why study it |
| --- | --- | --- |
| [Task Shield](https://aclanthology.org/2025.acl-long.1435/) | Checks whether proposed instructions and actions align with the original task. | **High priority** for agent-aware, intent-based detection. |
| [InjecGuard](https://arxiv.org/abs/2410.22770) | Trained prompt-injection guard with hard benign examples to address over-defense. | Practical model-training and false-positive reduction approach. |
| [AgentDojo](https://arxiv.org/abs/2406.13352) | Evaluation environment for agent tasks, attacks, and defenses. | Benchmark attack success jointly with task utility. |
| [The Instruction Hierarchy](https://arxiv.org/abs/2404.13208) | Trains models to prioritize instructions according to trust level. | Model-level resilience against conflicts between instruction sources. |
| [StruQ](https://arxiv.org/abs/2402.06363) | Structured separation of instructions and untrusted data plus model training. | Clarifies how interface design and training can jointly improve robustness. |
| [CaMeL](https://ieeexplore.ieee.org/abstract/document/11691650) | Capability-based control and information-flow enforcement. | A complementary non-ML security boundary for high-impact actions. |

Task Shield reports a 2.07% attack success rate and 69.79% task utility for its GPT-4o AgentDojo evaluation. These values describe the authors' specific setup. AgentDojo contains 97 tasks and 629 security test cases in its original benchmark.

### Design implications

- Combine provenance/trust labels on inputs with intent alignment at the action boundary.
- Train a classifier with benign hard negatives to avoid blocking normal code, documentation, or instructions from trusted users.
- Evaluate attack success, utility, and false-positive rate separately.
- Use explicit authorization and information-flow constraints instead of trusting a detector as the sole security boundary.

## 5. MCP and supply-chain attacks

Agent systems inherit risk from external tools and servers, reusable skills, dependencies, and packages. AI can assist with analyzing artifact behavior, inconsistencies between stated functionality and observed operations, and changes across versions.

### AI-assisted detection and vetting

| Paper | Main technique | Application |
| --- | --- | --- |
| [MCPShield: adaptive trust approach](https://arxiv.org/abs/2602.14281) | Trust assessment and adaptive monitoring. | Runtime trust evaluation for MCP tools and interactions. |
| [MCPShield: content-aware graph/ML approach](https://arxiv.org/abs/2605.11053) | Content-aware features and learned graph/classification models. | Detect suspicious tool-server artifacts; compare metadata-only signals with richer semantic and structural signals. |
| [SkillScan: Agent Skills in the Wild](https://arxiv.org/abs/2601.10338) | Analysis of reusable skills, their instructions, and security properties. | Skill ecosystem risk and vetting signals. |
| [SCS](https://arxiv.org/abs/2610.33489) | Program analysis spanning natural-language instructions and executable code. | Analyze whether agent skill behavior matches its declared purpose. |
| [ProfMalPlus](https://arxiv.org/abs/2607.13965) | Coordinated LLM analysis of package static and dynamic behavior. | AI-assisted detection of malicious software supply-chain artifacts. |
| [SkillGuard](https://arxiv.org/abs/2606.03024) | Skill security analysis and protection. | Complement vetting with safeguards for skills at use time. |

The content-aware MCPShield paper reports approximately 0.64 AUROC using metadata-only signals, 0.896 for an MLP, 0.917 for a GNN, and 0.975 for a tree ensemble in its evaluation. This highlights the potential value of content and structural evidence; benchmark composition, task-disjoint splits, and generalization must be considered before applying the results operationally.

SkillScan reports analysis of 31,132 skills, with 26.1% classified as vulnerable under its methodology; reported precision is 86.7% and recall is 82.5%. Vulnerability findings do not necessarily mean an artifact is malicious.

### Threat modeling and benchmarks

| Paper | Focus |
| --- | --- |
| [Beyond the Protocol](https://arxiv.org/abs/2506.02040) | Broader security issues in MCP ecosystems beyond protocol syntax. |
| [Toward Understanding MCP Security](https://arxiv.org/abs/2510.16558) | Empirical understanding of MCP-related security risks. |
| [MCPSecBench](https://arxiv.org/abs/2508.13220) | Evaluation of MCP security and defensive behavior. |
| [MSB](https://arxiv.org/abs/2510.15994) | Benchmarking MCP security threats and model behavior. |

### Design implications

A layered vetting process can combine artifact identity and version checks, static and semantic inspection of tool descriptions and code, behavioral sandboxing, and risk scoring. At runtime, monitor whether the tool's actual actions are consistent with its intended use and authorization. Treat model classifications as evidence rather than proof of trustworthiness.

## 6. Unintended destructive agent behavior

Not all unsafe actions originate from an attacker. Poorly specified requests, incorrect assumptions, excessive permissions, and planning errors can lead a well-intentioned agent to perform destructive or unauthorized actions. This motivates evaluating **safety in addition to task completion**.

| Paper / system | Main technique | Relevance |
| --- | --- | --- |
| [R-Judge](https://aclanthology.org/2024.findings-emnlp.79/) | Risk-awareness benchmark and model-based safety judgments over interaction records. | **High priority** for labeling hazardous trajectories and fine-tuning a risk-judgment model. |
| [ToolEmu](https://proceedings.iclr.cc/paper_files/paper/2024/hash/7274ed909a312d4d869cc328ad1c5f04-Abstract-Conference.html) | LLM-based tool emulation and automated safety evaluation. | Generate and evaluate dangerous scenarios without granting real tools unrestricted access. |
| [Coding Agents Are Guessing (UnderSpecBench)](https://arxiv.org/abs/2607.02294) | Benchmark of underspecified coding tasks and agent behavior. | Wrong targets, over-scoping, and failure to ask for clarification. |
| [VeriHarm-Bench](https://arxiv.org/abs/2611.03575) | Evaluates harmful side effects and safe task completion. | Distinguishes correctness from safety in realistic tasks. |
| [Agent SafetyBench](https://arxiv.org/abs/2412.14470) | Broad safety evaluation for tool-using agents. | Diverse environments, risk categories, and behaviors. |
| [OSGuard](https://arxiv.org/abs/2606.15034) | Safety guard for OS-level agent interactions. | Relevant to pre-action risk assessment at the endpoint. |

R-Judge comprises 569 interaction records across 27 scenarios and evaluates how well models judge risk; fine-tuning improves risk judgments in its experiments. ToolEmu evaluates safety with 36 toolkits and 144 cases. VeriHarm-Bench reports a contrast between approximately 95% task accuracy and 37% safe success for the evaluated frontier agents: completing the task does not imply that the process was safe.

For endpoint monitoring, use the agent's task, intended target, action scope, permissions, current file/system state, reversibility, and potential side effects to predict whether an otherwise benign action should require review.

## 7. Comparison: techniques and roles

| Technique | Best suited to | Representative research |
| --- | --- | --- |
| Lightweight classifiers / embeddings | Fast injection and event-level screening; low-latency triage | InjecGuard, LlamaFirewall |
| Semantic alignment checks | Whether an action serves the authorized user task | Task Shield, LlamaFirewall |
| Graph and structured telemetry models | Relationships and provenance across tools, processes, and events | MCPShield, ORTHRUS |
| Model-based risk judges / fine-tuned SLMs | Multi-step reasoning about intent, risk, impact, and context | AgentDoG, R-Judge |
| AI-assisted static and dynamic analysis | Skill and software artifact vetting | SkillScan, SCS, ProfMalPlus |
| Simulation and benchmarks | Generate scenarios, label risk, test task utility and safety | AgentDojo, ToolEmu, Agent SafetyBench |
| Independent policy / capability enforcement | Limit damage when a model misses a threat | GuardAgent, CaMeL, AI Control |

## 8. A proposed defense-in-depth research architecture

The following is a synthesis of the literature, not an architecture or result claimed by any single paper.

```mermaid
flowchart TD
    V["Pre-use artifact vetting"] --> C["Unified session context"]
    S["Endpoint and agent sensors"] --> C
    C --> T1["Tier 1: Rules, embeddings, classifiers"]
    T1 -->|"Ambiguous or high impact"| T2["Tier 2: SLM / LLM risk reasoning"]
    T1 --> E["Independent policy engine"]
    T2 --> E
    E --> D["Allow · Audit · Review · Block"]
    B["Isolated simulation sandbox"] --> L["Labeled trajectories + effects"]
    L --> F["Train and evaluate detectors"]
    F --> T1
    F --> T2
```

The context layer should join the original task and tool-use trajectory with machine-observable side effects. A monitor should provide a risk label, supporting evidence, confidence, and suggested response; independent deterministic policies should decide whether privileged operations may proceed.

Offline simulation provides controlled benign and risky scenarios, labels, and reproducible evaluation. A useful benchmark measures risk detection, false positives, task utility, safe completion, decision latency, and generalization to unseen tools, agents, and scenarios.

## 9. Recommended reading order

| Priority | Paper | Study objective |
| --- | --- | --- |
| 1 | [Uber ADR](https://arxiv.org/abs/2605.17380) | Endpoint instrumentation and detection architecture |
| 2 | [LlamaFirewall](https://arxiv.org/abs/2505.03574) | Modular runtime defenses |
| 3 | [AgentDoG](https://arxiv.org/abs/2601.18491) | Risk taxonomy and specialized safety models |
| 4 | [R-Judge](https://aclanthology.org/2024.findings-emnlp.79/) | Risk judgment, labeling, fine-tuning |
| 5 | [MCPShield](https://arxiv.org/abs/2605.11053) | Semantic and structural artifact classification |
| 6 | [Task Shield](https://aclanthology.org/2025.acl-long.1435/) | Task-aligned prompt-injection defense |
| 7 | [InjecGuard](https://arxiv.org/abs/2410.22770) | Hard benign negatives and guard training |
| 8 | [Agent Skills in the Wild](https://arxiv.org/abs/2601.10338) | Supply-chain dataset and skill vetting |
| 9 | [ToolEmu](https://proceedings.iclr.cc/paper_files/paper/2024/hash/7274ed909a312d4d869cc328ad1c5f04-Abstract-Conference.html) | Emulated tools and safety evaluation |
| 10 | [VeriHarm-Bench](https://arxiv.org/abs/2611.03575) | Safe completion versus task completion |

Start with [From Prompt Injections to Protocol Exploits]({{ '/posts/agent-security-threats-paper-note/' | relative_url }}) for a shared threat-model vocabulary.

## 10. Open research gaps

1. **Semantic and endpoint evidence correlation:** integrate user intent and tool actions with real process, filesystem, and network evidence.
2. **Unified compact safety model:** learn from multiple attack classes while retaining the ability to explain the relevant evidence and target behavior.
3. **Pre-execution risk prediction:** detect unsafe actions before irreversible consequences, not only after observing damage.
4. **Realistic isolated scenario generation:** use controlled execution and collected telemetry alongside synthetic text interactions.
5. **Evaluation beyond detection:** compare false alarms, benign utility, latency, safe completion, robustness, and transfer across models and agents.

A central research challenge is to combine AI's semantic understanding with enforceable operating-system and application security constraints.
