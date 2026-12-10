'use client';

import React, { useRef, useState } from 'react';
import {
  FileCode2,
  FileImage,
  FileText,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { detectDocumentFileType } from '@/lib/ai/ingestionPipeline';

interface DropzoneUploaderProps {
  selectedFiles: File[];
  disabled?: boolean;
  onAddFiles: (files: File[]) => void;
  onRemoveFile: (index: number) => void;
  onClearFiles: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DropzoneUploader({
  selectedFiles,
  disabled = false,
  onAddFiles,
  onRemoveFile,
  onClearFiles,
}: DropzoneUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const accepted: File[] = [];
    for (let i = 0; i < fileList.length; i += 1) {
      const f = fileList.item(i);
      if (f && detectDocumentFileType(f)) {
        accepted.push(f);
      }
    }
    if (accepted.length > 0) {
      onAddFiles(accepted);
    }
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!disabled) handleFiles(e.dataTransfer.files);
        }}
        onClick={() => {
          if (!disabled) inputRef.current?.click();
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition ${
          isDragging
            ? 'border-[#2563EB] bg-[#EFF6FF]'
            : 'border-[#18181B] bg-[#FFFDF7] hover:bg-[#EFF6FF]/60'
        } ${disabled ? 'pointer-events-none opacity-60' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.md,.markdown,.txt,.png,.jpg,.jpeg,.webp"
          onChange={(e) => {
            handleFiles(e.target.files);
            if (inputRef.current) inputRef.current.value = '';
          }}
          className="hidden"
          aria-label="Chọn tệp tài liệu học tập"
        />
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#EFF6FF] text-[#2563EB] shadow-tactile-sm">
          <UploadCloud className="h-6 w-6" />
        </div>
        <p className="text-sm font-black text-[#18181B]">
          Kéo-thả hoặc bấm chọn nhiều tài liệu cùng lúc
        </p>
        <p className="mt-1 text-xs font-medium text-[#52525B]">
          Hỗ trợ <span className="font-bold text-[#2563EB]">.pdf</span>{' '}
          (tự cắt cụm trang nếu &gt; 20MB),{' '}
          <span className="font-bold text-[#059669]">
            .png / .jpg / .webp
          </span>{' '}
          (ảnh chụp vở, đồ thị, mạch điện),{' '}
          <span className="font-bold text-[#D97706]">.md / .txt</span>
        </p>
      </div>

      {selectedFiles.length > 0 ? (
        <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-black text-[#18181B]">
              Hàng đợi ({selectedFiles.length} tệp)
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={onClearFiles}
              className="text-xs font-bold text-[#E11D48] hover:underline disabled:opacity-50"
            >
              Xóa tất cả
            </button>
          </div>
          <ul className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
            {selectedFiles.map((file, idx) => {
              const kind = detectDocumentFileType(file);
              const Icon =
                kind === 'image'
                  ? FileImage
                  : kind === 'markdown' || kind === 'text'
                    ? FileCode2
                    : FileText;
              return (
                <li
                  key={`${file.name}-${file.size}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Icon className="h-4 w-4 shrink-0 text-[#2563EB]" />
                    <span className="truncate font-bold text-[#18181B]">
                      {file.name}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] font-medium text-[#52525B]">
                      {formatFileSize(file.size)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onRemoveFile(idx)}
                    aria-label={`Xóa ${file.name}`}
                    className="rounded-lg p-1 text-[#52525B] hover:bg-[#FFE4E6] hover:text-[#BE123C] disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
