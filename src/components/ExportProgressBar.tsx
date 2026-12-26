"use client";

export interface ExportProgressState {
  title: string;
  stage: string;
  percent: number;
}

/**
 * Inline Canva-style progress bar used inside ExportDialog while pressing a file.
 */
export function ExportProgressPanel({
  progress,
}: {
  progress: ExportProgressState;
}) {
  const clamped = Math.max(4, Math.min(100, Math.round(progress.percent)));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-label={progress.title}
      className="px-5 py-6 space-y-4"
    >
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-wall truncate">
            {progress.title}
          </p>
          <p className="mt-0.5 text-[12px] text-ash-dark truncate">
            {progress.stage}
          </p>
        </div>
        <span className="shrink-0 font-mono text-[13px] font-semibold text-pink-vivid">
          {clamped}%
        </span>
      </div>

      <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/10">
        <div
          style={{ width: `${clamped}%` }}
          className="h-full rounded-full bg-gradient-to-r from-pink-228 to-pink-vivid transition-[width] duration-200 ease-out"
        />
      </div>

      <p className="font-mono text-[10px] text-ash-dark/70">
        Runs straight on your machine. No server queue, no babysitting.
      </p>
    </div>
  );
}

/**
 * Floating Canva-style bottom-right progress card for Sheet PDF, Die-Cut PNG,
 * and quick top-bar Copy PNG exports.
 */
export function FloatingExportProgress({
  progress,
}: {
  progress: ExportProgressState | null;
}) {
  if (!progress) return null;
  const clamped = Math.max(4, Math.min(100, Math.round(progress.percent)));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-label={progress.title}
      className="anim-pop-up fixed right-4 sm:right-6 bottom-22 z-50 w-[290px] sm:w-[320px] spray-dock rounded-[12px] p-4 shadow-[0_18px_44px_rgba(0,0,0,0.55)]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[13px] font-semibold text-wall truncate">
          <span className="h-2 w-2 shrink-0 rounded-full bg-pink-vivid animate-pulse" />
          <span className="truncate">{progress.title}</span>
        </span>
        <span className="shrink-0 font-mono text-[12px] font-semibold text-pink-vivid">
          {clamped}%
        </span>
      </div>

      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          style={{ width: `${clamped}%` }}
          className="h-full rounded-full bg-gradient-to-r from-pink-228 to-pink-vivid transition-[width] duration-200 ease-out"
        />
      </div>

      <p className="mt-2 truncate font-mono text-[10px] text-ash-dark">
        {progress.stage}
      </p>
    </div>
  );
}
