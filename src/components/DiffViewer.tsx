import React from 'react';

interface DiffViewerProps {
  diffText: string;
  maxHeight?: number;
}

export const DiffViewer: React.FC<DiffViewerProps> = ({ diffText, maxHeight = 280 }) => {
  const lines = diffText.split('\n');
  // Trim redundant unified diff header lines when noisy
  const displayLines = lines.filter(
    (l) => !l.startsWith('Index:') && !l.startsWith('===')
  );

  return (
    <div
      className="overflow-auto rounded-lg border border-white/[0.08] bg-[#0a0a0d] font-mono text-[11.5px] leading-[1.55]"
      style={{ maxHeight }}
    >
      {displayLines.map((line, i) => {
        let rowClass = 'text-zinc-400';
        if (line.startsWith('+++') || line.startsWith('---')) {
          rowClass = 'text-zinc-500 bg-white/[0.02] font-medium';
        } else if (line.startsWith('@@')) {
          rowClass = 'text-blue-400/90 bg-blue-500/[0.06]';
        } else if (line.startsWith('+')) {
          rowClass = 'text-emerald-300 bg-emerald-500/[0.11]';
        } else if (line.startsWith('-')) {
          rowClass = 'text-rose-300 bg-rose-500/[0.11]';
        }
        return (
          <div key={i} className={`whitespace-pre px-3 py-[1px] ${rowClass}`}>
            {line || ' '}
          </div>
        );
      })}
    </div>
  );
};
