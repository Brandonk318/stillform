import { BookOpen, Play, X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { MEDIA } from '../data/media';
import { generateSequence } from '../engine/sequenceEngine';
import { useApp } from '../state/useApp';
import type { FitnessLevel, GuideArticle } from '../types/domain';

type Props = {
  article: GuideArticle;
  onClose: () => void;
};

export function GuideModal({ article, onClose }: Props) {
  const { user, startRoutine } = useApp();
  const coverSrc = MEDIA[article.coverKey as keyof typeof MEDIA] ?? MEDIA.makerStudio;

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const handleStartMatchingFlow = () => {
    if (!article.relatedStyle) return;
    const level: FitnessLevel =
      user.defaultDifficulty === 'easier'
        ? 'gentle'
        : user.defaultDifficulty === 'harder'
          ? 'intermediate'
          : 'steady';
    const routine = generateSequence(
      {
        style: article.relatedStyle,
        durationMin: 8,
        level,
        primaryBoost: 'none',
        secondaryBoost: 'none',
        pace: 'steady',
        restSec: user.defaultRestSec,
      },
      {
        contraindications: user.contraindications,
        hiddenIds: user.hiddenExerciseIds,
        recentIds: user.recentExerciseIds,
        defaultDifficulty: user.defaultDifficulty,
      },
    );
    onClose();
    startRoutine(routine);
  };

  return createPortal(
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-panel modal-sticky guide-modal-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-sticky-body guide-modal-scroll">
          <div className="guide-modal-cover">
            <img src={coverSrc} alt="" />
            <button
              type="button"
              className="icon-btn guide-modal-close"
              aria-label="Close guide"
              onClick={onClose}
            >
              <X size={19} aria-hidden="true" />
            </button>
          </div>

          <article className="guide-article-body stack-md">
            <header className="stack-sm">
              <p className="eyebrow">{article.eyebrow}</p>
              <h2 id="guide-modal-title" className="guide-modal-title">
                {article.title}
              </h2>
              <p className="guide-modal-summary">{article.summary}</p>
            </header>

            <div className="callout sage guide-takeaway">
              <BookOpen size={18} aria-hidden="true" />
              <div>
                <strong>Key takeaway: </strong>
                <span>{article.keyTakeaway}</span>
              </div>
            </div>

            <div className="guide-sections stack-md">
              {article.sections.map((section) => (
                <section key={section.heading} className="guide-section stack-sm">
                  <h3>{section.heading}</h3>
                  <p>{section.body}</p>
                </section>
              ))}
            </div>
          </article>
        </div>

        <div className="modal-sticky-foot row-between">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          {article.relatedStyle && (
            <button
              id="guide-start-flow-btn"
              type="button"
              className="btn btn-primary"
              onClick={handleStartMatchingFlow}
            >
              <Play size={16} aria-hidden="true" />
              Start matching 8-min flow
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
