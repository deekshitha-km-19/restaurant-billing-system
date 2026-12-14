import { useState } from 'react';
import { Utensils } from 'lucide-react';

interface DishVisualProps {
  imageUrl?: string;
  name: string;
  categoryName: string;
  className?: string;
}

export function DishVisual({ imageUrl, name, categoryName, className = 'h-44 w-full' }: DishVisualProps) {
  const [failed, setFailed] = useState(false);

  if (imageUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#0A1224] ${className}`}>
        <img
          src={imageUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070C17]/70 via-transparent to-transparent" />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#0F1B33] via-[#0B1325] to-[#17223B] px-4 text-center ${className}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 120 80"
        className="mb-2 h-12 w-16 text-[#D4AF37]/45"
        fill="none"
      >
        <circle cx="60" cy="40" r="28" stroke="currentColor" strokeWidth="1.25" strokeDasharray="3 3" />
        <circle cx="60" cy="40" r="19" stroke="currentColor" strokeWidth="1.25" />
        <path d="M22 22v36M18 22v14c0 3 2 5 4 5s4-2 4-5V22M98 22v36M98 22c5 4 6 12 0 17" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-[#D4AF37]/80">
        <Utensils className="h-3 w-3" />
        <span>{categoryName}</span>
      </div>
    </div>
  );
}
