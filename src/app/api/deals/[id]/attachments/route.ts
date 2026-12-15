import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

// nginx laat max 20M door; houd hier dezelfde grens aan
const MAX_BYTES = 20 * 1024 * 1024;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession(req);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Niet ingelogd" }, { status: 401 });
  }

  const { id: dealId } = await params;
  const deal = await prisma.deal.findUnique({ where: { id: dealId }, select: { id: true, dealNumber: true } });
  if (!deal) {
    return NextResponse.json({ error: "Deal niet gevonden" }, { status: 404 });
  }

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Geen bestand ontvangen" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Bestand is groter dan 20 MB" }, { status: 413 });
  }

  const data = Buffer.from(await file.arrayBuffer());
  const attachment = await prisma.dealAttachment.create({
    data: {
      dealId,
      fileName: file.name || "bestand",
      mimeType: file.type || "application/octet-stream",
      sizeBytes: file.size,
      data,
      createdBy: session.user.id,
    },
    select: { id: true, fileName: true },
  });

  await logAudit({
    userId: session.user.id,
    action: "deal.attachment_uploaded",
    entityType: "Deal",
    entityId: dealId,
    newValue: attachment.fileName,
  });

  return NextResponse.json({ id: attachment.id, fileName: attachment.fileName });
}
