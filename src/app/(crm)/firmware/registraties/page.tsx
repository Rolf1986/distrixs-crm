export const dynamic = "force-dynamic";

import { prisma } from "@/lib/prisma";
import { RegistrationsClient, type RegistrationRow } from "./RegistrationsClient";

export default async function FirmwareRegistrationsPage() {
  const registrations = await prisma.firmwareRegistration.findMany({
    include: {
      firmwareProduct: { select: { name: true, model: true } },
      customer: {
        select: {
          id: true,
          companyName: true,
          contacts: {
            where: { isActive: true },
            select: { id: true, firstName: true, lastName: true, email: true },
            orderBy: [{ isPrimary: "desc" }, { firstName: "asc" }],
          },
        },
      },
      contact: { select: { id: true, firstName: true, lastName: true } },
      _count: { select: { notifications: true } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });

  const rows: RegistrationRow[] = registrations.map((r) => ({
    id: r.id,
    email: r.email,
    name: r.name,
    companyName: r.companyName,
    serialNumber: r.serialNumber,
    status: r.status,
    source: r.source,
    productLabel:
      r.firmwareProduct.model && r.firmwareProduct.model !== r.firmwareProduct.name
        ? `${r.firmwareProduct.name} (${r.firmwareProduct.model})`
        : r.firmwareProduct.name,
    customerId: r.customer?.id ?? null,
    customerName: r.customer?.companyName ?? null,
    contactId: r.contact?.id ?? null,
    contactName: r.contact ? `${r.contact.firstName} ${r.contact.lastName}`.trim() : null,
    contacts: (r.customer?.contacts ?? []).map((c) => ({
      id: c.id,
      label: `${c.firstName} ${c.lastName}`.trim(),
      email: c.email,
    })),
    notificationCount: r._count.notifications,
    createdAt: r.createdAt.toISOString(),
  }));

  return <RegistrationsClient registrations={rows} />;
}
