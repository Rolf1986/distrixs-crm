import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession(req);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Niet ingelogd" }, { status: 401 });
  }

  const { id } = await params;
  const att = await prisma.dealAttachment.findUnique({ where: { id } });
  if (!att) {
    return NextResponse.json({ error: "Bestand niet gevonden" }, { status: 404 });
  }

  // RFC 5987-veilige bestandsnaam (umlauts e.d.)
  const asciiName = att.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
  return new NextResponse(new Uint8Array(att.data), {
    headers: {
      "Content-Type": att.mimeType,
      "Content-Length": String(att.sizeBytes),
      "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(att.fileName)}`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession(req);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Niet ingelogd" }, { status: 401 });
  }

  const { id } = await params;
  const att = await prisma.dealAttachment.findUnique({
    where: { id },
    select: { id: true, dealId: true, fileName: true },
  });
  if (!att) {
    return NextResponse.json({ error: "Bestand niet gevonden" }, { status: 404 });
  }

  await prisma.dealAttachment.delete({ where: { id } });
  await logAudit({
    userId: session.user.id,
    action: "deal.attachment_deleted",
    entityType: "Deal",
    entityId: att.dealId,
    oldValue: att.fileName,
  });

  return NextResponse.json({ ok: true });
}
