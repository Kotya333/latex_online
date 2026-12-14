import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const zipPath = path.join(process.cwd(), "public", "texspace-project.zip");

    if (!fs.existsSync(zipPath)) {
      return NextResponse.json(
        { error: "Archive not found" },
        { status: 404 }
      );
    }

    const fileBuffer = fs.readFileSync(zipPath);

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": "attachment; filename=texspace-project.zip",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error reading project zip";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
