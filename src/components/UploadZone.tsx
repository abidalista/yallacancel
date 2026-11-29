"use client";

import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, FileText } from "lucide-react";
import { formatBytes, truncateFilename } from "@/lib/format";
import { track, POSTHOG_EVENTS } from "@/lib/analytics";
import {
  DEMO_STATEMENT_FILENAME,
  DEMO_STATEMENT_URL,
  demoStatementFile,
} from "@/lib/demo-statement";
import Ltr from "@/components/Ltr";
import { PRIVACY_ONE_LINER } from "@/lib/i18n";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_SIZE = 25 * 1024 * 1024;
const MAX_FILES = 5;

interface SelectedFile {
  file: File;
  name: string;
  size: number;
}

interface UploadZoneProps {
  locale: "ar" | "en";
  onScan: (files: File[]) => void;
}

export default function UploadZone({ locale, onScan }: UploadZoneProps) {
  const [dragging, setDragging] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<SelectedFile[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileTip, setFileTip] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ar = locale === "ar";

  function openPicker() {
    fileInputRef.current?.click();
  }

  function addFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setFileError(null);
    setFileTip(null);

    const newFiles: SelectedFile[] = [];
    const rejected: string[] = [];

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const ext = file.name.split(".").pop()?.toLowerCase();

      if (ext !== "csv" && ext !== "pdf") {
        rejected.push(ar ? `${file.name}: لازم CSV او PDF` : `${file.name}: must be CSV or PDF`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        rejected.push(ar ? `${file.name}: اكبر من 10 MB` : `${file.name}: exceeds 10 MB`);
        continue;
      }
      newFiles.push({ file, name: file.name, size: file.size });
    }

    if (newFiles.length === 0 && rejected.length > 0) {
      setFileError(rejected.join("\n"));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setSelectedFiles((prev) => {
      const room = MAX_FILES - prev.length;
      if (room <= 0) {
        setFileError(
          ar ? "الحد الاقصى 5 ملفات · احذف ملف عشان تضيف غيره" : "Maximum 5 files · remove one to add another"
        );
        return prev;
      }

      let accepted = newFiles;
      let truncated = false;
      if (newFiles.length > room) {
        accepted = newFiles.slice(0, room);
        truncated = true;
      }

      const prevTotal = prev.reduce((sum, f) => sum + f.size, 0);
      const newTotal = accepted.reduce((sum, f) => sum + f.size, 0);
      if (prevTotal + newTotal > MAX_TOTAL_SIZE) {
        setFileError(
          ar
            ? "الحجم الكلي يتجاوز 25 MB. احذف ملف او ارفع ملفات اصغر"
            : "Total size exceeds 25 MB. Remove a file or upload smaller files"
        );
        return prev;
      }

      if (rejected.length > 0) {
        setFileError(rejected.join("\n"));
      } else {
        setFileError(null);
      }
      if (truncated) {
        setFileTip(
          ar
            ? `أخذنا أول ${accepted.length} ملفات فقط · الحد ${MAX_FILES}`
            : `Added the first ${accepted.length} files only · max ${MAX_FILES}`
        );
      }

      return [...prev, ...accepted];
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function removeFile(index: number) {
    setFileError(null);
    setFileTip(null);
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  }

  function clearAllFiles() {
    setFileError(null);
    setFileTip(null);
    setSelectedFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  }

  function handleScan() {
    if (selectedFiles.length === 0) return;
    track(POSTHOG_EVENTS.FILE_UPLOADED, { file_count: selectedFiles.length, locale });
    onScan(selectedFiles.map((f) => f.file));
  }

  async function handleDemo(e: React.MouseEvent) {
    e.stopPropagation();
    e.preventDefault();
    if (demoLoading) return;
    setFileError(null);
    setFileTip(null);
    setDemoLoading(true);
    try {
      const res = await fetch(DEMO_STATEMENT_URL);
      if (!res.ok) throw new Error("demo_missing");
      const blob = await res.blob();
      const file = demoStatementFile(blob);
      if (file.name !== DEMO_STATEMENT_FILENAME || file.size === 0) {
        throw new Error("demo_empty");
      }
      track(POSTHOG_EVENTS.SAMPLE_DATA_TRIED, { locale });
      onScan([file]);
    } catch {
      setDemoLoading(false);
      setFileError(ar ? "المثال ما تحمّل. جرّب ترفع ملفك." : "Demo failed to load. Upload your own file.");
    }
  }

  const totalSize = selectedFiles.reduce((s, f) => s + f.size, 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="w-full max-w-[640px] mx-auto"
    >
      {/* Whole box = file picker — compact so files list fits above the fold */}
      <div
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openPicker();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={openPicker}
        className="cursor-pointer select-none flex flex-col items-center justify-center min-h-[120px] sm:min-h-[140px] py-8 sm:py-10 px-6 rounded-2xl transition-all"
        style={{
          border: dragging ? "3px dashed #00A651" : "3px dashed #00A651",
          background: dragging ? "#E8F7EE" : "#FFFFFF",
          boxShadow: dragging
            ? "0 0 0 4px rgba(0,166,81,0.12)"
            : "0 0 0 1px rgba(0,166,81,0.08)",
        }}
      >
        <p className="font-extrabold text-base sm:text-lg text-center mb-1.5 leading-snug" style={{ color: "#1A3A35" }}>
          {ar ? (
            <>
              ارفع كشوفات آخر <Ltr>12</Ltr> شهر
            </>
          ) : (
            "Drop up to 12 months of statements"
          )}
        </p>
        <p className="text-sm text-center" style={{ color: "#4A6862" }}>
          {ar
            ? "التجديد السنوي يبان فقط إذا وقع داخل هالملفات"
            : "A yearly renewal shows up only if it landed in these files"}
        </p>
        <p className="text-sm text-center mt-1" style={{ color: "#8AADA8" }}>
          {ar ? (
            <>
              PDF أو CSV من أي بنك · أقل من <Ltr>90</Ltr> ثانية
            </>
          ) : (
            <>CSV or PDF from any bank · Takes under 90 seconds</>
          )}
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.pdf"
          multiple
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
          onClick={(e) => e.stopPropagation()}
        />
      </div>

      <p className="text-[13px] text-center mt-3 leading-relaxed max-w-[520px] mx-auto" style={{ color: "#4A6862" }}>
        {ar ? PRIVACY_ONE_LINER.ar : PRIVACY_ONE_LINER.en}
      </p>
      <div className="mt-3 text-center">
        <button
          type="button"
          onClick={handleDemo}
          disabled={demoLoading}
          aria-busy={demoLoading}
          className="btn-ghost min-h-11 px-5 text-sm disabled:opacity-50"
        >
          {demoLoading
            ? ar
              ? "نحمل المثال..."
              : "Loading sample..."
            : ar
              ? "ما عندك كشف؟ جرّب مثال جاهز"
              : "No statement handy? Try a sample"}
        </button>
      </div>

      {fileError && (
        <p className="text-xs text-red-500 text-center mt-2 whitespace-pre-line">{fileError}</p>
      )}
      {fileTip && !fileError && (
        <p className="text-xs text-center mt-2" style={{ color: "#C2410C" }}>
          {fileTip}
        </p>
      )}

      <AnimatePresence>
        {selectedFiles.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3 rounded-xl bg-slate-100 px-4 pt-3 pb-4 overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-sm font-bold" style={{ color: "#1A3A35" }}>
                {ar
                  ? `${selectedFiles.length} ملف محدد`
                  : `${selectedFiles.length} file(s) selected`}{" "}
                <Ltr className="font-normal text-[#8AADA8]">({formatBytes(totalSize)})</Ltr>
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  clearAllFiles();
                }}
                className="text-xs font-bold text-slate-400 hover:text-slate-700"
              >
                {ar ? "مسح الكل" : "Clear all"}
              </button>
            </div>
            <div className="space-y-2 mb-3 max-h-28 overflow-y-auto">
              {selectedFiles.map((f, i) => (
                <div key={`${f.name}-${i}`} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm min-w-0" style={{ color: "#4A6862" }}>
                    <FileText
                      size={14}
                      strokeWidth={1.5}
                      style={{ color: "#8AADA8" }}
                      className="flex-shrink-0"
                    />
                    <span className="truncate">{truncateFilename(f.name, 28)}</span>
                    <Ltr className="flex-shrink-0 text-[#8AADA8]">({formatBytes(f.size)})</Ltr>
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFile(i);
                    }}
                    className="p-1 rounded-full transition-colors flex-shrink-0"
                    style={{ color: "#8AADA8", cursor: "pointer" }}
                  >
                    <X size={14} strokeWidth={1.5} />
                  </button>
                </div>
              ))}
            </div>

            <p className="text-xs font-medium text-center mb-3" style={{ color: "#C2410C" }}>
              {selectedFiles.length === 1 ? (
                ar ? (
                  "ملف واحد يغطي تواريخه فقط. أضف شهور أكثر عشان يطلع التجديد السنوي"
                ) : (
                  "One file only covers its own dates. Add more months so a yearly renewal can show up"
                )
              ) : ar ? (
                <>
                  <Ltr>12</Ltr> شهر يمسك التجديد السنوي. نافذة قصيرة تخفيه. والربع سنوي في شهر واحد يبان كعملية مرة واحدة
                </>
              ) : (
                "12 months catches a yearly renewal. A short window hides it. A quarterly charge in one month looks like a one time payment"
              )}
            </p>

            <button type="button" onClick={handleScan} className="btn-primary w-full py-3">
              {ar ? "افحص الاشتراكات" : "Scan for subscriptions"}
            </button>
            <button
              type="button"
              disabled={selectedFiles.length >= MAX_FILES}
              onClick={(e) => {
                e.stopPropagation();
                if (selectedFiles.length >= MAX_FILES) return;
                openPicker();
              }}
              className="btn-ghost w-full mt-1.5 text-sm disabled:opacity-40"
            >
              {selectedFiles.length >= MAX_FILES
                ? ar
                  ? "وصلت لحد 5 ملفات"
                  : "5 file limit reached"
                : ar
                  ? "اضف ملفات اخرى"
                  : "Add more files"}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
