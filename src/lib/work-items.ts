export type WorkCategory = "ai" | "cloud" | "ml" | "credentials";

export interface WorkItem {
  name: string;
  imageUrl: string;
  hoverImageUrl?: string;
  href: string;
  year: string;
  type: "post" | "tools" | "event";
  category: WorkCategory;
  summary: string;
  tags: string[];
  gridClass: string;
  codingProject?: boolean;
  passcodeProtected?: boolean;
}

export interface GitHubHighlight {
  name: string;
  description: string;
  language: string;
  stars?: number;
  repoUrl: string;
  liveUrl?: string;
}

export const GITHUB_HIGHLIGHTS: GitHubHighlight[] = [
  {
    name: "twiggy-genie",
    description:
      "Food ordering API, remote Streamable HTTP MCP server (/mcp), and streaming web agent with code-enforced guardrails.",
    language: "TypeScript",
    repoUrl: "https://github.com/Mjaswanth2005/twiggy-genie",
    liveUrl: "https://twiggy-genie-livid-two.vercel.app",
  },
  {
    name: "Telco_customer",
    description:
      "End-to-end telecom customer churn analysis and predictive ML modeling pipeline.",
    language: "Python · ML",
    stars: 55,
    repoUrl: "https://github.com/Mjaswanth2005/Telco_customer",
  },
  {
    name: "cattle-breed-classifier",
    description:
      "Production AI web app for Indian bovine breed classification with Flask, Supabase PostgreSQL, Docker & Hugging Face.",
    language: "Python · Docker",
    repoUrl: "https://github.com/Mjaswanth2005/cattle-breed-classifier",
    liveUrl: "https://cattle-breed-classifier-1rne.onrender.com/",
  },
  {
    name: "MCP-server-registry",
    description:
      "TypeScript registry and tooling for Model Context Protocol (MCP) server discovery and integration.",
    language: "TypeScript · MCP",
    repoUrl: "https://github.com/Mjaswanth2005/MCP-server-registry",
  },
];

export const REDACTED_COMPANY = "■■■■■■";
export const UNLOCKED_COMPANY = "SRMIST";
export const PASSCODE_SLOT_COUNT = 4;

export const WORK_ITEMS: WorkItem[] = [
  {
    name: "AI-Native PM Platform",
    imageUrl: "/work/aipm01.png",
    hoverImageUrl: "/work/aipm02.png",
    href: "/ai-pm-platform",
    year: "Jun 2026–Present",
    type: "post",
    category: "ai",
    summary: "Claude API agentic pipeline turning customer transcripts into ranked PRDs & dev tickets.",
    tags: ["Python", "Claude API", "Agentic AI"],
    gridClass: "col-span-12 lg:col-start-1 lg:col-span-6 xl:col-span-5",
    codingProject: true,
  },
  {
    name: "DevGuard Pipeline",
    imageUrl: "/work/devguard01.png",
    hoverImageUrl: "/work/devguard02.png",
    href: "/devguard",
    year: "2026",
    type: "post",
    category: "cloud",
    summary: "Automated DevSecOps CI/CD with Terraform, k3s, Argo CD, Trivy & Prometheus monitoring.",
    tags: ["Terraform", "k3s", "DevSecOps"],
    gridClass:
      "col-span-12 lg:col-span-6 xl:col-span-5 lg:col-start-7 xl:col-start-7",
    codingProject: true,
  },
  {
    name: "Queue Optimizer (IEEE)",
    imageUrl: "/work/queue01.png",
    hoverImageUrl: "/work/queue02.png",
    href: "/queue-optimizer",
    year: "Oct–Dec 2025",
    type: "post",
    category: "ml",
    summary: "IEEE IC3ET 2026 published computer-vision & predictive queue wait-time optimization.",
    tags: ["PyTorch", "YOLO", "IEEE IC3ET"],
    gridClass: "col-span-12 lg:col-span-8 lg:col-start-3",
    codingProject: true,
  },
  {
    name: "Legal Document NLP",
    imageUrl: "/work/legal01.png",
    hoverImageUrl: "/work/legal02.png",
    href: "/legal-nlp",
    year: "Feb–Mar 2026",
    type: "post",
    category: "ai",
    summary: "Transformer-based legal clause extraction & ambiguity detection API at 85% precision.",
    tags: ["NLP", "Transformers", "Flask"],
    gridClass:
      "col-span-12 lg:col-start-5 lg:col-span-6 xl:col-start-6 xl:col-span-5",
    codingProject: true,
  },
  {
    name: "3× AWS & Core Stack",
    imageUrl: "/work/aws01.png",
    hoverImageUrl: "/work/aws02.png",
    href: "/credentials",
    year: "2025–2026",
    type: "tools",
    category: "credentials",
    summary: "AWS Cloud Practitioner, Developer Associate & AI Practitioner + core engineering stack.",
    tags: ["3× AWS", "Cloud", "Stack"],
    gridClass:
      "col-span-12 lg:col-start-1 lg:col-span-5 xl:col-start-1 xl:col-span-4",
  },
  {
    name: "IEEE IC3ET & Robotics",
    imageUrl: "/work/honors01.png",
    hoverImageUrl: "/work/honors02.png",
    href: "/achievements",
    year: "2026",
    type: "event",
    category: "ml",
    summary: "IEEE IC3ET 2026 publication & 2nd Place at SRMIST Robotics Challenge 2026.",
    tags: ["IEEE", "Robotics", "2nd Place"],
    gridClass:
      "col-span-12 lg:col-start-7 lg:col-span-6 xl:col-start-6 xl:col-span-5",
  },
];
