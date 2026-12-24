import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ErrorAlertProps {
  message: string;
  onDismiss?: () => void;
}

export const ErrorAlert: React.FC<ErrorAlertProps> = ({ message, onDismiss }) => {
  return (
    <div className="flex items-start justify-between rounded-xl border border-rose-500/30 bg-rose-950/30 p-4 text-rose-200 shadow-lg backdrop-blur-md">
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 flex-shrink-0 text-rose-400 mt-0.5" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-rose-300">Analysis Error</p>
          <p className="text-xs text-rose-300/80 leading-relaxed">{message}</p>
        </div>
      </div>

      {onDismiss && (
        <button
          onClick={onDismiss}
          className="rounded p-1 text-rose-400 hover:bg-rose-900/40 hover:text-rose-200 transition-colors"
          title="Dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
};
