import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { savedMaps } from "@/db/schema";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }
  const rows = await getDb()
    .select()
    .from(savedMaps)
    .where(eq(savedMaps.id, id))
    .limit(1);
  if (rows.length === 0) {
    return NextResponse.json({ error: "Map not found" }, { status: 404 });
  }
  return NextResponse.json(rows[0]);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const id = crypto.randomBytes(5).toString("base64url");
    const now = Date.now();

    const record = {
      id,
      seedStr: String(body.seedStr ?? "0"),
      mcVersion: String(body.mcVersion ?? "26.4"),
      dimension: String(body.dimension ?? "overworld"),
      centerX: Number(body.centerX ?? 0) | 0,
      centerZ: Number(body.centerZ ?? 0) | 0,
      zoom: Number(body.zoom ?? 2),
      pinsJson: JSON.stringify(Array.isArray(body.pins) ? body.pins : []),
      createdAt: now,
    };

    await getDb().insert(savedMaps).values(record);
    return NextResponse.json({ id, record });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save map" },
      { status: 500 }
    );
  }
}
