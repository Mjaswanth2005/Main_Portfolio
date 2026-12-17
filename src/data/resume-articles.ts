import type { ArticleData } from "@/data/articles";

const H2_CLS =
  'group relative scroll-mt-24 font-semibold tracking-tight text-l1 [&:first-child]:mt-0 mt-10 text-xl leading-tight lg:mt-12 lg:text-2xl';
const ANCHOR_CLS =
  'relative inline-block text-inherit no-underline';
const HASH_CLS =
  'hidden lg:inline lg:group-hover:opacity-100 lg:hover:text-l1 absolute top-0 right-full mr-2 text-l3 opacity-0 transition-opacity select-none';

function h2(id: string, title: string): string {
  return `<h2 id="${id}" class="${H2_CLS}"><a href="#${id}" aria-label="Copy link to ${title}" class="${ANCHOR_CLS}"><span aria-hidden="true" class="${HASH_CLS}">#</span>${title}</a></h2>`;
}

function figure(src: string, alt: string, caption?: string): string {
  return `<span data-mdx-figure="true" class="my-6 block w-full"><img src="${src}" alt="${alt}" crossorigin="anonymous" loading="lazy" decoding="async" class="block w-full h-auto cursor-zoom-in select-none border border-line bg-[rgba(var(--label-d),0.05)]" />${
    caption
      ? `<span data-mdx-caption="true" class="mt-1.5 block text-center text-[14px] leading-relaxed text-l2">${caption}</span>`
      : ""
  }</span>`;
}

