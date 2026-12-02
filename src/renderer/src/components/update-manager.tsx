import { useEffect, useState } from 'react'
import { Download, RefreshCw, RotateCw } from 'lucide-react'
import { Button } from './ui/button'

export function UpdateManager() {
  const [status, setStatus] = useState<string>('')
  const [hasUpdate, setHasUpdate] = useState<boolean>(false)
  const [progress, setProgress] = useState<number>(0)
  const [isDownloaded, setIsDownloaded] = useState<boolean>(false)
  const [checking, setChecking] = useState<boolean>(false)

  useEffect(() => {
    window.api.onUpdateStatus((text) => {
      setStatus(text)
      if (!text.toLowerCase().includes('checking')) {
        setChecking(false)
      }
    })

    window.api.onUpdateError((err) => {
      setStatus(`Error: ${err}`)
      setChecking(false)
    })

    window.api.onUpdateAvailable((info) => {
      setStatus(`v${info.version} available`)
      setHasUpdate(true)
      setChecking(false)
    })

    window.api.onUpdateProgress((percent) => {
      setProgress(Math.round(percent))
    })

    window.api.onUpdateDownloaded(() => {
      setIsDownloaded(true)
      setStatus('Ready to install')
    })
  }, [])

  const handleCheck = () => {
    setChecking(true)
    window.api.checkForUpdate()
  }

  return (
    <div className="flex items-center gap-2">
      {status && !hasUpdate && (
        <span className="hidden lg:inline-block max-w-[200px] truncate text-xs text-muted-foreground">
          {status}
        </span>
      )}

      {!hasUpdate && (
        <Button
          variant="outline"
          size="sm"
          onClick={handleCheck}
          disabled={checking}
          className="h-8 gap-1.5 rounded-lg border-slate-200/80 text-xs font-medium text-slate-600 hover:border-primary/30 hover:text-primary"
        >
          <RefreshCw className={`size-3.5 ${checking ? 'animate-spin' : ''}`} />
          <span>{checking ? 'Checking...' : 'Check Updates'}</span>
        </Button>
      )}

      {hasUpdate && !isDownloaded && progress === 0 && (
        <Button
          size="sm"
          onClick={() => window.api.startDownload()}
          className="h-8 gap-1.5 rounded-lg bg-accent text-[#032C4C] hover:bg-accent/90 font-semibold text-xs shadow-xs"
        >
          <Download className="size-3.5" />
          <span>Download {status}</span>
        </Button>
      )}

      {progress > 0 && !isDownloaded && (
        <div className="flex items-center gap-2 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-medium text-primary">
          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-primary/15">
            <div
              className="h-full bg-accent transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="tabular-nums">{progress}%</span>
        </div>
      )}

      {isDownloaded && (
        <Button
          size="sm"
          onClick={() => window.api.quitAndInstall()}
          className="h-8 gap-1.5 rounded-lg bg-primary text-white text-xs font-medium"
        >
          <RotateCw className="size-3.5" />
          <span>Restart & Install</span>
        </Button>
      )}
    </div>
  )
}
