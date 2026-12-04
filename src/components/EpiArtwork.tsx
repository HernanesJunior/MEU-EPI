import { useEffect, useState } from 'react';
import { Eye, Footprints, HardHat, Headphones, Hand, Shield, Shirt } from 'lucide-react';

interface EpiArtworkProps {
  imageUrl?: string;
  category: string;
  name: string;
  className?: string;
}

function getCategoryIcon(category: string) {
  const lower = category.toLowerCase();
  if (lower.includes('cabeça')) return HardHat;
  if (lower.includes('auditiv')) return Headphones;
  if (lower.includes('visual') || lower.includes('ocular')) return Eye;
  if (lower.includes('mão')) return Hand;
  if (lower.includes('pé')) return Footprints;
  if (lower.includes('corporal')) return Shirt;
  return Shield;
}

export function EpiArtwork({ imageUrl, category, name, className = 'h-40 w-full' }: EpiArtworkProps) {
  const [failed, setFailed] = useState(false);
  const Icon = getCategoryIcon(category);

  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);

  const cleanUrl = imageUrl?.trim();

  if (cleanUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#F4F8FB] ${className}`}>
        <img
          src={cleanUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-[#F4F8FB] flex flex-col items-center justify-center gap-2 border-b border-[#E6EEF5] ${className}`}
    >
      <div className="w-12 h-12 rounded-2xl bg-white border border-[#E6EEF5] flex items-center justify-center text-[#066294]">
        <Icon className="w-6 h-6" />
      </div>
      <span className="text-xs font-medium text-slate-500 px-3 text-center truncate max-w-full">
        {category}
      </span>
    </div>
  );
}
