import React from 'react';
import { ChatBubbleConfig } from '../types';

interface ChatBubbleFrameProps {
  imageUrl: string;
  config?: ChatBubbleConfig | null;
  children: React.ReactNode;
  className?: string;
}

const isSafeBubbleUrl = (url: string): boolean => {
  return /^(https?:\/\/|data:image\/)/i.test(url.trim());
};

export const ChatBubbleFrame: React.FC<ChatBubbleFrameProps> = ({
  imageUrl,
  config,
  children,
  className = '',
}) => {
  const safeUrl = imageUrl && isSafeBubbleUrl(imageUrl) ? imageUrl.trim() : '';
  const textColor = config?.textColor || '#FFFFFF';
  const padX = typeof config?.padX === 'number' ? Math.max(4, Math.min(48, config.padX)) : 18;
  const padY = typeof config?.padY === 'number' ? Math.max(4, Math.min(36, config.padY)) : 10;
  const sliceMode = config?.sliceMode === 'nineSlice' ? 'nineSlice' : 'stretch';
  const slicePercent = typeof config?.slicePercent === 'number'
    ? Math.max(5, Math.min(48, config.slicePercent))
    : 28;

  if (!safeUrl) {
    return (
      <div className={`bg-black/20 backdrop-blur-sm px-3 py-2 rounded-xl max-w-[85%] shadow-sm overflow-hidden ${className}`}>
        {children}
      </div>
    );
  }

  if (sliceMode === 'nineSlice') {
    const escapedUrl = safeUrl.replace(/["\\]/g, '\\$&');
    return (
      <div
        className={`relative inline-block max-w-[88%] min-w-[54px] min-h-[34px] box-border ${className}`}
        style={{
          borderStyle: 'solid',
          borderWidth: `${padY}px ${padX}px`,
          borderImageSource: `url("${escapedUrl}")`,
          borderImageSlice: `${slicePercent}% fill`,
          borderImageRepeat: 'stretch',
          color: textColor,
        }}
      >
        <div className="relative z-10 break-words whitespace-pre-wrap" style={{ color: textColor }}>
          {children}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative inline-block max-w-[88%] min-w-[56px] min-h-[34px] ${className}`}
      style={{ color: textColor }}
    >
      <img
        src={safeUrl}
        alt=""
        draggable={false}
        className="absolute inset-0 w-full h-full object-fill pointer-events-none select-none z-0"
      />
      <div
        className="relative z-10 break-words whitespace-pre-wrap"
        style={{
          paddingLeft: `${padX}px`,
          paddingRight: `${padX}px`,
          paddingTop: `${padY}px`,
          paddingBottom: `${padY}px`,
          color: textColor,
        }}
      >
        {children}
      </div>
    </div>
  );
};
