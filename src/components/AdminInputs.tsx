import React, { useRef, useState } from 'react';
import { Eye, EyeOff, Upload, Loader2 } from 'lucide-react';
import { SafeImage } from './SafeImage';

export function PasswordField({
  id,
  label,
  value,
  onChange,
  placeholder,
  disabled,
  autoFocus,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium text-[#C8DAD0]">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          autoFocus={autoFocus}
          autoComplete="off"
          className="min-h-[48px] w-full rounded-xl border border-[#295E49] bg-[#081711] px-4 pr-28 text-sm text-[#F2F7F4] placeholder:text-[#6B8779] focus:border-[#F97316] focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 disabled:opacity-50"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          disabled={disabled}
          className="absolute right-2 top-1/2 flex min-h-[36px] -translate-y-1/2 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#A5BEB1] transition-colors hover:bg-[#133427] hover:text-[#F2F7F4] disabled:opacity-50"
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          <span>{show ? 'Hide' : 'Show'}</span>
        </button>
      </div>
    </div>
  );
}

export function FieldInput({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-[#C8DAD0]">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-h-[44px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3.5 text-sm text-[#F2F7F4] placeholder:text-[#6B8779] focus:border-[#F97316] focus:outline-none focus:ring-2 focus:ring-[#F97316]/25"
      />
    </div>
  );
}

export function FieldTextarea({
  label,
  value,
  onChange,
  rows = 4,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-[#C8DAD0]">{label}</label>
      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3.5 py-2.5 text-sm leading-relaxed text-[#F2F7F4] placeholder:text-[#6B8779] focus:border-[#F97316] focus:outline-none focus:ring-2 focus:ring-[#F97316]/25"
      />
    </div>
  );
}

export function ImageField({
  label,
  value,
  onChange,
  sessionToken,
  onError,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  sessionToken: string;
  onError: (msg: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      onError('Please choose a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      onError('Image must be smaller than 2.5 MB.');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      onChange(data.url);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-[#C8DAD0]">{label}</label>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-[#1C4736] bg-[#081711]">
          <SafeImage src={value} alt={label} className="h-full w-full object-cover" />
        </div>
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="https://... or upload an image"
            className="min-h-[44px] flex-1 rounded-xl border border-[#1C4736] bg-[#081711] px-3.5 text-sm text-[#F2F7F4] placeholder:text-[#6B8779] focus:border-[#F97316] focus:outline-none"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#295E49] bg-[#133427] px-4 text-xs font-semibold text-[#F2F7F4] transition-colors hover:border-[#F97316] hover:text-[#FB923C] disabled:opacity-60"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            <span>{uploading ? 'Uploading' : 'Upload'}</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleFile}
          />
        </div>
      </div>
    </div>
  );
}
