"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, Download, Trash2, Paperclip, Image as ImageIcon, FileText } from "lucide-react";
import { formatDate } from "@/lib/utils";

interface Attachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function FileIcon({ mimeType }: { mimeType: string }) {
  if (mimeType.startsWith("image/")) return <ImageIcon className="w-4 h-4 text-slate-400 shrink-0" />;
  if (mimeType === "application/pdf") return <FileText className="w-4 h-4 text-slate-400 shrink-0" />;
  return <Paperclip className="w-4 h-4 text-slate-400 shrink-0" />;
}

export function DealAttachments({ dealId, attachments }: { dealId: string; attachments: Attachment[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError("");
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch(`/api/deals/${dealId}/attachments`, { method: "POST", body: form });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setError(`${file.name}: ${data.error ?? `uploaden mislukt (${res.status})`}`);
          break;
        }
      }
      router.refresh();
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove(att: Attachment) {
    if (!window.confirm(`"${att.fileName}" verwijderen?`)) return;
    const res = await fetch(`/api/attachments/${att.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Verwijderen mislukt");
      return;
    }
    router.refresh();
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-slate-800">Geüploade bestanden</h3>
        <button
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="flex items-center gap-1.5 bg-brand-blue hover:bg-brand-blue-dark disabled:opacity-50 text-white text-sm font-medium px-3 py-1.5 rounded-lg transition-colors"
        >
          <Upload className="w-4 h-4" />
          {busy ? "Bezig…" : "Bestand uploaden"}
        </button>
        <input ref={inputRef} type="file" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
      </div>
      {error && <p className="text-xs text-red-600 mb-2">{error}</p>}
      {attachments.length === 0 ? (
        <p className="text-xs text-slate-400">
          Nog geen bestanden. Upload hier artwork, keystone-correcties of andere bestanden bij deze deal (max 20 MB per bestand).
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {attachments.map((att) => (
            <li key={att.id} className="flex items-center gap-3 py-2">
              <FileIcon mimeType={att.mimeType} />
              <a
                href={`/api/attachments/${att.id}`}
                className="text-sm text-slate-700 hover:text-brand-blue font-medium truncate"
                download={att.fileName}
              >
                {att.fileName}
              </a>
              <span className="text-xs text-slate-400 shrink-0">{formatSize(att.sizeBytes)}</span>
              <span className="text-xs text-slate-400 shrink-0 ml-auto">{formatDate(att.createdAt)}</span>
              <a
                href={`/api/attachments/${att.id}`}
                download={att.fileName}
                className="p-1.5 text-slate-400 hover:text-slate-600 transition-colors"
                title="Downloaden"
              >
                <Download className="w-4 h-4" />
              </a>
              <button
                onClick={() => remove(att)}
                className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"
                title="Verwijderen"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
