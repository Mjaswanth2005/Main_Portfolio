import type { Metadata } from "next";
import MdxArticlePage from "@/components/mdx/MdxArticlePage";
import { RESUME_ARTICLES } from "@/data/resume-articles";

export const metadata: Metadata = {
  title: "Real-Time Queue Optimizer | JASWANTH©2026",
};

export default function QueueOptimizerPage() {
  return <MdxArticlePage article={RESUME_ARTICLES["queue-optimizer"]} />;
}
