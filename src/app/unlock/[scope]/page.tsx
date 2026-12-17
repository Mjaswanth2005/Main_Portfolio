import type { Metadata } from "next";
import { PasscodeUnlockScreen } from "@/components/unlock/PasscodeUnlockScreen";

export const metadata: Metadata = {
  title: "Unlock | JASWANTH©2026",
};

export default async function UnlockPage({
  params,
  searchParams,
}: {
  params: Promise<{ scope: string }>;
  searchParams: Promise<{ return?: string }>;
}) {
  const { scope } = await params;
  const sp = await searchParams;

  return <PasscodeUnlockScreen scope={scope} returnTo={sp.return ?? null} />;
}
