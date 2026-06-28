import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const rating = body.rating === null || body.rating === "" || body.rating === undefined
    ? null
    : Number(body.rating);
  const entryId = String(body.entryId ?? "");

  if (
    !entryId ||
    (rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > 10))
  ) {
    return NextResponse.json({ error: "Invalid review payload" }, { status: 400 });
  }

  const review = await prisma.review.upsert({
    where: {
      userId_entryId: {
        userId: user.id,
        entryId
      }
    },
    update: {
      rating,
      shortReview: body.shortReview ? String(body.shortReview) : null,
      longReview: body.longReview ? String(body.longReview) : null,
      images: Array.isArray(body.images) ? body.images : []
    },
    create: {
      userId: user.id,
      entryId,
      rating,
      shortReview: body.shortReview ? String(body.shortReview) : null,
      longReview: body.longReview ? String(body.longReview) : null,
      images: Array.isArray(body.images) ? body.images : []
    }
  });

  return NextResponse.json({ review });
}
