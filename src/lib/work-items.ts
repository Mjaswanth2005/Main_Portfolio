export interface WorkItem {
  name: string;
  imageUrl: string;
  hoverImageUrl?: string;
  href: string;
  year: string;
  type: "post" | "tools" | "event";
  gridClass: string;
  codingProject?: boolean;
  passcodeProtected?: boolean;
}

export const REDACTED_COMPANY = "■■■■■■";
export const UNLOCKED_COMPANY = "SRMIST";
export const PASSCODE_SLOT_COUNT = 4;

export const WORK_ITEMS: WorkItem[] = [
  {
    name: "CloudSenate",
    imageUrl: "/work/cloudsenate01.png",
    hoverImageUrl: "/work/cloudsenate02.png",
    href: "/cloudsenate",
    year: "2026",
    type: "post",
    gridClass: "col-span-12 lg:col-span-8 lg:col-start-5",
    codingProject: true,
  },
  {
    name: "AI-Native PM Platform",
    imageUrl: "/work/aipm01.png",
    hoverImageUrl: "/work/aipm02.png",
    href: "/ai-pm-platform",
    year: "Jun 2026–Present",
    type: "post",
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
    gridClass:
      "col-span-6 lg:col-start-5 lg:col-span-4 xl:col-start-6 xl:col-span-3",
    codingProject: true,
  },
  {
    name: "Aagu Scam Checker",
    imageUrl: "/work/aagu01.png",
    hoverImageUrl: "/work/aagu02.png",
    href: "/aagu",
    year: "In Progress",
    type: "post",
    gridClass:
      "col-span-6 lg:col-start-9 lg:col-span-4 xl:col-start-10 xl:col-span-3",
    codingProject: true,
  },
  {
    name: "3× AWS & Core Stack",
    imageUrl: "/work/aws01.png",
    hoverImageUrl: "/work/aws02.png",
    href: "/credentials",
    year: "2025–2026",
    type: "tools",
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
    gridClass:
      "col-span-12 lg:col-start-7 lg:col-span-6 xl:col-start-6 xl:col-span-5",
  },
];
