# HANDOFF — Distrixs CRM (bijgewerkt 2026-08-11)

Startpunt voor een nieuwe Claude-sessie. Lees dit vóór je iets wijzigt.

## Status
- **LIVE in productie sinds medio juli 2026** — https://crm.distrixs.nl. Wijzigingen raken echte facturen/klanten. Voorzichtig met datamigraties; altijd eerst lezen, dan schrijven.
- Fase 1 t/m 4 gebouwd en in gebruik (shell, deal hub, documentflow, factuuradministratie incl. Twinfield + MyParcel). Fase 5 (nacalculatie) is gebouwd maar nog nauwelijks gevuld.

## Security-ronde (sept 2026)
- Volledige review in `REVIEW.md` (repo-root). Week-1-fixes uitgevoerd: SSH keys-only + fail2ban + ufw, Next 16.3.4, mail-XSS (sandbox-iframe), RMA-escaping, XFF-fix, versleutelde offsite backups.
- **Backups**: `/usr/local/bin/crm-backup.sh` (02:00): pg_dump → gzip → gpg (passphrase `/root/.crm-backup-passphrase`, kopie in Rolfs wachtwoordmanager) → rsync naar de Distrixs-droplet `159.223.234.80:/root/crm-backups/` (restricted key; bewust géén Buzz-server — gescheiden administraties). Retentie: 30d lokaal, 60d offsite. Restore: `gpg -d --passphrase-file /root/.crm-backup-passphrase bestand.gpg | gunzip | psql`. Restore-test gedaan 2026-09-07 (identieke rijaantallen).
- **Build-valkuil (opgelost)**: er stond een stale `node_modules` op de server die via `COPY . .` de verse `npm ci` overschreef — daardoor draaide maandenlang de oude dependency-tree. Nu is er een `.dockerignore`; verwijder nooit dat bestand. `jose` is een directe dependency (kwam eerder transitief via het verwijderde next-auth).
- SSH naar de server: alleen keys; wachtwoord-login staat uit.

## Server & deploy
- Hetzner VPS `root@46.225.76.147`, app in `/opt/distrixs-crm` (Docker Compose: app + db + nginx).
- Deploy = commit lokaal op branch `claude/pensive-grothendieck-f4d8bd`, push, dan op de server **cherry-pick van de commit-hash** + `docker compose build app && docker compose up -d app`. Healthcheck: `curl http://127.0.0.1:3000/login` → 200 **én extern via https** — als de app-container bij `up -d` een nieuw intern IP krijgt, blijft de oude nginx-container 502 geven; dan `docker compose restart nginx` (10-12-2026 gebeurd). Check extern dus altijd mee.
- DB-toegang: `docker compose exec -T db psql -U distrixs -d distrixs_crm`.
- **Schemawijzigingen**: `prisma/schema.prisma` aanpassen + dezelfde kolom met raw `ALTER TABLE` op de server-DB zetten (er wordt géén `prisma migrate` op de server gedraaid; `prisma generate` draait in de Docker-build). Lokale `tsc` toont daardoor vaak stale-Prisma-fouten — negeren, de serverbuild is de echte typecheck.
- SSL: certbot met docker stop/start pre/post-hooks in `/etc/letsencrypt/renewal/crm.distrixs.nl.conf` (geldig tot 2026-11-01).

## Afwijkingen van CLAUDE.md (expliciete besluiten van Rolf)
- **Offertes zijn ALTIJD bewerkbaar** (override van de immutable-snapshot-regel). Facturen blijven wel immutable na verzenden.
- Factuurdatum = **boekdatum** (dag van verzenden), niet de dag van concept-aanmaak; vervaldatum schuift mee (standaard 14 dagen).
- Betaaltermijn standaard 14 dagen bij alle klanten.

## Twinfield (werkt end-to-end)
- `src/lib/twinfield.ts`. Auto-sync bij verzenden, toggle `company_settings.twinfield_auto_sync`. Concepten worden NOOIT geboekt.
- Debiteuren: live DEB-lijst, hergebruik op naam, nieuw = laagste vrije code 10000–19999, incl. adres + BTW-nummer.
- Per-regel BTW: VH/8100 (NL), ICL/8600 met `performancetype goods` + `performancecountry` + `performancevatnumber` (EU verlegd; klant-BTW-nummer verplicht), VN/8500 (overig). Geen `performancedate` bij goederen.
- Facturen t/m 336 staan al in Twinfield via Teamleader (gemarkeerd "Reeds in Twinfield").
- Twinfield-lock beschermt alleen de inhoud, niet betaalstatus/betalingen.

## MyParcel (werkt)
- `src/lib/myparcel.ts`. Auth = base64 van de kale key ZONDER ":". Europlus (carrier 11) eist `recipient.company` + signature. Multicollo alleen PostNL; andere carriers krijgen n losse zendingen. Barcode komt async (retry). Key in `company_settings.myparcel_api_key`.

