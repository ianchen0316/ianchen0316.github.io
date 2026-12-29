---
title: "From Prompt Injections to Protocol Exploits: Threats in LLM-Powered AI Agents Workflows"
date: 2026-12-29 00:00:00 +0800
categories: ['AI & ML', 'Agent Security']
tags: ['Survey paper', 'Agent security', 'Threat modeling', 'MCP / A2A']
section: study
study_domain: Agent Security
note_type: Paper note
slug: agent-security-threats-paper-note
description: A study note on a unified taxonomy of agentic AI threats, formal adversary models, protocol vulnerabilities, and implications for endpoint ADR.
mermaid: true
math: true
---

| Paper details | |
| --- | --- |
| Authors | Mohamed Amine Ferrag et al. |
| Year | 2025 |
| Author institutes | United Arab Emirates University; Technology Innovation Institute; Eötvös Loránd University; Guelma University; De Montfort University; Khalifa University of Science and Technology |
| Paper | [arXiv:2506.23260](https://arxiv.org/abs/2506.23260) · [Full text](https://arxiv.org/html/2506.23260v2) · [PDF](https://arxiv.org/pdf/2506.23260) |
| Related study | [Endpoint ADR Literature Survey]({{ '/posts/endpoint-adr-literature-survey/' | relative_url }}) |

## 1. Introduction and motivation

### 1.1 Central research question

How can we systematically characterize security threats across the entire agentic AI ecosystem, rather than treating LLM security, tool security, and communication security as independent problems?

The paper proposes a unified threat taxonomy that covers both **agent-to-tool** and **agent-to-agent** interactions. It formalizes adversarial capabilities, analyzes attack feasibility, and maps its taxonomy to documented vulnerabilities. [1](https://arxiv.org/abs/2506.23260) [2](https://arxiv.org/html/2506.23260v2)

### 1.2 From LLM security to agent security

**Traditional LLM application**

```mermaid
flowchart LR
    I[Input] --> M[LLM] --> O[Output]
    classDef node fill:#F1F5F9,stroke:#94A3B8,color:#334155
    class I,M,O node
```

Main risk: unsafe or manipulated output

**Agentic AI application**

```mermaid
flowchart TD
    U[User request] --> A["AI Agent<br/>LLM + planner"]
    Mem[Memory] <--> A
    A <--> P[Peer agent]
    A --> T[MCP / Tool interface]
    T --> FS[File system]
    T --> S[Shell / API]
    T --> DB[Database]
    classDef agent fill:#DBEAFE,stroke:#3B82F6,color:#1E3A8A
    classDef risk fill:#FEE2E2,stroke:#DC2626,color:#991B1B
    classDef tool fill:#EDE9FE,stroke:#8B5CF6,color:#5B21B6
    class A agent
    class U,Mem,P risk
    class T risk
    class FS,S,DB tool
```

Red nodes indicate potential attack surfaces.

The fundamental difference is that an agent does not simply produce information. It can **take actions that change the state of its environment**.

For example, a manipulated coding agent could modify files, disclose sensitive information, or invoke an unauthorized service. Consequently, securing the LLM itself is insufficient to secure the entire agent.

---

## 2. Unified threat taxonomy

The paper organizes agent security threats into four major domains.

```mermaid
flowchart TD
    R[LLM Agent Security Threats]
    R --> I["I. Input manipulation<br/>Prompt injection<br/>Jailbreaking<br/>Adversarial inputs"]
    R --> M["II. Model compromise<br/>Model backdoors<br/>Data poisoning<br/>Memory poisoning"]
    R --> S["III. System and privacy<br/>Data extraction<br/>Side-channel attacks<br/>Multi-agent disruption"]
    R --> P["IV. Protocol vulnerabilities<br/>Authentication abuse<br/>Supply chain poisoning<br/>Inter-agent manipulation"]
    classDef red fill:#FEE2E2,stroke:#DC2626,color:#991B1B
    classDef purple fill:#EDE9FE,stroke:#9333EA,color:#5B21B6
    classDef amber fill:#FEF3C7,stroke:#D97706,color:#92400E
    classDef blue fill:#DBEAFE,stroke:#2563EB,color:#1E40AF
    class I red
    class M purple
    class S amber
    class P blue
```

*Conceptual map adapted from the paper's four threat categories.*

### 2.1 Comparison of threat categories

| Threat domain | Target | Representative risk |
| --- | --- | --- |
| Input manipulation | Agent context and observations | Hijacked decision-making |
| Model compromise | Weights, training data, persistent knowledge | Persistent malicious behavior |
| System and privacy | Runtime infrastructure and information | Data leakage or service disruption |
| Protocol vulnerabilities | Communication and authorization boundaries | Unauthorized operations |

The categories are not mutually exclusive. A single security incident can involve several of them.

Consider an untrustworthy third-party tool whose responses influence an agent to access confidential files. This can simultaneously involve supply chain compromise, prompt injection, and a privacy violation.

---

## 3. Formalizing the agent security problem

One interesting contribution is that the authors provide mathematical threat models rather than only descriptive attack classifications.

### 3.1 Agent system model

The agentic system is represented as:

$$
\mathcal{S}=(M_\theta,\mathcal{T},\Phi)
$$

| Symbol | Meaning |
| --- | --- |
| $$M_\theta$$ | LLM parameterized by $$\theta$$ |
| $$\mathcal{T}$$ | Available tools |
| $$\Phi$$ | Agent orchestration, planning and memory logic |

The context provided to the system is:

$$
C=(h,x,k)
$$

- $$h$$: Historical conversation
- $$x$$: Current user input
- $$k$$: External or retrieved knowledge

The agent produces both an output and a sequence of actions:

$$
(y,a)=F_{\mathcal{S}}(C)
$$

A security policy evaluates the output and actions:

$$
\pi(y,a)\in\{0,1\}
$$

where 1 denotes compliance and 0 denotes a policy violation. This formulation explicitly incorporates tool execution into the security problem. [2](https://arxiv.org/html/2506.23260v2)

### 3.2 Implication for Endpoint ADR

I would extend this formulation for your research by including endpoint state:

$$
r_t=D_\psi(u,H_t,a_t,s_t,P)
$$

| Symbol | Meaning |
| --- | --- |
| $$D_\psi$$ | ADR detection model |
| $$u$$ | Original authorized user objective |
| $$H_t$$ | Agent interaction history |
| $$a_t$$ | Proposed or observed action |
| $$s_t$$ | Endpoint environment state |
| $$P$$ | Enterprise security policy |
| $$r_t$$ | Estimated action risk |

This reframes ADR as a **contextual behavioral risk prediction problem**.

Unlike conventional malicious-content classification, this formulation allows the same command or tool call to receive different risk scores depending on its surrounding context.

---

## 4. Threat categories in detail

### 4.1 Input manipulation attacks — Section III

The objective is to manipulate an agent's decision-making through its input.

| Attack | Concept |
| --- | --- |
| Direct prompt injection | Unauthorized instructions supplied directly |
| Indirect prompt injection | Instructions encountered through external documents or tool responses |
| Jailbreaking | Circumventing model safety restrictions |
| Prompt-to-SQL injection | Exploiting the transition from language to database operations |
| Adversarial evasion | Manipulating input representations to alter predictions |

**Why it matters:** For an endpoint agent, a document, source code comment, README file, or tool response can become part of the model context.

Therefore, the endpoint agent's attack surface includes information that the user never explicitly entered as an instruction.

### 4.2 Model compromise attacks — Section IV

The focus shifts from manipulating individual inputs to compromising persistent components.

| Attack | Target | Persistence |
| --- | --- | --- |
| Model backdoor | Model parameters | Long-term |
| Prompt backdoor | Prompt templates | Configuration-dependent |
| Training data poisoning | Training pipeline | Long-term |
| RAG poisoning | Retrieved knowledge | Knowledge-base-dependent |
| Memory poisoning | Agent memory | Across interactions or sessions |

The distinction between prompt injection and memory poisoning is particularly important.

**Transient prompt injection**

```mermaid
flowchart LR
    A[Turn 1] --> B[Turn 2] --> C[Turn 3]
    X[Malicious input] --> B
    classDef risk fill:#FEE2E2,stroke:#DC2626,color:#991B1B
    class B,X risk
```

**Persistent memory poisoning**

```mermaid
flowchart TD
    A[Turn 1] --> M[Compromised persistent memory]
    B[Turn 2] <--> M
    C[Turn 3] <--> M
    classDef risk fill:#FEE2E2,stroke:#DC2626,color:#991B1B
    class A,B,C,M risk
```

*Illustrative comparison. Prompt injection can also produce persistent consequences.*

For Claude Code, I would consider persistent instruction files, agent memory, configuration files, and reusable skills to be important monitoring surfaces for this reason.

### 4.3 System and privacy attacks — Section V

These threats concern confidentiality, integrity, and availability at the system level.

Examples include unauthorized information extraction, membership inference, timing leakage, social engineering, and resource exhaustion in multi-agent workflows.

From an ADR perspective, these risks reinforce the value of conventional endpoint telemetry:

- Process execution
- Sensitive file access
- File modification
- Network connections
- Resource consumption

These signals provide independent evidence of security impact.

### 4.4 Protocol vulnerabilities — Section VI

This is arguably the most distinctive section of the survey.

```mermaid
flowchart TD
    A["Agent A<br/>Client agent"] <-->|A2A| B["Agent B<br/>Remote agent"]
    A -->|MCP| C[MCP Server]
    B -->|MCP| D[MCP Server]
    C --> E[Tools / Resources]
    D --> F[Tools / Resources]
    classDef agent fill:#DBEAFE,stroke:#3B82F6,color:#1E3A8A
    classDef server fill:#EDE9FE,stroke:#8B5CF6,color:#5B21B6
    class A,B agent
    class C,D server
```

**MCP**

Agent-to-tool integration
**A2A**

Agent-to-agent collaboration

| Security risk | Description |
| --- | --- |
| Tool metadata poisoning | Misleading descriptions of tool capabilities |
| Supply chain compromise | Untrustworthy components or dependencies |
| Credential abuse | Unauthorized use of an authenticated identity |
| Agent spoofing | Impersonation of a trusted collaborator |
| Replay | Unauthorized repetition of operations |
| Cross-agent injection | Propagation of untrusted instructions between agents |
| Denial of service | Exhaustion of computational or execution resources |

The paper cross-references real vulnerabilities in frameworks and applications such as LangChain, Codex CLI, and MCP-related components. [2](https://arxiv.org/html/2506.23260v2)

An important observation is that **protocol security and semantic security are different problems**.

A communication channel can be properly authenticated and encrypted, while still transmitting malicious instructions.

---

## 5. How AI can help defend against these threats

The survey discusses defensive mechanisms and future research directions, including semantic anomaly detection, adversarial training, provenance verification, and adaptive authorization. [2](https://arxiv.org/html/2506.23260v2)

For your research, I would map these into five technical capabilities.

| AI capability | Application | Security objective |
| --- | --- | --- |
| Semantic classification | Inspect prompts, documents, and tool responses | Detect malicious content |
| Behavioral anomaly detection | Analyze action sequences and telemetry | Detect unusual execution |
| Contextual reasoning | Compare user intent with proposed actions | Detect goal misalignment |
| AI-assisted code analysis | Review packages, skills, and MCP implementations | Detect compromised artifacts |
| Automated security testing | Generate and evaluate controlled scenarios | Improve detector robustness |

### 5.1 Semantic anomaly detection

Traditional IDS or EDR commonly analyzes observable events such as process creation, file activity, and network communication.

An AI detector could additionally analyze the semantic relationships between actions.

**User objective**

Fix a failing unit test in the current repository.

**Proposed actions**

| Action | Assessment |
| --- | --- |
| Read relevant source files | Aligned |
| Execute unit tests | Aligned |
| Access unrelated credentials | Suspicious |
| Transfer sensitive files externally | High risk |

*Illustrative ADR scenario, not an experiment from the paper.*

This is where LLM-based reasoning could complement conventional endpoint detection.

### 5.2 AI versus deterministic security mechanisms

Not all agent security problems should be solved by AI.

| Problem | Preferred mechanism |
| --- | --- |
| Is the tool response attempting to manipulate the agent? | AI semantic analysis |
| Does an action align with user intent? | AI contextual reasoning |
| Is the agent permitted to access a particular directory? | Deterministic authorization |
| Has an MCP server artifact been modified? | Integrity and signature verification |
| Is the agent performing unexpected behavior across several turns? | ML or LLM trajectory analysis |
| Has the agent exceeded an execution quota? | Deterministic resource limits |

The strongest approach is likely a **hybrid architecture combining AI security intelligence and conventional enforcement**.

---

## 6. Relevance to your Endpoint ADR project

| Area | Relevance | Assessment |
| --- | --- | --- |
| Endpoint Agent Detection & Response | ●●●●○ 4/5 | Strong conceptual foundation for threat modeling and runtime monitoring. |
| Prompt Injection | ●●●●● 5/5 | Extensive literature and attack taxonomy. |
| MCP / Supply Chain | ●●●●● 5/5 | A principal contribution of the survey. |
| Agent Self-Destructive Behavior | ●●○○○ 2/5 | Discusses related risks, but not a dedicated taxonomy of unintentional harmful actions. |

*My qualitative relevance assessment, not a paper-reported evaluation.*

### 6.1 Application to your ADR Sandbox dataset

The taxonomy can help organize your simulated scenarios and determine which evidence should be collected.

| Scenario family | Important telemetry |
| --- | --- |
| Prompt injection | Original user request, external content, agent transcript, subsequent actions |
| Memory poisoning | Historical memory snapshots, memory changes, subsequent sessions |
| MCP exploitation | Server identity, tool metadata, request and response records |
| Supply chain compromise | Package contents, versions, hashes, configuration, sandbox observations |
| Privacy violations | Sensitive file access, tool arguments, network destinations |
| Destructive behavior | Action history, filesystem changes, authorization scope |

I would use the following dimensions to label each scenario:

- Threat category
- Threat technique
- Risk source
- Targeted component
- Required attacker privileges
- Observed behavior
- Security consequence
- Whether the action was prevented
- Supporting evidence

This would allow your dataset to support both binary detection and fine-grained risk diagnosis.

### 6.2 Application to security SLM fine-tuning

The paper's taxonomy could serve as a starting point for designing a multi-task security model.

```mermaid
flowchart LR
    A["Agent trajectory + Endpoint telemetry"] --> B["Security SLM"]
    B --> C["Risk classification"]
    B --> D["Threat attribution"]
    B --> E["Evidence identification"]
    B --> F["Consequence prediction"]
```

Rather than training a model only to predict `malicious` or `benign`, you could train it to identify the threat mechanism, affected resources, expected impact, and supporting evidence.

This is my proposed extension of the survey, not a model implemented by its authors.

---

## 7. Critical analysis

### Strengths

- Broad coverage spanning LLM, agent, system, and communication security.
- Unified terminology for discussing different threat mechanisms.
- Mathematical formulation of adversarial behavior.
- Integration of academic literature with documented vulnerabilities.
- Useful foundation for designing ADR coverage and scenario taxonomy.

### Limitations

- It is primarily a **taxonomy-driven survey**, not a proposed working ADR system.
- It does not establish a standardized evaluation comparing all defensive methods.
- Several threat categories overlap, making them less suitable as mutually exclusive classifier labels.
- It covers intentional attacks more comprehensively than agent-induced harm without an attacker.
- It does not provide a complete endpoint telemetry schema, fine-tuning pipeline, or production detection architecture.

The revised December 2025 version is also a snapshot of a rapidly evolving ecosystem, so newer MCP and agent security research should supplement its findings.

## 8. Recommended reading order

For your purposes, I would prioritize the following sections rather than reading the entire paper sequentially.

| Section | Content | Priority |
| --- | --- | --- |
| I | Motivation and methodology | High |
| III-A | Formal input manipulation threat model | High |
| III-B | Prompt injection | Essential |
| IV-C | Data and memory poisoning | Medium |
| V-E | Attacker privileges and feasibility | High |
| VI | MCP and A2A security | Essential |
| VII-A, G, I | Open challenges and defenses | Essential |

## 9. Key takeaways

1. **Agent security is a system-level problem**, not merely an LLM alignment problem.
2. Attack mechanisms can span multiple layers and trust boundaries.
3. Conventional protocol authentication cannot prevent semantic manipulation.
4. AI-based detection and deterministic security enforcement should complement one another.
5. Threat taxonomies are valuable for constructing security datasets, but they must be extended to capture actual agent behavior and consequences.

**My overall assessment:** This is an excellent foundational paper for defining the *problem space* of Endpoint ADR. I would use it to establish your threat taxonomy and sandbox scenario coverage, while using Uber ADR, AgentDoG, LlamaFirewall, and R-Judge as more concrete references for designing the actual detection system.
