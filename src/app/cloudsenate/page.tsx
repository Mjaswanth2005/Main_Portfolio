import type { Metadata } from "next";
import MdxArticlePage from "@/components/mdx/MdxArticlePage";
import { RESUME_ARTICLES } from "@/data/resume-articles";

export const metadata: Metadata = {
  title: "CloudSenate | JASWANTH©2026",
};

export default function CloudSenatePage() {
  return <MdxArticlePage article={RESUME_ARTICLES.cloudsenate} />;
}