## Creditnota's
- Aanmaken met regelselectie vanaf de factuur (tab Creditnota's), PDF, mailen.
- **Verrekenen**: knop "Verrekenen met factuur" (creditnota-pagina + factuur-tab) boekt een betaling met referentie `Verrekening CN-…` (method OTHER) → openstaand bedrag daalt. Ongedaan maken = die betaling verwijderen op de betalingen-tab.

## E-mail
- Resend; standaard afzender noreply@distrixs.nl, offertes gaan uit als info@distrixs.nl met reply-to. Custom aanhef mogelijk. Alles wordt gelogd (per document + centraal onder "Verzonden mail").

## Overige conventies/quirks
- Safari: geen overlay-links in tabelrijen — gebruik `src/components/RowLink.tsx`.
- Teamleader-import: mag status nooit verlagen, nummer nooit overschrijven, paidAmount alleen omhoog.
- ICL-klanten (EU + BTW-nr): 0% wordt server-side afgedwongen op offerte/factuurregels; PDF toont "BTW verlegd".
- Nummering: D/Q/F/PO-YYYY-nnn via `src/lib/sequences.ts`; klantnummers K-YYYY-nnn numeriek max+1.
- Perl-oneliners via shell breken op escaping — gebruik Edit-tool of node-scripts voor multi-file transforms.
- Dubbele klanten (bv. intake-prospect + handmatige klant): "Samenvoegen"-knop op de klantpagina — `/api/customers/[id]/merge` verhuist ALLE verwijzingen dynamisch via information_schema (dekt ook server-only tabellen zoals firmware), dedupet contacten/adressen en logt in het auditlog.
- Klant wijzigen op een deal: concept-documenten verhuizen mee, verzonden blijven bij de oude klant; nieuwe contactpersoon op een deal gaat door naar concept-documenten.

## Security/infra (oktober 2026 — REVIEW.md ronde 2 uitgevoerd)
- Betaalstand: altijd via `recalcInvoicePaymentState()` in `src/lib/payment-state.ts` (nooit meer los herberekenen); buiten transacties de variant `…WithInstallments`.
- Secrets (Mollie/MyParcel/Twinfield/Teamleader) staan AES-256-GCM-versleuteld in `company_settings` ("enc2:"-prefix, `src/lib/crypto.ts`); lezen/schrijven altijd via decryptSecret/encryptSecret. Alle productie-waarden zijn gemigreerd.
- Migratie-baseline `prisma/migrations/0_init` vervangt de oude deelmigraties en is in `_prisma_migrations` als applied geregistreerd; schemawijziging = migratie toevoegen, geen losse ALTER's meer. Handmatige SQL-historie in `prisma/manual-history/`.
- FK-indexen op alle relatiekolommen (95 `_idx`-indexen in prod).
- AVG (okt 2026): "Persoonsgegevens anonimiseren"-knop op de klantpagina (facturen blijven, onomkeerbaar); bewaartermijnen in `src/lib/retention.ts` (mails 2j — door Rolf bevestigd, analytics 14m, auditlog 2j) met wekelijkse cron zo 03:30 → `/api/cron/retention`; auditlog dekt nu ook logins/settings/gebruikersbeheer met IP; sessies 14d + tokenVersion-intrekking (deactiveren/wachtwoordwissel logt overal uit). RMA-enums in prod gelijkgetrokken met het schema (waren gedrift, tabel was leeg).
- Mail-afleverstatus (MAIL-02): `/api/resend/webhook` (svix-verificatie, RESEND_WEBHOOK_SECRET in .env.production) zet DELIVERED/BOUNCED/COMPLAINED op SentEmail via resend_id; badges in Verzonden e-mails. Webhook moet in het Resend-dashboard aangemaakt worden.
- Tests: `npm test` (vitest) — 27 unit-tests op vat/ICL, calcTotals, termijnen, marge en recalcInvoicePaymentState. Lokale `npx tsc --noEmit` werkt weer (src/generated ververst) — draai beide vóór een deploy.
- PDF-data: álle PDF-routes bouwen via `src/lib/pdf-data.ts` (buildInvoice/CreditNote/Quote/OrderConfirmation/DeliveryNotePdfData) — nooit meer los in een route.
- Paginatie (KWAL-05) bewust geparkeerd: query's zijn 6–91 ms met de FK-indexen en client-side zoeken-over-alles is gewenste UX; offerte-overzicht stuurt marge nu als aggregatie (geen 20k regels meer). Herzien bij merkbare traagheid.
- Deploy-builds: na elke `docker compose build` op de server direct `docker builder prune -f --keep-storage=8GB` draaien (elke build laat ~7GB cache achter; 6 builds op één dag = 80%-alert). Dagelijkse prune-cron 04:00 is de backstop.
- Server: dagelijkse health-check 08:30 (`/usr/local/bin/crm-disk-alert.sh` → mail bij schijf ≥80%/container weg/login ≠200/backup mist), wekelijkse docker-builder-prune (zo 04:00), journald-cap 500M. SOC 2-readiness: `SOC2-READINESS.md`.

## Openstaand (augustus 2026)
1. **Nacalculatie Q-2026-4304 / deal D-2026-4061 "Pixel Line IP"** (klant lw productions, factuur 2026/348): Rolf heeft de China-inkoopfacturen (goederen + shipping + duty). Flow: PO aanmaken onder de deal → PO-regels → `PurchaseOrderExtraCost` (SHIPPING / IMPORT_DUTIES) → nacalculatie-kaart op deal-info toont echte vs. verwachte marge. Wacht op de PDF's van Rolf.
2. Ampco Flashlight Rental: deal D-2026-4321 + offerte Q-2026-4326 staat op DRAFT (10 ACME spare-part-regels, subtotaal € 121,35) — nog te versturen.
3. ACME spare parts: prijzen geankerd op € 20,00 voor het eerste artikel, rest zelfde opslagfactor (~×3,7 op landed cost = PI-prijs ×1,32).
4. Teamleader-importknop evt. uitzetten (ooit aangeboden, nooit besloten).

## Werkwijze met Rolf
- Nederlands, praktisch, korte uitleg. Bij ambiguïteit over prijzen/varianten: **vragen, niet gokken** — en prijsafspraken vastpinnen op één concreet voorbeeldbedrag.
- Wijzigingen scopen op het genoemde deliverable, niet ongevraagd verbreden.
