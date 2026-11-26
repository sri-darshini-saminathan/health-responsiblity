import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface ExerciseVideoPlayerProps {
  title: string;
  videoUrl: string | null;
  available: boolean;
  mimeType?: string;
  summaryText?: string;
  repetitionRule?: string;
}

function formatVideoTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const ExerciseVideoPlayer: React.FC<ExerciseVideoPlayerProps> = ({
  title,
  videoUrl,
  available,
  summaryText,
  repetitionRule,
}) => {
  const { fetchAuthorizedBlobUrl } = useAuth();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [resolvedSrc, setResolvedSrc] = useState<string | null>(null);
  const [loadingVideo, setLoadingVideo] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  // Never automatically start with sound
  const [isMuted, setIsMuted] = useState(true);
  const [volume, setVolume] = useState(0.75);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    let active = true;
    let createdBlobUrl: string | null = null;

    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setLoadFailed(false);

    if (!available || !videoUrl) {
      setResolvedSrc(null);
      setLoadingVideo(false);
      return;
    }

    if (videoUrl.startsWith('/api/')) {
      setLoadingVideo(true);
      setResolvedSrc(null);
      fetchAuthorizedBlobUrl(videoUrl)
        .then((blobUrl) => {
          if (!active) {
            URL.revokeObjectURL(blobUrl);
            return;
          }
          createdBlobUrl = blobUrl;
          setResolvedSrc(blobUrl);
          setLoadingVideo(false);
        })
        .catch(() => {
          if (active) {
            setLoadFailed(true);
            setLoadingVideo(false);
          }
        });
    } else {
      setResolvedSrc(videoUrl);
      setLoadingVideo(false);
    }

    return () => {
      active = false;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [available, videoUrl, fetchAuthorizedBlobUrl]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    videoEl.muted = isMuted;
    videoEl.volume = isMuted ? 0 : volume;
  }, [isMuted, volume, resolvedSrc]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const togglePlayPause = useCallback(async () => {
    const videoEl = videoRef.current;
    if (!videoEl || !resolvedSrc) return;
    if (videoEl.paused || videoEl.ended) {
      try {
        await videoEl.play();
      } catch {
        // Fallback if browser blocks unmuted play: keep muted and play
        videoEl.muted = true;
        setIsMuted(true);
        await videoEl.play().catch(() => {});
      }
    } else {
      videoEl.pause();
    }
  }, [resolvedSrc]);

  const handleReplay = useCallback(async () => {
    const videoEl = videoRef.current;
    if (!videoEl || !resolvedSrc) return;
    videoEl.currentTime = 0;
    setCurrentTime(0);
    try {
      await videoEl.play();
    } catch {
      videoEl.muted = true;
      setIsMuted(true);
      await videoEl.play().catch(() => {});
    }
  }, [resolvedSrc]);

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    const videoEl = videoRef.current;
    if (!videoEl || !Number.isFinite(nextTime)) return;
    videoEl.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVol = Number(e.target.value);
    setVolume(nextVol);
    if (nextVol === 0) {
      setIsMuted(true);
    } else if (isMuted) {
      setIsMuted(false);
    }
  };

  const toggleMute = () => {
    setIsMuted((prev) => !prev);
  };

  const toggleFullscreen = async () => {
    const containerEl = containerRef.current;
    const videoEl = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!containerEl) return;

    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }

    if (containerEl.requestFullscreen) {
      await containerEl.requestFullscreen().catch(() => {});
    } else if (videoEl?.webkitEnterFullscreen) {
      videoEl.webkitEnterFullscreen();
    }
  };

  if (!available || !videoUrl || loadFailed) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center space-y-2.5">
        <div className="w-11 h-11 rounded-full bg-slate-200/80 text-slate-600 flex items-center justify-center mx-auto">
          <VideoOff className="w-5 h-5" />
        </div>
        <div className="text-sm font-semibold text-slate-900">
          Exercise demonstration video is not available yet.
        </div>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Follow the written step-by-step instructions below or check back after your clinician uploads a video.
        </p>
      </div>
    );
  }

  const maxDuration = duration > 0 ? duration : 0;

  return (
    <div
      ref={containerRef}
      className={`rounded-2xl border border-slate-200 bg-slate-950 overflow-hidden shadow-sm ${
        isFullscreen ? 'flex flex-col justify-between bg-black' : ''
      }`}
    >
      {/* Responsive Video Viewport */}
      <div className="relative aspect-video w-full bg-slate-900 flex items-center justify-center">
        {loadingVideo && (
          <div className="text-xs font-medium text-slate-300">Loading demonstration video...</div>
        )}
        {resolvedSrc && (
          <video
            ref={videoRef}
            src={resolvedSrc}
            playsInline
            muted={isMuted}
            preload="metadata"
            aria-label={`${title} demonstration video`}
            onClick={togglePlayPause}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              setDuration(Number.isFinite(v.duration) ? v.duration : 0);
            }}
            onTimeUpdate={(e) => {
              setCurrentTime(e.currentTarget.currentTime);
            }}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            onError={() => setLoadFailed(true)}
            className="w-full h-full object-contain cursor-pointer"
          />
        )}

        {/* Center Play overlay when paused/not started */}
        {!loadingVideo && resolvedSrc && !isPlaying && (
          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={`Play ${title} demonstration video`}
            className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-teal-600/95 hover:bg-teal-500 text-white shadow-lg flex items-center justify-center transition-transform hover:scale-105"
          >
            <Play className="w-6 h-6 ml-0.5" />
          </button>
        )}
      </div>

      {/* Custom Responsive Controls Bar */}
      <div className="bg-slate-900 text-slate-100 px-3.5 py-2.5 space-y-2 border-t border-slate-800">
        {/* Progress Bar */}
        <div className="flex items-center gap-2.5">
          <span className="text-[11px] font-mono-tabular text-slate-300 w-9 shrink-0">
            {formatVideoTime(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={maxDuration || 100}
            step={0.05}
            value={maxDuration > 0 ? Math.min(currentTime, maxDuration) : 0}
            onChange={handleSeek}
            disabled={maxDuration === 0}
            aria-label="Video progress bar"
            className="w-full h-1.5 accent-teal-500 bg-slate-700 rounded-lg cursor-pointer"
          />
          <span className="text-[11px] font-mono-tabular text-slate-400 w-9 text-right shrink-0">
            {formatVideoTime(maxDuration)}
          </span>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlayPause}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-lg transition-colors"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>

            <button
              type="button"
              onClick={handleReplay}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Replay
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Volume control */}
            <div className="flex items-center gap-1.5 bg-slate-800/80 px-2 py-1 rounded-lg">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                className="text-slate-200 hover:text-white p-0.5"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-teal-400" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                aria-label="Volume control"
                className="w-16 sm:w-20 h-1 accent-teal-500 bg-slate-700 rounded-lg cursor-pointer"
              />
            </div>

            {/* Fullscreen option */}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
            >
              {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Full Screen'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Caption strip below controls when not fullscreen */}
      {!isFullscreen && (summaryText || repetitionRule) && (
        <div className="bg-slate-50 px-4 py-2.5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-[11px] text-slate-600">
          <span>{summaryText}</span>
          {repetitionRule && (
            <span className="font-semibold text-teal-800 shrink-0">{repetitionRule}</span>
          )}
        </div>
      )}
    </div>
  );
};
