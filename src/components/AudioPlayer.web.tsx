// Web: play with an audio element directly
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { loadedAudio } from '../utils/audioPreload';

export interface AudioPlayerHandle {
  play: (url: string) => void;
}

interface Props {
  onFinished: (url: string, failed: boolean) => void;
}

const AudioPlayer = forwardRef<AudioPlayerHandle, Props>(({ onFinished }, ref) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => () => audioRef.current?.pause(), []);

  useImperativeHandle(ref, () => ({
    play: (url) => {
      audioRef.current?.pause();
      const audio = new Audio(loadedAudio(url) ?? url);
      audioRef.current = audio;
      // A failed load fires onerror and rejects play(): report it once
      let reported = false;
      const finish = (failed: boolean) => {
        if (reported || audioRef.current !== audio) return;
        reported = true;
        onFinished(url, failed);
      };
      audio.onended = () => finish(false);
      audio.onerror = () => finish(true);
      audio.play().catch((e: unknown) => {
        if ((e as { name?: string } | null)?.name !== 'AbortError') finish(true);
      });
    },
  }));

  return null;
});

AudioPlayer.displayName = 'AudioPlayer';
export default AudioPlayer;
