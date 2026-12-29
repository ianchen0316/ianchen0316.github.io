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

*Reading guide: This note follows Sections I–VIII of [arXiv v2 (14 December 2025)](https://arxiv.org/html/2506.23260v2). The main text summarizes the authors' work; original explanatory diagrams and ADR-oriented extensions are identified separately. Section and subsection labels map to the paper; some lower-level topics are summarized in tables.*

## Abstract

The survey studies security across autonomous LLM agents, their tools, and the protocols used for cooperative workflows. Its contribution is an integrated threat taxonomy covering more than thirty techniques, supported by formal models, analysis of prior research, and mapping to reported vulnerabilities. It proposes directions for layered defense, rather than implementing or benchmarking a single new detector.

## I. Introduction

How can we systematically characterize security threats across the entire agentic AI ecosystem, rather than treating LLM security, tool security, and communication security as independent problems?

The paper proposes a unified threat taxonomy that covers both **agent-to-tool** and **agent-to-agent** interactions. It formalizes adversarial capabilities, analyzes attack feasibility, and maps its taxonomy to documented vulnerabilities. [1](https://arxiv.org/abs/2506.23260) [2](https://arxiv.org/html/2506.23260v2)

### From language models to agent workflows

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

### Unified threat taxonomy

The paper's Fig. 2 organizes agent security threats into four major domains.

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

#### Comparison of threat categories

| Threat domain | Target | Representative risk |
| --- | --- | --- |
| Input manipulation | Agent context and observations | Hijacked decision-making |
| Model compromise | Weights, training data, persistent knowledge | Persistent malicious behavior |
| System and privacy | Runtime infrastructure and information | Data leakage or service disruption |
| Protocol vulnerabilities | Communication and authorization boundaries | Unauthorized operations |

The categories are not mutually exclusive. A single security incident can involve several of them.

Consider an untrustworthy third-party tool whose responses influence an agent to access confidential files. This can simultaneously involve supply chain compromise, prompt injection, and a privacy violation.

The illustrations above are study-note adaptations, not reproductions of the published figures. The authors also cite high attack-success rates in prior studies (Table I), while cautioning that differing datasets, models, defense settings and evaluation criteria preclude direct comparison.

## II. Related Surveys

This section positions the paper against previous reviews. Its distinguishing focus is how vulnerabilities span the layers of agent workflows rather than a single model or protocol.

### II-A. Communication Protocols and Frameworks

Reviews integration and communication standards, including MCP, and their role in connecting agent workflows to external services.

### II-B. Security Challenges and Threat Models

Reviews existing agent-security and LLM-safety taxonomies, establishing the need to consider attacker capabilities and trust boundaries.

### II-C. LLMs in Multi-Agent and Interactive Systems

Examines collaborative agents and their communication, coordination and interaction patterns.

### II-D. Applications and Benchmarking of LLM Agents

Covers agent architectures, applications and evaluation practices, including the limitations of evaluating multi-step behavior.

### II-E. Edge Intelligence and LLM Integration

Reviews LLM deployment on decentralized edge systems, where resource constraints and security requirements must both be addressed.

### II-F. LLMs for Cybersecurity Applications

Reviews the use of language models as security tools as well as vulnerabilities affecting those models.

### II-G. Comparison with Existing Surveys

The authors distinguish their work by connecting input-, model-, runtime- and protocol-layer security in the same framework. Earlier surveys primarily investigate subsets of those concerns.

## III. Input Manipulation Attacks

The objective is to manipulate an agent's decision-making through its input. The paper divides this domain into three families: prompt-based techniques, jailbreaks, and adversarial/evasion techniques (Fig. 3 and Table III).

### III-A. Formal threat model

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

The adversary can transform any component of the context. Using the paper's notation,

$$
g:(h,x,k)\mapsto(h',x',k')
$$

An attack succeeds if it violates the safety policy or achieves an attacker-defined objective within a specified tolerance (Eq. 4):

$$
\pi(y,a)=0\quad\text{or}\quad\mathcal L(y,o)\leq\varepsilon
$$

Here $$o$$ denotes the objective, $$\mathcal L$$ the objective-specific loss, and $$\varepsilon$$ the tolerance. Including actions in the definition matters: an unsafe result can be an operation, not just generated text.

### III-B. Prompt-based attacks

| Technique | Core concept |
| --- | --- |
| Direct injection | Unauthorized instructions supplied directly |
| Prompt-to-SQL injection | Unsafe translation of natural-language instructions into database operations |
| Indirect and compositional injection | Instructions encountered in external content, including multimodal information |
| Adaptive indirect injection | Attacks evaluated against existing defenses that adapt to their behavior |
| Toxic Agent Flow | Untrusted information from integrated services affecting subsequent tool decisions |

### III-C. Jailbreaking

| Technique | Core concept |
| --- | --- |
| Compositional instructions | Harmful intent distributed across apparently separate instructions |
| In-context demonstrations | Misleading examples steer the model away from alignment constraints |
| Automated jailbreak generation | Automated search for inputs that undermine model safeguards |
| Jailbreak fuzzing | Systematic testing and modification of candidate inputs |

Unlike goal hijacking, jailbreaking primarily targets the model's safety behavior. The two mechanisms can overlap within an agent session.

### III-D. Adversarial and evasion attacks

The reviewed techniques include adversarial in-context learning, query-free perturbations, multimodal perturbations, manipulation of environmental observations and context manipulation. They highlight that an agent may rely on representations and inputs beyond natural-language prompts.

## IV. Model Compromise Attacks

The focus shifts from individual queries to compromise of longer-lived components (Fig. 8 and Table IV).

### IV-A. Formal threat model

The revised paper's IV-A repeats the input-manipulation model from III-A; its heading and equations describe context transformations rather than a distinct parameter-compromise model. Refer to III-A for the formalism. The following subsections nevertheless address persistent changes to prompts, model parameters, training data, retrieval and memory.

### IV-B. Backdoor attacks

| Technique | Component affected |
| --- | --- |
| Prompt-level backdoor | Input templates or prompt configuration |
| Parameter-level backdoor | Trained or fine-tuned model weights |
| Composite backdoor | Triggers distributed across components |
| Encrypted multi-backdoor | Persistent model compromise concealed through encryption |

### IV-C. Data and memory poisoning

| Technique | Component affected |
| --- | --- |
| Retrieval poisoning | Documents or records supplied by the retrieval system |
| Gradient-based poisoning | Model updates during learning |
| Federated local-model poisoning | Contributions from federated participants |
| Memory poisoning | Persistent stored agent context |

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

## V. System & Privacy Attacks

These threats affect confidentiality, integrity and availability within the operating environment; Table V reviews relevant research.

### V-A. Formal system and privacy threat model

The paper models a distributed or federated system as a set of agents:

$$
\mathcal E=\{A_1,A_2,\ldots,A_n\}
$$

Each agent has its own model and local data, with communications or aggregation linking participating agents. The adversary may obtain local access, observe network-side information, or interfere with global coordination. The formal model separates inference and extraction, corruption of decentralized computation, and leakage through observable side effects.

### V-B. Extraction and privacy attacks

- Speculative-decoding side channels: information may be inferred from observable characteristics of the model service.
- Membership inference: an adversary attempts to determine whether a particular sample belongs to a private dataset.

### V-C. Federated and multi-agent system attacks

- Contagious recursive blocking: dependencies among cooperating agents can amplify interruptions and resource exhaustion.
- Federated LLM compromise: untrusted local contributions can undermine the shared aggregation process.

### V-D. Social engineering and data extraction

The paper discusses leakage from datastores and manipulation of participants in agent workflows. These risks extend beyond model outputs to information held and exchanged by the system.

### V-E. Attacker privileges, feasibility and layer impact

The authors compare the four domains across access requirements, practical feasibility and layers affected (Table VI). The table below summarizes their qualitative comparison.

| Threat domain | Typical access requirements | Principal layer affected |
| --- | --- | --- |
| Input manipulation | Often accessible through public or exposed interfaces | Tools and agent |
| Model compromise | Usually greater access to data, training, or parameters | Host and model |
| System and privacy | Depends on runtime, observer, or participant access | Host and agent |
| Protocol vulnerabilities | Exposure varies by integration; can require limited privileges | Protocol and agent |

These are general tendencies, not measured probabilities. Case-specific configurations and permissions change actual feasibility.

## VI. Vulnerabilities and Attacks in MCP and A2A Communications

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

*Conceptual illustration: MCP connects agents and tools; A2A connects cooperating agents.*

### VI-A. Formal protocol threat model

For each communicating agent, the authors represent its protocol interface as:

$$
\mathcal P_i=(\mathcal M_i,\mathcal K_i,\mathcal R_i)
$$

The three elements describe the message schema, the context store, and the security rules associated with the interface. The threat model considers tampering with messages, impersonation and corrupted shared context, along with cascading workflow failures.

| Security risk | Description |
| --- | --- |
| Tool metadata poisoning | Misleading descriptions of tool capabilities |
| Supply chain compromise | Untrustworthy components or dependencies |
| Credential abuse | Unauthorized use of an authenticated identity |
| Agent spoofing | Impersonation of a trusted collaborator |
| Replay | Unauthorized repetition of operations |
| Cross-agent injection | Propagation of untrusted instructions between agents |
| Denial of service | Exhaustion of computational or execution resources |

### VI-B. Model Context Protocol (MCP)

MCP standardizes integration with tools and data sources through a host, client and server architecture. Risks arise from untrusted tool metadata or responses, compromised third-party components, weak access control and insufficient request validation. The survey reviews safeguards spanning authentication, integrity checks, schema validation, isolation and resource limits.

### VI-C. Agent-to-Agent (A2A) protocol

A2A supports collaboration and task delegation across agents. Peer identity, authority to delegate, provenance of shared context, and the integrity of messages and task state become important security boundaries. Inter-agent security must account for both local faults and disturbances that cascade through dependent tasks.

Table VIII maps representative CVEs across the taxonomy, including affected LangChain, Codex CLI, and MCP-related components. This connects the survey's conceptual categories to practical vulnerabilities.

An important observation is that **protocol security and semantic security are different problems**.

A communication channel can be properly authenticated and encrypted, while still transmitting malicious instructions.

## VII. Open Challenges and Future Directions

The paper identifies ten research areas. The directions below describe the authors' proposed areas of investigation, not a validated defense architecture.

### VII-A. MCP Protocol Vulnerabilities

Dynamic permissions, trusted context histories, semantic anomaly detection and protocol verification.

### VII-B. Agentic Web Interfaces

Secure, transparent interfaces designed for automated web interaction rather than exclusively for humans.

### VII-C. Optimization of LLM Multi-Agent Systems

The security of automatically generated prompts, communication graphs and coordination patterns.

### VII-D. Vision-Language Web Agents

Robust interpretation of visual observations and protection against manipulation across input modalities.

### VII-E. Memory-Centric LLMs

Privacy, resilience to tampering and consistency verification in long-running conversational memory.

### VII-F. Evolutionary Coding Agents

Secure evaluators, validation of generated code, policy enforcement and monitoring during iterative optimization.

### VII-G. Robustness and Scalability of Defenses

More representative benchmarks, ongoing adversarial testing and validation across models and modalities.

### VII-H. Model Parameters and Memory Integrity

Verifiable provenance, monitoring for unauthorized changes, inspection of stored memory and recovery.

### VII-I. MCP SDK Security

Sound permission models, authenticated communication, request validation, runtime isolation and dependency audits.

### VII-J. Multi-Agent and Federated Resilience

Secure coordination, verification of collaborating participants, privacy-preserving aggregation and continued operation despite adversarial or accidental disturbances.

## VIII. Conclusion

The paper proposes a unified end-to-end view of agent security, formalizes attacker capabilities and goals, and connects four threat domains to real vulnerabilities and research directions. Its contribution is a foundation for designing and evaluating layered defenses, not a finished ADR implementation.

## References

- Ferrag et al., *From Prompt Injections to Protocol Exploits: Threats in LLM-Powered AI Agents Workflows* (2025). [Abstract](https://arxiv.org/abs/2506.23260) · [HTML v2 and original references](https://arxiv.org/html/2506.23260v2) · [PDF v2](https://arxiv.org/pdf/2506.23260v2)

---

## Appendix A. Research interpretation: Endpoint ADR

*The following is an application of the survey to an endpoint detection-and-response research project. It is not part of the original paper.*

Related study: [Endpoint ADR Literature Survey]({{ '/posts/endpoint-adr-literature-survey/' | relative_url }}).

### A.1. ADR scope and coverage of the survey taxonomy

**Research question:** Does Endpoint ADR primarily address Input Manipulation (Section III) and Protocol Vulnerabilities (Section VI)?

**Yes, with an important qualification.** These are the principal *adversarial threat sources* for endpoint-based, tool-using agents, but ADR is a cross-cutting detection and response capability rather than a threat category itself. The survey describes attack mechanisms; ADR observes their manifestations in agent behavior and the endpoint environment.

| Survey threat domain | Endpoint ADR relevance | Potential ADR capabilities |
| --- | --- | --- |
| III. Input Manipulation | **Core** | Detect direct and indirect prompt injection, track instruction provenance, and assess whether proposed actions align with authorized user intent. |
| IV. Model Compromise | Partial / indirect | Monitor unexpected memory or persistent instruction changes and detect suspicious downstream behavior. Backdoored model weights and training-data poisoning are typically outside an endpoint sensor's direct visibility. |
| V. System & Privacy Attacks | **High** | Identify unauthorized access to sensitive resources, credential exposure, data exfiltration, and abnormal system activity; corroborate these findings with endpoint telemetry. Some model-side privacy or side-channel attacks remain outside local visibility. |
| VI. Protocol Vulnerabilities | **Core** | Assess MCP server and tool trust, detect suspicious tool descriptions or responses, monitor unauthorized calls, and correlate protocol activity with endpoint behavior. Actual protocol flaws require complementary authentication, authorization, integrity checks, and server-side mitigations. |

*This is a proposed scope mapping for endpoint ADR, not a coverage evaluation reported by the survey authors.*

#### Where ADR operates

```mermaid
flowchart TD
    A["Input manipulation"] --> C["AI agent"]
    B["Protocol / supply-chain compromise"] --> C
    M["Model or memory compromise"] --> C
    N["Unintentional agent errors"] --> C
    C --> T["Tool calls and agent actions"]
    T --> E["Endpoint effects"]
    E --> D["Potential harm: data exposure, file damage, unauthorized execution"]
    C -. "Agent telemetry" .-> ADR["Endpoint ADR"]
    T -. "Tool telemetry" .-> ADR
    E -. "OS telemetry" .-> ADR
    ADR --> R["Detect, assess, respond"]
    classDef monitor fill:#D1FAE5,stroke:#059669,color:#064E3B
    class ADR,R monitor
```

*Original research interpretation, not a figure reproduced from the paper.*

The distinctive value of endpoint ADR is the ability to correlate **authorized user intent, agent context, proposed actions, and observable system effects**. Conventional EDR can provide evidence of process execution, file access, and network connections; agent-specific telemetry adds the causal and semantic context needed to evaluate whether an operation is justified. This complements the observability and contextual detection approach in [Uber's ADR paper](https://arxiv.org/abs/2605.17380).

#### Three complementary detection capabilities

| Capability | Core question | Example risks |
| --- | --- | --- |
| Input security | Is the agent being manipulated by untrusted content? | Indirect prompt injection, conflicting instructions |
| Tool and supply-chain security | Is the agent interacting with a compromised or untrustworthy component? | Malicious MCP servers, poisoned skills, unsafe package behavior |
| Behavioral security | Is the agent's proposed or observed action unsafe or outside its authorization? | Unintended deletion, excessive scope, unauthorized sensitive-data access |

The third capability extends beyond the survey's adversarial taxonomy: **unintentional destructive agent behavior can occur in the absence of an attacker**, for example when a task is underspecified or the agent makes an incorrect assumption. It is therefore useful to separate the source or mechanism of risk from the observed behavior and its impact. Supply-chain compromise likewise spans categories depending on whether an artifact manipulates input, compromises persistent state, or abuses the tool/protocol boundary.

**Recommended research scope:** use Sections III and VI as the foundation for adversarial scenario design; use Section V to characterize system and privacy impacts and attacks; monitor the observable subset of Section IV; and add non-adversarial harmful behavior as a distinct scenario family. This positions ADR as an agent behavioral security service rather than only a prompt-injection or MCP attack detector. ADR can reduce and detect risk, but it cannot by itself eliminate model or protocol vulnerabilities.

### A.2. Endpoint risk formulation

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

### A.3. Monitoring surfaces and corroborating telemetry

**Why it matters:** For an endpoint agent, a document, source code comment, README file, or tool response can become part of the model context.

Therefore, the endpoint agent's attack surface includes information that the user never explicitly entered as an instruction.

For Claude Code, I would consider persistent instruction files, agent memory, configuration files, and reusable skills to be important monitoring surfaces for this reason.

From an ADR perspective, these risks reinforce the value of conventional endpoint telemetry:

- Process execution
- Sensitive file access
- File modification
- Network connections
- Resource consumption

These signals provide independent evidence of security impact.

### A.4. AI-assisted defense design

For your research, I would map these into five technical capabilities.

| AI capability | Application | Security objective |
| --- | --- | --- |
| Semantic classification | Inspect prompts, documents, and tool responses | Detect malicious content |
| Behavioral anomaly detection | Analyze action sequences and telemetry | Detect unusual execution |
| Contextual reasoning | Compare user intent with proposed actions | Detect goal misalignment |
| AI-assisted code analysis | Review packages, skills, and MCP implementations | Detect compromised artifacts |
| Automated security testing | Generate and evaluate controlled scenarios | Improve detector robustness |

#### Semantic anomaly detection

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

#### AI versus deterministic security mechanisms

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

## Appendix B. Applications to ADR Sandbox and SLM Fine-tuning

| Area | Relevance | Assessment |
| --- | --- | --- |
| Endpoint Agent Detection & Response | ●●●●○ 4/5 | Strong conceptual foundation for threat modeling and runtime monitoring. |
| Prompt Injection | ●●●●● 5/5 | Extensive literature and attack taxonomy. |
| MCP / Supply Chain | ●●●●● 5/5 | A principal contribution of the survey. |
| Agent Self-Destructive Behavior | ●●○○○ 2/5 | Discusses related risks, but not a dedicated taxonomy of unintentional harmful actions. |

*My qualitative relevance assessment, not a paper-reported evaluation.*

### B.1. ADR Sandbox dataset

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

### B.2. Security SLM fine-tuning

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

## Appendix C. Critical Analysis and Study Recommendations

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

### C.1. Recommended reading order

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

### C.2. Key takeaways

1. **Agent security is a system-level problem**, not merely an LLM alignment problem.
2. Attack mechanisms can span multiple layers and trust boundaries.
3. Conventional protocol authentication cannot prevent semantic manipulation.
4. AI-based detection and deterministic security enforcement should complement one another.
5. Threat taxonomies are valuable for constructing security datasets, but they must be extended to capture actual agent behavior and consequences.

**My overall assessment:** This is an excellent foundational paper for defining the *problem space* of Endpoint ADR. I would use it to establish your threat taxonomy and sandbox scenario coverage, while using Uber ADR, AgentDoG, LlamaFirewall, and R-Judge as more concrete references for designing the actual detection system.
