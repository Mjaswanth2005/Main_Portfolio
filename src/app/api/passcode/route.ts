import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const COOKIE_NAME = "portfolio_unlock_2026";
const DEFAULT_PASSCODE = process.env.PORTFOLIO_PASSCODE || "2026";

export async function GET() {
  const store = await cookies();
  const unlocked = store.get(COOKIE_NAME)?.value === "1";
  return NextResponse.json({ "/2026": unlocked });
}

export async function POST(req: Request) {
  let body: { code?: string; passcode?: string; scope?: string; action?: string } =
    {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ "/2026": false }, { status: 400 });
  }

  if (body.action === "logout") {
    const res = NextResponse.json({ "/2026": false });
    res.cookies.set(COOKIE_NAME, "", { path: "/", maxAge: 0 });
    return res;
  }

  const submitted = (body.code ?? body.passcode ?? "").trim();
  if (submitted !== DEFAULT_PASSCODE) {
    return NextResponse.json({ "/2026": false }, { status: 401 });
  }

  const res = NextResponse.json({ "/2026": true });
  res.cookies.set(COOKIE_NAME, "1", {
    path: "/",
    httpOnly: false,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