export const RESUME_ARTICLES: Record<string, ArticleData> = {
  cloudsenate: {
    slug: "cloudsenate",
    title: "CloudSenate",
    updated: "May 31, 2026",
    toc: [
      { href: "#overview", id: "overview", title: "Overview", paddingLeft: 8 },
      { href: "#multi-agent", id: "multi-agent", title: "Multi-Agent Evaluation", paddingLeft: 8 },
      { href: "#provisioning", id: "provisioning", title: "Verifiable Provisioning", paddingLeft: 8 },
      { href: "#gitops", id: "gitops", title: "Self-Healing GitOps", paddingLeft: 8 },
    ],
    bodyHtml: `<header class="pt-[10vh]">
  <h1 class="font-bold text-3xl! text-l1 lg:text-5xl! leading-tight tracking-tight" style="font-variation-settings:&quot;wdth&quot; 120">CloudSenate: AI-Powered Multi-Cloud Architecture Platform</h1>
  <p class="mt-1 tabular-nums text-l2! text-sm! lg:text-base! leading-relaxed">2026</p>
  <div class="mt-2 border-line border-b"></div>
  <p class="pt-3 text-l2! text-sm! lg:text-base! leading-relaxed">Python · AWS · Terraform · Argo CD · k3s · Prometheus · Grafana</p>
</header>
${figure("/work/cloudsenate01.png", "CloudSenate Architecture Overview", "Click to inspect with WASM OKLCH backdrop")}
${h2("overview", "Overview")}
<p>CloudSenate is an AI-powered multi-cloud architecture evaluation and GitOps delivery platform built to replace guesswork in infrastructure planning with repeatable, cryptographically auditable decisions.</p>
${h2("multi-agent", "Multi-Agent Evaluation")}
<ul>
  <li>Architected a multi-agent system utilizing <strong>four specialized analytical modules</strong>—cost, security, reliability, and carbon footprint—to output weighted infrastructure recommendations.</li>
</ul>
${h2("provisioning", "Verifiable Provisioning")}
<ul>
  <li>Engineered an automated provisioning workflow combining <code>Terraform</code> execution previews, manual approval gates, and <code>SHA-256</code> cryptographic logging for verifiable decision tracking.</li>
</ul>
${h2("gitops", "Self-Healing GitOps")}
<ul>
  <li>Constructed a GitOps self-healing infrastructure featuring <code>k3s</code>, <code>Argo CD</code>, and <code>Grafana</code> monitoring paired with automated remediation runbooks and fault injection tests.</li>
</ul>`,
  },

  "ai-pm-platform": {
    slug: "ai-pm-platform",
    title: "AI-Native Product Management Platform",
    updated: "Jun 15, 2026",
    toc: [
      { href: "#overview", id: "overview", title: "Overview", paddingLeft: 8 },
      { href: "#pipeline", id: "pipeline", title: "Agentic Claude API Pipeline", paddingLeft: 8 },
      { href: "#handoff", id: "handoff", title: "Automated Spec-to-Ticket Handoff", paddingLeft: 8 },
    ],
    bodyHtml: `<header class="pt-[10vh]">
  <h1 class="font-bold text-3xl! text-l1 lg:text-5xl! leading-tight tracking-tight" style="font-variation-settings:&quot;wdth&quot; 120">AI-Native Product Management Platform</h1>
  <p class="mt-1 tabular-nums text-l2! text-sm! lg:text-base! leading-relaxed">Jun 2026 – Present</p>
  <div class="mt-2 border-line border-b"></div>
  <p class="pt-3 text-l2! text-sm! lg:text-base! leading-relaxed">Python · Claude API · Agentic LLM Pipelines · Cursor · Claude Code</p>
</header>
${figure("/work/aipm01.png", "AI-Native Product Management Pipeline", "Transcripts → Ranked Features → PRDs → Dev Tickets")}
${h2("overview", "Overview")}
<p>Designed to compress the discovery-to-engineering loop from customer research straight into agent-executable engineering tasks.</p>
${h2("pipeline", "Agentic Claude API Pipeline")}
<ul>
  <li>Designed an agentic, multi-step LLM pipeline on the <code>Claude API</code> that converts raw customer interview transcripts into structured, ranked feature recommendations, each backed by supporting reasoning.</li>
</ul>
${h2("handoff", "Automated Spec-to-Ticket Handoff")}
<ul>
  <li>Chained LLM calls to draft product requirement documents (<code>PRDs</code>) and flag downstream data model changes automatically.</li>
  <li>Added a task-splitting stage that decomposes specs into structured developer tickets that <code>Cursor</code> and <code>Claude Code</code> can act on directly, automating the spec-to-ticket handoff.</li>
</ul>`,
  },

  devguard: {
    slug: "devguard",
    title: "DevGuard: Automated DevSecOps Deployment Pipeline",
    updated: "May 20, 2026",
    toc: [
      { href: "#overview", id: "overview", title: "Overview", paddingLeft: 8 },
      { href: "#security-gates", id: "security-gates", title: "CI/CD Security Gates", paddingLeft: 8 },
      { href: "#blue-green", id: "blue-green", title: "Blue-Green Rollbacks", paddingLeft: 8 },
      { href: "#telemetry", id: "telemetry", title: "Observability & FinOps", paddingLeft: 8 },
    ],
    bodyHtml: `<header class="pt-[10vh]">
  <h1 class="font-bold text-3xl! text-l1 lg:text-5xl! leading-tight tracking-tight" style="font-variation-settings:&quot;wdth&quot; 120">DevGuard: Automated DevSecOps Deployment Pipeline</h1>
  <p class="mt-1 tabular-nums text-l2! text-sm! lg:text-base! leading-relaxed">2026</p>
  <div class="mt-2 border-line border-b"></div>
  <p class="pt-3 text-l2! text-sm! lg:text-base! leading-relaxed">Docker · Jenkins · GitHub Actions · AWS · Terraform · Ansible · Nginx</p>
</header>
${figure("/work/devguard01.png", "DevGuard Pipeline Architecture", "Static analysis, credential scanning, and zero-downtime deployment")}
${h2("overview", "Overview")}
<p>DevGuard embeds shift-left security, immutable container builds, zero-downtime deployment, and automated cloud telemetry into a unified release pipeline.</p>
${h2("security-gates", "CI/CD Security Gates")}
<ul>
  <li>Configured CI/CD automation using <code>Jenkins</code> and <code>GitHub Actions</code> incorporating <code>SonarCloud</code>, <code>Gitleaks</code>, and <code>Trivy</code> for static analysis, credential scanning, and container vulnerability detection during build phases.</li>
</ul>
${h2("blue-green", "Blue-Green Rollbacks")}
<ul>
  <li>Containerized full-stack web applications with <code>Docker</code> and automated AWS provisioning using <code>Terraform</code> and <code>Ansible</code>, implementing <code>Nginx</code> Blue-Green strategies with health-check triggered rollbacks.</li>
</ul>
${h2("telemetry", "Observability & FinOps")}
<ul>
  <li>Deployed telemetry via <code>Prometheus</code>, <code>Node Exporter</code>, and <code>AWS CloudWatch</code> while establishing Slack alert channels and scheduled <code>EventBridge</code> routines for cloud cost optimization.</li>
</ul>`,
  },

  "queue-optimizer": {
    slug: "queue-optimizer",
    title: "Real-Time Queue Optimizer (IEEE IC3ET 2026)",
    updated: "Dec 20, 2025",
    toc: [
      { href: "#overview", id: "overview", title: "Overview", paddingLeft: 8 },
      { href: "#pipeline", id: "pipeline", title: "Vision & Data Pipeline", paddingLeft: 8 },
      { href: "#architecture", id: "architecture", title: "Decoupled Architecture", paddingLeft: 8 },
      { href: "#publication", id: "publication", title: "IEEE Publication", paddingLeft: 8 },
    ],
    bodyHtml: `<header class="pt-[10vh]">
  <h1 class="font-bold text-3xl! text-l1 lg:text-5xl! leading-tight tracking-tight" style="font-variation-settings:&quot;wdth&quot; 120">Real-Time Queue Optimizer: Full-Stack Computer Vision System</h1>
  <p class="mt-1 tabular-nums text-l2! text-sm! lg:text-base! leading-relaxed">Oct 2025 – Dec 2025 · IEEE IC3ET 2026</p>
  <div class="mt-2 border-line border-b"></div>
  <p class="pt-3 text-l2! text-sm! lg:text-base! leading-relaxed">Python · React · YOLO · OpenCV · REST APIs</p>
</header>
${figure("/work/queue01.png", "Real-Time Queue Optimizer", "Published at IEEE IC3ET 2026 (Conference Record 64989)")}
${h2("overview", "Overview")}
<p>A full-stack computer vision checkout system engineered to eliminate manual barcode scanning bottlenecks and publishable under IEEE IC3ET 2026.</p>
${h2("pipeline", "Vision & Data Pipeline")}
<ul>
  <li>Built a real-time data pipeline that ingests live camera frames, runs <code>YOLO</code> object detection, and deduplicates and validates detected items before sending a consolidated cart summary to the billing system.</li>
  <li>Developed the Python backend and <code>OpenCV</code> frame-processing layer that feeds the inference model in real time, paired with a live <code>React</code> dashboard so cashiers can monitor pipeline output.</li>
</ul>
${h2("architecture", "Decoupled Architecture")}
<ul>
  <li>Split the system into decoupled client-server components so detection, validation, and delivery could each be monitored and debugged independently.</li>
</ul>
${h2("publication", "IEEE Publication")}
<blockquote>
  <p>“Real-Time Queue Optimizing Using DELO-Based Object Detection and Predictive Analytics,” IC3ET 2026, IEEE Conference Record 64989, Vidyavardhini’s College of Engineering and Technology, Vasai.</p>
</blockquote>`,
  },

  "legal-nlp": {
    slug: "legal-nlp",
    title: "Legal Document Analysis for Loopholes",
    updated: "Mar 30, 2026",
    toc: [
      { href: "#overview", id: "overview", title: "Overview", paddingLeft: 8 },
      { href: "#nlp-pipeline", id: "nlp-pipeline", title: "Parsing & Summarization", paddingLeft: 8 },
      { href: "#evaluation", id: "evaluation", title: "Evaluation & API", paddingLeft: 8 },
    ],
    bodyHtml: `<header class="pt-[10vh]">
  <h1 class="font-bold text-3xl! text-l1 lg:text-5xl! leading-tight tracking-tight" style="font-variation-settings:&quot;wdth&quot; 120">Legal Document Analysis for Loopholes</h1>
  <p class="mt-1 tabular-nums text-l2! text-sm! lg:text-base! leading-relaxed">Feb 2026 – Mar 2026</p>
  <div class="mt-2 border-line border-b"></div>
  <p class="pt-3 text-l2! text-sm! lg:text-base! leading-relaxed">Python · Flask · NLP · Regex Parsing · 85% Precision</p>
</header>
${figure("/work/legal01.png", "Legal Document Analysis NLP Pipeline", "Clause extraction and ambiguity flagging evaluated at 85% precision")}
${h2("overview", "Overview")}
<p>Automated NLP pipeline built to transform dense contracts and agreements into structured, reviewable risk findings.</p>
${h2("nlp-pipeline", "Parsing & Summarization")}
<ul>
  <li>Built a Python NLP pipeline that parses <code>.docx</code> and <code>.pdf</code> legal documents and extracts clauses and obligations using custom regex parsing and text cleaning, turning unstructured text into organized, structured data.</li>
  <li>Applied summarization to organize clauses, terms, and obligations into clear review sections.</li>
</ul>
${h2("evaluation", "Evaluation & API")}
<ul>
  <li>Built a <code>Flask</code> service that flags vague or ambiguous terms across extracted clauses, evaluated at <strong>85% precision</strong>.</li>
</ul>`,
  },

  aagu: {
    slug: "aagu",
    title: "Aagu: Voice-First Scam Checker",
    updated: "Jun 15, 2026",
    toc: [
      { href: "#overview", id: "overview", title: "Overview", paddingLeft: 8 },
      { href: "#multilingual", id: "multilingual", title: "Multilingual FastAPI Triage", paddingLeft: 8 },
      { href: "#guardrails", id: "guardrails", title: "Designed for Failure", paddingLeft: 8 },
    ],
    bodyHtml: `<header class="pt-[10vh]">
  <h1 class="font-bold text-3xl! text-l1 lg:text-5xl! leading-tight tracking-tight" style="font-variation-settings:&quot;wdth&quot; 120">Aagu: Voice-First Scam Checker (Hackathon Build)</h1>
  <p class="mt-1 tabular-nums text-l2! text-sm! lg:text-base! leading-relaxed">In Progress · 2026</p>
  <div class="mt-2 border-line border-b"></div>
  <p class="pt-3 text-l2! text-sm! lg:text-base! leading-relaxed">Python · FastAPI · LLM · Hindi / Tamil / English Speech</p>
</header>
${figure("/work/aagu01.png", "Aagu Voice-First Scam Checker", "Fail-safe fraud triage across Indian languages")}
${h2("overview", "Overview")}
<p>A voice-first web application designed specifically for senior citizens in India to verify suspicious phone calls and messages safely.</p>
${h2("multilingual", "Multilingual FastAPI Triage")}
<ul>
  <li>Supports spoken input in <strong>Hindi, Tamil, English, or code-mixed speech</strong> without forcing complex text entry.</li>
  <li>A <code>FastAPI</code> backend classifies each case with an LLM prompted against curated scam-script reference examples and returns a clear <strong>red / amber / green</strong> verdict.</li>
</ul>
${h2("guardrails", "Designed for Failure")}
<ul>
  <li>Strict uncertainty handling: low-confidence transcripts are never forcibly classified, with explicit graceful fallbacks for background noise, silence, and API failures.</li>
</ul>`,
  },

  credentials: {
    slug: "credentials",
    title: "About Myself",
    updated: "May 31, 2026",
    toc: [
      { href: "#certifications", id: "certifications", title: "Certifications", paddingLeft: 8 },
      { href: "#skills", id: "skills", title: "Technical Stack", paddingLeft: 8 },
      { href: "#education", id: "education", title: "Education", paddingLeft: 8 },
    ],
    bodyHtml: `<header class="pt-[10vh]">
  <h1 class="font-bold text-3xl! text-l1 lg:text-5xl! leading-tight tracking-tight" style="font-variation-settings:&quot;wdth&quot; 120">About Myself</h1>
  <p class="mt-1 tabular-nums text-l2! text-sm! lg:text-base! leading-relaxed">2023 – 2027</p>
  <div class="mt-2 border-line border-b"></div>
  <p class="pt-3 text-l2! text-sm! lg:text-base! leading-relaxed">AWS Cloud · DevOps · Python & SQL · Agentic AI · Machine Learning</p>
</header>
${figure("/work/aws01.png", "AWS Certifications & Engineering Stack", "3× AWS Certified (2026) & Machine Learning Specialization")}
${h2("certifications", "Certifications")}
<ul>
  <li><strong>AWS Certified Cloud Practitioner</strong> (2026)</li>
  <li><strong>AWS Certified Developer Associate</strong> (2026)</li>
  <li><strong>AWS Certified AI Practitioner</strong> (2026)</li>
  <li><strong>Machine Learning Specialization</strong>, Coursera (2025)</li>
</ul>
${h2("skills", "Technical Stack")}
<ul>
  <li><strong>Programming &amp; Data:</strong> Python, SQL, PostgreSQL, Supabase, Data Modeling Basics, Data Pipelines, Data Validation &amp; Cleansing, OOP</li>
  <li><strong>Agentic AI &amp; LLMs:</strong> Claude API, LLM Pipelines, LangChain, LangGraph, CrewAI, RAG, NLP, Transformers, AI Evals</li>
  <li><strong>Cloud &amp; DevOps:</strong> AWS (EC2, S3, IAM, RDS, VPC, Lambda, API Gateway), Docker, Kubernetes (k3s), Terraform, Argo CD, Jenkins, GitHub Actions, Ansible, Prometheus, Grafana</li>
  <li><strong>Backend, ML &amp; CS Core:</strong> FastAPI, JavaScript, PyTorch, Scikit-learn, OpenCV, YOLO, Linux</li>
</ul>
${h2("education", "Education")}
<p><strong>SRMIST KTR (Main Campus), Chennai</strong> — B.Tech in Computer Science &amp; Engineering with specialization in Cloud Computing (Aug 2023 – May 2027) · <strong>CGPA: 8.2 / 10</strong>.</p>`,
  },

  achievements: {
    slug: "achievements",
    title: "IEEE Publication & Robotics Achievements",
    updated: "Nov 15, 2026",
    toc: [
      { href: "#publication", id: "publication", title: "IEEE IC3ET 2026 Paper", paddingLeft: 8 },
      { href: "#robotics", id: "robotics", title: "Robotics Challenge 2026", paddingLeft: 8 },
      { href: "#competitive", id: "competitive", title: "Inter-College Coding", paddingLeft: 8 },
    ],
    bodyHtml: `<header class="pt-[10vh]">
  <h1 class="font-bold text-3xl! text-l1 lg:text-5xl! leading-tight tracking-tight" style="font-variation-settings:&quot;wdth&quot; 120">Research Publication & Achievements</h1>
  <p class="mt-1 tabular-nums text-l2! text-sm! lg:text-base! leading-relaxed">2026</p>
  <div class="mt-2 border-line border-b"></div>
  <p class="pt-3 text-l2! text-sm! lg:text-base! leading-relaxed">IEEE IC3ET Record 64989 · SRMIST Robotics Challenge 2nd Place</p>
</header>
${figure("/work/honors01.png", "Research & Robotics Milestones", "IEEE IC3ET 2026 & Autonomous Pick & Place")}
${h2("publication", "IEEE IC3ET 2026 Paper")}
<p>“Real-Time Queue Optimizing Using DELO-Based Object Detection and Predictive Analytics,” IC3ET 2026, IEEE Conference Record 64989, Vidyavardhini’s College of Engineering and Technology, Vasai.</p>
${h2("robotics", "Robotics Challenge 2026 — 2nd Place")}
<p>Secured <strong>2nd Place</strong> at <em>Robotics Challenge 2026 – Intelligent Single-Object Pick &amp; Place</em> (SRMIST Dept. of Mechanical Engineering, 13 Nov 2026) as part of a 7-member team building an autonomous/semi-autonomous robotic system integrating object detection, sensors, control systems, and mechanical design.</p>
${h2("competitive", "Inter-College Coding")}
<p>Regular inter-college coding competitor placing consistently in algorithm and systems categories focused on optimization under tight resource constraints.</p>`,
  },
};
