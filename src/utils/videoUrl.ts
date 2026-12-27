export interface ParsedVideoSource {
  kind: 'embed' | 'direct' | 'link' | 'empty';
  src: string;
  originalUrl: string;
  thumbnailUrl?: string;
}

const DIRECT_VIDEO_EXTENSIONS = /\.(mp4|webm|ogg|mov)(\?.*)?$/i;

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function parseVideoUrl(rawUrl?: string): ParsedVideoSource {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) {
    return { kind: 'empty', src: '', originalUrl: '' };
  }

  if (!isSafeHttpUrl(trimmed)) {
    return { kind: 'empty', src: '', originalUrl: '' };
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    // YouTube watch / shorts / live / embed / youtu.be
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (url.pathname === '/watch') {
        const videoId = url.searchParams.get('v');
        if (videoId && /^[a-zA-Z0-9_\-]{6,20}$/.test(videoId)) {
          return {
            kind: 'embed',
            src: `https://www.youtube.com/embed/${videoId}?rel=0&autoplay=1&playsinline=1&fs=1`,
            originalUrl: trimmed,
            thumbnailUrl: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
          };
        }
      }
      const shortMatch = url.pathname.match(/^\/(shorts|embed|live)\/([a-zA-Z0-9_\-]{6,20})/);
      if (shortMatch) {
        return {
          kind: 'embed',
          src: `https://www.youtube.com/embed/${shortMatch[2]}?rel=0&autoplay=1&playsinline=1&fs=1`,
          originalUrl: trimmed,
          thumbnailUrl: `https://img.youtube.com/vi/${shortMatch[2]}/hqdefault.jpg`,
        };
      }
    }

    if (host === 'youtu.be') {
      const videoId = url.pathname.replace(/^\//, '').split('/')[0];
      if (videoId && /^[a-zA-Z0-9_\-]{6,20}$/.test(videoId)) {
        return {
          kind: 'embed',
          src: `https://www.youtube.com/embed/${videoId}?rel=0&autoplay=1&playsinline=1&fs=1`,
          originalUrl: trimmed,
          thumbnailUrl: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
        };
      }
    }

    // Vimeo
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const vimeoMatch = url.pathname.match(/(?:\/video)?\/(\d{6,12})/);
      if (vimeoMatch) {
        return {
          kind: 'embed',
          src: `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=1`,
          originalUrl: trimmed,
        };
      }
    }

    // Direct video file (fragment #t=0.5 shows a frame from the video as cover)
    if (DIRECT_VIDEO_EXTENSIONS.test(url.pathname)) {
      return {
        kind: 'direct',
        src: trimmed.includes('#t=') ? trimmed : `${trimmed}#t=0.5`,
        originalUrl: trimmed,
      };
    }

    // Google Drive preview embed
    if (host === 'drive.google.com') {
      const driveMatch = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_\-]+)/);
      if (driveMatch) {
        return {
          kind: 'embed',
          src: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
          originalUrl: trimmed,
        };
      }
    }

    return { kind: 'link', src: trimmed, originalUrl: trimmed };
  } catch {
    return { kind: 'empty', src: '', originalUrl: '' };
  }
}
