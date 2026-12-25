import type { PlayerAvatar } from '@sekotakbangjek/shared';
import { PRESET_AVATARS } from '@sekotakbangjek/shared';

interface AvatarDisplayProps {
  avatar: PlayerAvatar;
  size?: number;
}

export function AvatarDisplay({ avatar, size = 48 }: AvatarDisplayProps) {
  if (avatar.type === 'drawing') {
    return (
      <img
        src={avatar.dataUrl}
        alt="Avatar gambar pemain"
        width={size}
        height={size}
        style={{
          width: size,
          height: size,
          borderRadius: 6,
          border: '2px solid #0d1b1e',
          background: '#fffdf5',
          objectFit: 'cover',
          flexShrink: 0,
        }}
      />
    );
  }

  const preset = PRESET_AVATARS.find((p) => p.id === avatar.presetId) ?? PRESET_AVATARS[0];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-label={preset.label}
      style={{
        width: size,
        height: size,
        borderRadius: 6,
        border: '2px solid #0d1b1e',
        flexShrink: 0,
        display: 'block',
      }}
    >
      <rect width="64" height="64" fill={preset.bg} />
      {/* Retro diagonal highlight */}
      <polygon points="0,0 26,0 0,26" fill="rgba(255,255,255,0.14)" />
      {/* Shoulders */}
      <path d="M12 64 C14 48, 50 48, 52 64 Z" fill={preset.accent} stroke="#0d1b1e" strokeWidth="2.5" />
      {/* Head */}
      <circle cx="32" cy="31" r="15" fill={preset.skin} stroke="#0d1b1e" strokeWidth="2.5" />
      {/* Hair base */}
      <path d="M17 28 C17 15, 47 15, 47 28 C43 22, 22 22, 17 28 Z" fill="#182026" />
      {/* Eyes */}
      <circle cx="26.5" cy="31" r="2.2" fill="#0d1b1e" />
      <circle cx="37.5" cy="31" r="2.2" fill="#0d1b1e" />
      {/* Grin */}
      <path d="M26 38 Q32 43 38 38" fill="none" stroke="#0d1b1e" strokeWidth="2.4" strokeLinecap="round" />

      {/* Character-specific local Y2K props */}
      {preset.prop === 'headset' && (
        <g stroke="#0d1b1e" strokeWidth="2">
          <path d="M15 31 A17 17 0 0 1 49 31" fill="none" stroke={preset.accent} strokeWidth="4" />
          <rect x="11" y="25" width="7" height="14" rx="3" fill={preset.accent} />
          <rect x="46" y="25" width="7" height="14" rx="3" fill={preset.accent} />
        </g>
      )}
      {preset.prop === 'glasses' && (
        <g fill="rgba(255,255,255,0.55)" stroke="#0d1b1e" strokeWidth="2">
          <rect x="20" y="27" width="10" height="7" rx="1.5" />
          <rect x="34" y="27" width="10" height="7" rx="1.5" />
          <line x1="30" y1="30" x2="34" y2="30" />
        </g>
      )}
      {preset.prop === 'shades' && (
        <g fill="#0d1b1e" stroke={preset.accent} strokeWidth="1.5">
          <rect x="19" y="27" width="11" height="7" rx="2" />
          <rect x="34" y="27" width="11" height="7" rx="2" />
          <line x1="30" y1="30" x2="34" y2="30" stroke="#0d1b1e" strokeWidth="2" />
        </g>
      )}
      {preset.prop === 'coffee' && (
        <g stroke="#0d1b1e" strokeWidth="1.8">
          <rect x="44" y="42" width="12" height="16" rx="2" fill="#ffffff" />
          <rect x="44" y="47" width="12" height="7" fill="#c68642" />
          <line x1="50" y1="36" x2="50" y2="42" stroke="#1b9aaa" strokeWidth="2.5" />
        </g>
      )}
      {preset.prop === 'cap' && (
        <g stroke="#0d1b1e" strokeWidth="2">
          <path d="M16 23 C18 11, 46 11, 48 23 Z" fill={preset.accent} />
          <rect x="15" y="21" width="38" height="4" rx="2" fill={preset.accent} />
        </g>
      )}
      {preset.prop === 'helmet' && (
        <g stroke="#0d1b1e" strokeWidth="2">
          <path d="M14 29 C14 11, 50 11, 50 29 Z" fill="#2a9d8f" />
          <rect x="17" y="24" width="30" height="5" rx="2" fill={preset.accent} />
        </g>
      )}
      {preset.prop === 'bandana' && (
        <g stroke="#0d1b1e" strokeWidth="1.8">
          <rect x="16" y="20" width="32" height="6" fill={preset.accent} />
          <polygon points="48,22 58,18 56,28" fill={preset.accent} />
        </g>
      )}
      {preset.prop === 'beanie' && (
        <g stroke="#0d1b1e" strokeWidth="2">
          <path d="M17 24 C17 11, 47 11, 47 24 Z" fill="#182026" />
          <rect x="16" y="21" width="32" height="5" rx="2" fill={preset.accent} />
        </g>
      )}
      {preset.prop === 'scarf' && (
        <path
          d="M15 31 C15 11, 49 11, 49 31 L52 50 L12 50 Z"
          fill="none"
          stroke={preset.accent}
          strokeWidth="4.5"
        />
      )}
      {preset.prop === 'whistle' && (
        <g stroke="#0d1b1e" strokeWidth="1.8">
          <circle cx="48" cy="52" r="5" fill="#e9d8a6" />
          <rect x="49" y="48" width="9" height="4" fill="#e9d8a6" />
        </g>
      )}
      {preset.prop === 'bowl' && (
        <g stroke="#0d1b1e" strokeWidth="1.8">
          <path d="M39 50 Q48 60 57 50 Z" fill="#f2b705" />
          <line x1="45" y1="42" x2="54" y2="51" stroke="#6c3d15" strokeWidth="2.5" />
        </g>
      )}
      {preset.prop === 'sweat' && (
        <path d="M47 20 Q51 27 47 30 Q43 27 47 20 Z" fill="#4cc9f0" stroke="#0d1b1e" strokeWidth="1.6" />
      )}
    </svg>
  );
}
