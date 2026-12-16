import { useId } from 'react';
import type { VisualGuideKey } from '../types/domain';

type Props = {
  guide: VisualGuideKey;
  side?: 'center' | 'left' | 'right';
  label?: string;
};

/**
 * Minimalist, high-legibility animated editorial SVG visual guides
 * showing directional lifting/lymphatic vectors, tongue-posture profile,
 * or low-impact body posture cues.
 */
export function MovementGuideSvg({ guide, side = 'center', label }: Props) {
  const uid = useId().replace(/:/g, '');
  const isFace = guide.startsWith('face_');
  const clay = '#E29278';
  const sage = '#9DC2A6';
  const line = 'rgba(244, 239, 232, 0.8)';
  const soft = 'rgba(244, 239, 232, 0.24)';
  const haloOuter = 'rgba(244, 239, 232, 0.09)';
  const haloInner = guide === 'face_breath' ? 'rgba(157, 194, 166, 0.18)' : 'rgba(157, 194, 166, 0.11)';

  const renderSideAnchors = (cy: number) => {
    if (side === 'center') return null;
    const leftActive = side === 'left';
    const rightActive = side === 'right';
    return (
      <g aria-hidden="true">
        <circle
          cx="28"
          cy={cy}
          r="12"
          fill={leftActive ? 'rgba(226, 146, 120, 0.22)' : 'rgba(244, 239, 232, 0.04)'}
          stroke={leftActive ? 'rgba(226, 146, 120, 0.72)' : 'rgba(244, 239, 232, 0.14)'}
          strokeWidth="1.2"
        />
        <text
          x="28"
          y={cy + 3.5}
          textAnchor="middle"
          fill={leftActive ? '#F4EFE8' : 'rgba(244, 239, 232, 0.34)'}
          fontSize="10"
          fontWeight={leftActive ? '600' : '500'}
          fontFamily="Plus Jakarta Sans, sans-serif"
          letterSpacing="0.06em"
        >
          L
        </text>
        <circle
          cx="252"
          cy={cy}
          r="12"
          fill={rightActive ? 'rgba(226, 146, 120, 0.22)' : 'rgba(244, 239, 232, 0.04)'}
          stroke={rightActive ? 'rgba(226, 146, 120, 0.72)' : 'rgba(244, 239, 232, 0.14)'}
          strokeWidth="1.2"
        />
        <text
          x="252"
          y={cy + 3.5}
          textAnchor="middle"
          fill={rightActive ? '#F4EFE8' : 'rgba(244, 239, 232, 0.34)'}
          fontSize="10"
          fontWeight={rightActive ? '600' : '500'}
          fontFamily="Plus Jakarta Sans, sans-serif"
          letterSpacing="0.06em"
        >
          R
        </text>
      </g>
    );
  };

  if (guide === 'face_tongue') {
    const arrowClayId = `${uid}-arrow-clay`;
    const haloGradId = `${uid}-tongue-halo`;
    return (
      <svg className="guide-svg" viewBox="0 0 280 260" fill="none" role="img" aria-label={label ?? 'Tongue posture palate guide'}>
        <defs>
          <radialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={sage} stopOpacity="0.12" />
            <stop offset="70%" stopColor={clay} stopOpacity="0.03" />
            <stop offset="100%" stopColor={clay} stopOpacity="0" />
          </radialGradient>
          <marker id={arrowClayId} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 1 L 8 5 L 1 9" stroke={clay} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </marker>
        </defs>
        {/* Subtle concentric breathing halo */}
        <g className="guide-halo" aria-hidden="true">
          <circle cx="138" cy="130" r="98" fill={`url(#${haloGradId})`} />
          <circle cx="138" cy="130" r="96" stroke={haloOuter} strokeWidth="1" />
          <circle cx="138" cy="130" r="78" stroke={haloInner} strokeWidth="1" strokeDasharray="3 5" />
        </g>
        {/* Minimalist side-profile head cutaway */}
        <path
          d="M110 28 C168 28 202 68 202 122 C202 150 186 176 172 198 L172 232 M110 28 C88 46 84 82 70 112 C62 126 78 134 86 138 C82 148 80 158 88 164 C84 176 92 192 110 198 C124 202 132 214 134 232"
          stroke={line}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Hard & soft palate arch */}
        <path d="M92 146 C112 136 140 138 158 156" stroke={sage} strokeWidth="3" strokeLinecap="round" />
        {/* Upper front tooth marker */}
        <rect x="85" y="147" width="6" height="12" rx="2" fill={soft} stroke={line} strokeWidth="1.2" />
        {/* N-spot glow */}
        <circle cx="99" cy="144" r="6" fill={clay} opacity="0.35" className="guide-glow" />
        <circle cx="99" cy="144" r="2.8" fill={clay} />
        {/* Tongue body floating softly against palate */}
        <path d="M98 151 C116 145 140 148 152 166 C140 176 112 176 98 164 Z" fill={clay} opacity="0.28" stroke={clay} strokeWidth="2" />
        {/* Gentle upward suction arrows */}
        <path d="M114 170 L114 152" stroke={clay} strokeWidth="2" className="guide-arrow" markerEnd={`url(#${arrowClayId})`} />
        <path d="M134 172 L134 156" stroke={clay} strokeWidth="2" className="guide-arrow" markerEnd={`url(#${arrowClayId})`} />
        {/* Nasal airflow arrow */}
        <path d="M56 126 C76 122 102 114 128 118" stroke={sage} strokeWidth="1.8" strokeDasharray="4 4" className="guide-arrow" />
        <text x="104" y="128" fill="#CFE2D4" fontSize="10" fontFamily="Plus Jakarta Sans, sans-serif">N-spot · behind teeth</text>
        <text x="102" y="218" fill="#C7BEB3" fontSize="10" fontFamily="Plus Jakarta Sans, sans-serif">Teeth slightly apart</text>
        <text x="36" y="114" fill="#CFE2D4" fontSize="9.5" fontFamily="Plus Jakarta Sans, sans-serif">Nasal breath</text>
      </svg>
    );
  }

  if (isFace) {
    const showLeft = side === 'center' || side === 'left';
    const showRight = side === 'center' || side === 'right';
    const faceHaloId = `${uid}-face-halo`;
    return (
      <svg className="guide-svg" viewBox="0 0 280 280" fill="none" role="img" aria-label={label ?? 'Facial exercise directional guide'}>
        <defs>
          <radialGradient id={faceHaloId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={guide === 'face_breath' ? sage : clay} stopOpacity={guide === 'face_breath' ? '0.14' : '0.09'} />
            <stop offset="68%" stopColor={sage} stopOpacity="0.03" />
            <stop offset="100%" stopColor={sage} stopOpacity="0" />
          </radialGradient>
          <marker id="sf-arr" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 1 L 8 5 L 1 9" stroke={clay} strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </marker>
          <marker id="sf-arr-sage" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 1 L 8 5 L 1 9" stroke={sage} strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </marker>
        </defs>

        {/* Soft concentric breathing rings behind face contour */}
        <g className="guide-halo" aria-hidden="true">
          <circle cx="140" cy="128" r="108" fill={`url(#${faceHaloId})`} />
          <circle cx="140" cy="128" r="106" stroke={haloOuter} strokeWidth="1" />
          <circle cx="140" cy="128" r="88" stroke={haloInner} strokeWidth="1" strokeDasharray="3 5" />
        </g>

        {renderSideAnchors(132)}

        {/* Neck & collarbones */}
        <path d="M114 202 L110 242 C96 248 76 254 58 262 M166 202 L170 242 C184 248 204 254 222 262" stroke={soft} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M98 248 C118 242 132 246 140 250 C148 246 162 242 182 248" stroke={soft} strokeWidth="1.5" strokeLinecap="round" />

        {/* Ears */}
        <path d="M78 118 C70 120 69 144 79 148 M202 118 C210 120 211 144 201 148" stroke={soft} strokeWidth="1.8" strokeLinecap="round" />

        {/* Sculptural head & jawline oval */}
        <path
          d="M140 30 C98 30 78 66 78 114 C78 158 104 202 140 210 C176 202 202 158 202 114 C202 66 182 30 140 30 Z"
          stroke={line}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />

        {/* Delicate vertical midline & resting features */}
        <line x1="140" y1="42" x2="140" y2="54" stroke="rgba(244, 239, 232, 0.14)" strokeWidth="1" strokeLinecap="round" />
        <path d="M98 98 C108 92 120 93 128 97 M182 98 C172 92 160 93 152 97" stroke={line} strokeWidth="1.7" strokeLinecap="round" />
        <path d="M101 114 C109 109 119 109 127 114 C119 118 109 118 101 114 Z" stroke={soft} strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M153 114 C161 109 171 109 179 114 C171 118 161 118 153 114 Z" stroke={soft} strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M140 112 L137 140 C138 144 142 144 143 140" stroke={soft} strokeWidth="1.5" strokeLinecap="round" />
        <path d="M122 168 C131 163 136 166 140 166 C144 166 149 163 158 168 C149 175 131 175 122 168 Z" stroke={soft} strokeWidth="1.5" strokeLinejoin="round" />

        {/* Zone-specific animated vectors */}
        {guide === 'face_jawline' && (
          <>
            {showLeft && (
              <path d="M132 204 C112 198 95 178 86 154" stroke={clay} strokeWidth="3.2" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
            )}
            {showRight && (
              <path d="M148 204 C168 198 185 178 194 154" stroke={clay} strokeWidth="3.2" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
            )}
            <circle cx="94" cy="172" r="14" fill={clay} opacity={showLeft ? 0.2 : 0.05} className="guide-glow" />
            <circle cx="186" cy="172" r="14" fill={clay} opacity={showRight ? 0.2 : 0.05} className="guide-glow" />
          </>
        )}

        {guide === 'face_double_chin' && (
          <>
            <ellipse cx="140" cy="218" rx="30" ry="12" fill={clay} opacity="0.24" className="guide-glow" />
            <path d="M140 232 L140 202" stroke={clay} strokeWidth="3" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
            <path d="M120 220 C106 212 96 198 92 180" stroke={sage} strokeWidth="2.4" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr-sage)" />
            <path d="M160 220 C174 212 184 198 188 180" stroke={sage} strokeWidth="2.4" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr-sage)" />
          </>
        )}

        {guide === 'face_cheeks' && (
          <>
            {showLeft && (
              <>
                <circle cx="107" cy="144" r="17" fill={clay} opacity="0.25" className="guide-glow" />
                <path d="M108 156 L104 130" stroke={clay} strokeWidth="3" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
                <path d="M118 152 L92 132" stroke={sage} strokeWidth="2.2" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr-sage)" />
              </>
            )}
            {showRight && (
              <>
                <circle cx="173" cy="144" r="17" fill={clay} opacity="0.25" className="guide-glow" />
                <path d="M172 156 L176 130" stroke={clay} strokeWidth="3" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
                <path d="M162 152 L188 132" stroke={sage} strokeWidth="2.2" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr-sage)" />
              </>
            )}
          </>
        )}

        {guide === 'face_nasolabial' && (
          <>
            <path d="M128 144 C118 154 114 164 114 174" stroke={clay} strokeWidth="2.6" strokeLinecap="round" opacity="0.6" />
            <path d="M152 144 C162 154 166 164 166 174" stroke={clay} strokeWidth="2.6" strokeLinecap="round" opacity="0.6" />
            <path d="M122 156 C108 148 96 140 88 132" stroke={clay} strokeWidth="3" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
            <path d="M158 156 C172 148 184 140 192 132" stroke={clay} strokeWidth="3" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
          </>
        )}

        {guide === 'face_eyes' && (
          <>
            <ellipse cx="114" cy="114" rx="22" ry="13" fill={sage} opacity="0.2" className="guide-glow" />
            <ellipse cx="166" cy="114" rx="22" ry="13" fill={sage} opacity="0.2" className="guide-glow" />
            <path d="M128 122 C116 128 102 126 90 116" stroke={clay} strokeWidth="2.6" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
            <path d="M152 122 C164 128 178 126 190 116" stroke={clay} strokeWidth="2.6" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
          </>
        )}

        {guide === 'face_forehead' && (
          <>
            <rect x="96" y="54" width="88" height="34" rx="17" fill={sage} opacity="0.2" className="guide-glow" />
            <path d="M132 72 L96 72" stroke={clay} strokeWidth="2.8" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
            <path d="M148 72 L184 72" stroke={clay} strokeWidth="2.8" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
            <path d="M140 94 L140 60" stroke={sage} strokeWidth="2.6" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr-sage)" />
          </>
        )}

        {guide === 'face_lips' && (
          <>
            <ellipse cx="140" cy="168" rx="28" ry="15" fill={clay} opacity="0.22" className="guide-glow" />
            <path d="M134 158 L114 166" stroke={clay} strokeWidth="2.4" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
            <path d="M146 158 L166 166" stroke={clay} strokeWidth="2.4" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
          </>
        )}

        {guide === 'face_neck' && (
          <>
            {showLeft && (
              <path d="M98 168 L108 232" stroke={sage} strokeWidth="3" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr-sage)" />
            )}
            {showRight && (
              <path d="M182 168 L172 232" stroke={sage} strokeWidth="3" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr-sage)" />
            )}
            <path d="M140 242 L140 218" stroke={clay} strokeWidth="2.4" strokeLinecap="round" className="guide-arrow" markerEnd="url(#sf-arr)" />
          </>
        )}

        {guide === 'face_lymphatic' && (
          <>
            <path d="M134 72 L94 78" stroke={clay} strokeWidth="2.4" className="guide-arrow" markerEnd="url(#sf-arr)" />
            <path d="M146 72 L186 78" stroke={clay} strokeWidth="2.4" className="guide-arrow" markerEnd="url(#sf-arr)" />
            <path d="M126 144 L90 132" stroke={clay} strokeWidth="2.4" className="guide-arrow" markerEnd="url(#sf-arr)" />
            <path d="M154 144 L190 132" stroke={clay} strokeWidth="2.4" className="guide-arrow" markerEnd="url(#sf-arr)" />
            <path d="M88 152 L106 238" stroke={sage} strokeWidth="2.8" className="guide-arrow" markerEnd="url(#sf-arr-sage)" />
            <path d="M192 152 L174 238" stroke={sage} strokeWidth="2.8" className="guide-arrow" markerEnd="url(#sf-arr-sage)" />
            <circle cx="110" cy="242" r="8" fill={sage} opacity="0.32" className="guide-glow" />
            <circle cx="170" cy="242" r="8" fill={sage} opacity="0.32" className="guide-glow" />
          </>
        )}

        {guide === 'face_breath' && (
          <>
            <circle cx="140" cy="140" r="68" stroke={sage} strokeWidth="1.6" opacity="0.45" className="guide-glow" />
            <circle cx="140" cy="140" r="46" stroke={clay} strokeWidth="1.6" opacity="0.38" className="guide-glow" />
            <path d="M140 194 L140 164" stroke={sage} strokeWidth="2.4" className="guide-arrow" markerEnd="url(#sf-arr-sage)" />
          </>
        )}
      </svg>
    );
  }

  // Minimalist body posture diagrams
  const bodyHaloId = `${uid}-body-halo`;
  return (
    <svg className="guide-svg" viewBox="0 0 280 220" fill="none" role="img" aria-label={label ?? 'Movement posture guide'}>
      <defs>
        <radialGradient id={bodyHaloId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={sage} stopOpacity="0.1" />
          <stop offset="72%" stopColor={clay} stopOpacity="0.025" />
          <stop offset="100%" stopColor={clay} stopOpacity="0" />
        </radialGradient>
        <marker id="sf-barr" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 1 1 L 8 5 L 1 9" stroke={clay} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
      </defs>
      {/* Subtle ambient halo behind posture silhouette */}
      <g className="guide-halo" aria-hidden="true">
        <circle cx="140" cy="112" r="84" fill={`url(#${bodyHaloId})`} />
        <circle cx="140" cy="112" r="82" stroke={haloOuter} strokeWidth="1" />
      </g>
      {renderSideAnchors(108)}
      {/* Horizon line */}
      <line x1="28" y1="176" x2="252" y2="176" stroke={soft} strokeWidth="2" strokeLinecap="round" />

      {(guide === 'body_supine' || guide === 'body_side_lying') && (
        <>
          <rect x="42" y="158" width="38" height="14" rx="7" fill={sage} opacity="0.28" />
          <circle cx="62" cy="144" r="14" stroke={line} strokeWidth="2.4" />
          <path d="M76 152 L148 160 L182 118 L210 172" stroke={line} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M98 154 L138 148" stroke={clay} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M188 108 C206 112 222 132 230 156" stroke={clay} strokeWidth="2.6" className="guide-arrow" markerEnd="url(#sf-barr)" />
        </>
      )}

      {guide === 'body_bridge' && (
        <>
          <circle cx="58" cy="156" r="13" stroke={line} strokeWidth="2.4" />
          <path d="M72 164 L154 126 L192 126 L210 172" stroke={line} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M92 164 L148 172" stroke={soft} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M150 156 L150 132" stroke={clay} strokeWidth="2.8" className="guide-arrow" markerEnd="url(#sf-barr)" />
        </>
      )}

      {(guide === 'body_chair_reach' || guide === 'body_chair_twist' || guide === 'body_chair_leg') && (
        <>
          {/* Minimalist oak chair silhouette */}
          <path d="M94 84 L94 176 M94 134 L154 134 M148 134 L148 176" stroke={soft} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="122" cy="64" r="14" stroke={line} strokeWidth="2.4" />
          <path d="M122 80 L122 130 L166 130" stroke={line} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path
            d={guide === 'body_chair_leg' ? 'M166 130 L214 124' : 'M166 130 L170 174'}
            stroke={line}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          {guide === 'body_chair_reach' && (
            <>
              <path d="M122 92 L162 66" stroke={clay} strokeWidth="3" strokeLinecap="round" />
              <path d="M154 54 C168 48 182 54 190 66" stroke={clay} strokeWidth="2.5" className="guide-arrow" markerEnd="url(#sf-barr)" />
            </>
          )}
          {guide === 'body_chair_twist' && (
            <>
              <path d="M92 100 L156 96" stroke={clay} strokeWidth="3" strokeLinecap="round" />
              <path d="M104 82 C122 72 146 72 164 84" stroke={sage} strokeWidth="2.4" className="guide-arrow" markerEnd="url(#sf-barr)" />
            </>
          )}
          {guide === 'body_chair_leg' && (
            <path d="M178 164 C196 158 208 148 214 132" stroke={clay} strokeWidth="2.6" className="guide-arrow" markerEnd="url(#sf-barr)" />
          )}
        </>
      )}

      {guide === 'body_wall' && (
        <>
          <line x1="100" y1="26" x2="100" y2="176" stroke={sage} strokeWidth="4" strokeLinecap="round" opacity="0.5" />
          <circle cx="122" cy="54" r="13" stroke={line} strokeWidth="2.4" />
          <path d="M118 68 L114 122 L128 174" stroke={line} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M118 82 L144 82 L144 52" stroke={clay} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M158 92 L158 46" stroke={clay} strokeWidth="2.4" className="guide-arrow" markerEnd="url(#sf-barr)" />
        </>
      )}

      {guide === 'body_taichi' && (
        <>
          <circle cx="140" cy="50" r="13" stroke={line} strokeWidth="2.4" />
          <path d="M140 64 L138 118 L110 174 M138 118 L172 174" stroke={line} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M138 80 C114 82 98 92 92 106 M138 80 C164 78 182 88 188 102" stroke={clay} strokeWidth="3" strokeLinecap="round" />
          <path d="M98 134 C126 122 154 122 182 134" stroke={sage} strokeWidth="2.5" className="guide-arrow" markerEnd="url(#sf-barr)" />
        </>
      )}

      {guide === 'body_yoga_breath' && (
        <>
          <circle cx="140" cy="112" r="56" stroke={sage} strokeWidth="1.8" opacity="0.4" className="guide-glow" />
          <circle cx="140" cy="112" r="36" stroke={clay} strokeWidth="1.8" opacity="0.35" className="guide-glow" />
          <circle cx="140" cy="72" r="13" stroke={line} strokeWidth="2.4" />
          <path d="M140 86 L140 140 M140 140 C116 146 102 158 104 170 L176 170 C178 158 164 146 140 140 Z" stroke={line} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M126 102 L140 112 L154 102" stroke={clay} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}

      {guide === 'body_wrist_hand' && (
        <>
          <path d="M72 140 L132 132 C142 130 148 118 152 92 M146 128 L168 82 M152 132 L186 92 M154 138 L196 112 M138 122 L126 98" stroke={line} strokeWidth="3" strokeLinecap="round" />
          <circle cx="164" cy="114" r="38" stroke={clay} strokeWidth="2" className="guide-arrow" opacity="0.65" />
        </>
      )}
    </svg>
  );
}
