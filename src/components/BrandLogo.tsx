import React, { useState } from 'react';
import { Workflow } from 'lucide-react';
import { cn } from '../lib/utils';

export const BrandLogo: React.FC<{
  collapsed?: boolean;
  className?: string;
}> = ({ collapsed = false, className }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={cn('flex items-center gap-2.5 min-w-0', className)}>
      {!imgFailed ? (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-0.5 shadow-sm dark:border-slate-700">
          <img
            src="https://www.legendaryone.in/logo.png"
            alt="Legendary One"
            className="h-full w-full object-contain"
            onError={() => setImgFailed(true)}
          />
        </div>
      ) : (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm">
          <Workflow className="h-4.5 w-4.5" />
        </div>
      )}
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              LEO WorkflowX
            </span>
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-limeaccent-500" />
          </div>
          <p className="truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
            Powered by Legendary One
          </p>
        </div>
      )}
    </div>
  );
};
