import React from 'react'

interface AvaAvatarProps {
  isSpeaking: boolean
  isListening?: boolean
  statusText?: string
  compact?: boolean
}

export const AvaAvatar: React.FC<AvaAvatarProps> = ({
  isSpeaking,
  isListening = false,
  statusText,
  compact = false,
}) => {
  return (
    <div
      className={`relative overflow-hidden rounded-lg border-2 transition-colors ${
        isSpeaking
          ? 'border-[#F26522] shadow-[0_0_0_3px_rgba(242,101,34,0.18)]'
          : isListening
            ? 'border-emerald-500/80'
            : 'border-slate-300'
      } bg-gradient-to-b from-[#d8e0e8] via-[#c7d2dd] to-[#aebbc9] ${
        compact ? 'aspect-[4/3]' : 'aspect-[4/3] w-full'
      }`}
    >
      {/* Subtle studio office background */}
      <svg
        viewBox="0 0 400 300"
        className="h-full w-full select-none"
        role="img"
        aria-label="OPIc Interviewer Ava"
      >
        <defs>
          <linearGradient id="officeWall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e5eaf0" />
            <stop offset="100%" stopColor="#cfd8e3" />
          </linearGradient>
          <linearGradient id="windowGlow" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#dbeafe" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id="skinTone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f8d8c4" />
            <stop offset="100%" stopColor="#ecc0a6" />
          </linearGradient>
          <linearGradient id="hairTone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4a3228" />
            <stop offset="100%" stopColor="#2e1e17" />
          </linearGradient>
          <linearGradient id="blazerTone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2c3e55" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
        </defs>

        {/* Office backdrop */}
        <rect width="400" height="300" fill="url(#officeWall)" />
        {/* Soft blurred office window & shelf silhouettes */}
        <rect x="20" y="18" width="95" height="150" rx="4" fill="url(#windowGlow)" />
        <line x1="67" y1="18" x2="67" y2="168" stroke="#cbd5e1" strokeWidth="2" opacity="0.6" />
        <line x1="20" y1="93" x2="115" y2="93" stroke="#cbd5e1" strokeWidth="2" opacity="0.6" />

        {/* Right office bookshelf */}
        <rect x="295" y="34" width="88" height="145" rx="3" fill="#bac6d4" opacity="0.55" />
        <rect x="303" y="68" width="72" height="4" fill="#94a3b8" opacity="0.6" />
        <rect x="303" y="116" width="72" height="4" fill="#94a3b8" opacity="0.6" />
        <rect x="307" y="46" width="12" height="22" rx="1" fill="#64748b" opacity="0.45" />
        <rect x="322" y="49" width="10" height="19" rx="1" fill="#f97316" opacity="0.35" />
        <rect x="335" y="44" width="13" height="24" rx="1" fill="#475569" opacity="0.4" />
        <rect x="310" y="92" width="14" height="24" rx="1" fill="#475569" opacity="0.35" />
        <rect x="327" y="96" width="11" height="20" rx="1" fill="#64748b" opacity="0.4" />

        {/* Desk edge at bottom */}
        <rect x="0" y="258" width="400" height="42" fill="#9eaab8" opacity="0.45" />

        {/* Hair Back */}
        <path
          d="M142 126 C136 86, 156 54, 200 54 C244 54, 264 86, 258 126 C262 162, 257 195, 245 215 L155 215 C143 195, 138 162, 142 126 Z"
          fill="url(#hairTone)"
        />

        {/* Shoulders & Blazer */}
        <path
          d="M95 300 C102 246, 136 220, 174 214 L226 214 C264 220, 298 246, 305 300 Z"
          fill="url(#blazerTone)"
        />
        {/* White inner blouse V-neck */}
        <path d="M174 214 L200 264 L226 214 Z" fill="#f8fafc" />
        {/* Blazer lapels */}
        <path d="M174 214 L158 240 L186 270 L200 264 Z" fill="#334155" />
        <path d="M226 214 L242 240 L214 270 L200 264 Z" fill="#334155" />

        {/* Neck */}
        <path d="M184 184 L184 220 Q200 232 216 220 L216 184 Z" fill="url(#skinTone)" />
        <path d="M184 196 Q200 206 216 196 L216 186 L184 186 Z" fill="#d9a589" opacity="0.45" />

        {/* Ears */}
        <ellipse cx="151" cy="142" rx="7" ry="12" fill="#ecc0a6" />
        <ellipse cx="249" cy="142" rx="7" ry="12" fill="#ecc0a6" />
        {/* Subtle pearl earrings */}
        <circle cx="151" cy="153" r="2.6" fill="#f8fafc" />
        <circle cx="249" cy="153" r="2.6" fill="#f8fafc" />

        {/* Face */}
        <path
          d="M153 128 C153 92, 173 74, 200 74 C227 74, 247 92, 247 128 C247 166, 227 196, 200 196 C173 196, 153 166, 153 128 Z"
          fill="url(#skinTone)"
        />

        {/* Hair Front Bangs */}
        <path
          d="M150 128 C150 86, 172 64, 202 64 C232 64, 250 86, 250 128 C244 108, 232 95, 214 90 C196 86, 176 92, 162 110 C156 117, 153 122, 150 128 Z"
          fill="url(#hairTone)"
        />

        {/* Eyebrows */}
        <path
          d="M167 121 Q178 116 189 120"
          fill="none"
          stroke="#4a3228"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M211 120 Q222 116 233 121"
          fill="none"
          stroke="#4a3228"
          strokeWidth="2.6"
          strokeLinecap="round"
        />

        {/* Eyes */}
        <ellipse cx="179" cy="133" rx="6.5" ry="5" fill="#ffffff" />
        <circle cx="179.5" cy="133" r="3.4" fill="#3b2f2f" />
        <circle cx="180.8" cy="131.6" r="1.2" fill="#ffffff" />

        <ellipse cx="221" cy="133" rx="6.5" ry="5" fill="#ffffff" />
        <circle cx="220.5" cy="133" r="3.4" fill="#3b2f2f" />
        <circle cx="221.8" cy="131.6" r="1.2" fill="#ffffff" />

        {/* Gentle blush */}
        <ellipse cx="168" cy="152" rx="9" ry="5" fill="#f4978e" opacity="0.22" />
        <ellipse cx="232" cy="152" rx="9" ry="5" fill="#f4978e" opacity="0.22" />

        {/* Nose */}
        <path
          d="M200 135 L197 151 Q200 154 204 151"
          fill="none"
          stroke="#c9957a"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Mouth (animated open/closed talk state when speaking) */}
        {isSpeaking ? (
          <g>
            <ellipse cx="200" cy="168" rx="11" ry="6.5" fill="#9f4a4d">
              <animate
                attributeName="ry"
                values="3;7;2.5;6;3.5;7;3"
                dur="0.85s"
                repeatCount="indefinite"
              />
              <animate
                attributeName="rx"
                values="10;12;9.5;11.5;10"
                dur="0.85s"
                repeatCount="indefinite"
              />
            </ellipse>
            <path d="M191 165 Q200 167 209 165" stroke="#ffffff" strokeWidth="1.6" fill="none" opacity="0.85" />
          </g>
        ) : (
          <path
            d="M187 166 Q200 175 213 166"
            fill="none"
            stroke="#b55d60"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        )}
      </svg>

      {/* Authentic Studio Lower-Third Overlay */}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-slate-950/80 via-slate-900/45 to-transparent px-3 py-2 text-white">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              isSpeaking
                ? 'bg-[#F26522] animate-pulse'
                : isListening
                  ? 'bg-emerald-400 animate-pulse'
                  : 'bg-slate-400'
            }`}
          />
          <span className="text-xs font-semibold tracking-wide">AVA</span>
          <span className="text-[11px] text-slate-300">OPIc Interviewer</span>
        </div>

        {isSpeaking ? (
          <div className="flex items-end gap-0.5 h-3.5" aria-label="Speaking">
            <span className="w-1 h-full bg-[#F26522] rounded-full animate-eq-1 origin-bottom" />
            <span className="w-1 h-full bg-[#F26522] rounded-full animate-eq-2 origin-bottom" />
            <span className="w-1 h-full bg-[#F26522] rounded-full animate-eq-3 origin-bottom" />
            <span className="w-1 h-full bg-[#F26522] rounded-full animate-eq-4 origin-bottom" />
          </div>
        ) : statusText ? (
          <span className="text-[11px] font-medium text-slate-200">{statusText}</span>
        ) : null}
      </div>
    </div>
  )
}
