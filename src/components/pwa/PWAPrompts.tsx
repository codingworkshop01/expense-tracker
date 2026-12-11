import { Download, RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/button';
import { usePWAInstall } from '@/hooks/usePWAInstall';

export function PWAPrompts() {
  const { canInstall, promptInstall } = usePWAInstall();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  return (
    <div className="fixed bottom-20 right-4 z-40 flex flex-col gap-2 md:bottom-5">
      {needRefresh ? (
        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-lg">
          <RefreshCw className="h-4 w-4 text-primary shrink-0" />
          <div className="text-xs">
            <p className="font-semibold">Update available</p>
            <p className="text-muted-foreground">Reload to use the latest version.</p>
          </div>
          <Button size="sm" onClick={() => updateServiceWorker(true)}>
            Update
          </Button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Dismiss update"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {canInstall ? (
        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-lg">
          <Download className="h-4 w-4 text-primary shrink-0" />
          <div className="text-xs">
            <p className="font-semibold">Install FinTrack</p>
            <p className="text-muted-foreground">Use offline as a standalone app.</p>
          </div>
          <Button size="sm" onClick={() => void promptInstall()}>
            Install
          </Button>
        </div>
      ) : null}
    </div>
  );
}
