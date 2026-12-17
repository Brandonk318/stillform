import { ShieldCheck, X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { SUPPORT_EMAIL } from '../services/adapters';

type Props = {
  doc: 'privacy' | 'terms';
  onClose: () => void;
};

export function LegalModal({ doc, onClose }: Props) {
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const isPrivacy = doc === 'privacy';

  return createPortal(
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div className="modal-panel modal-sticky" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-sticky-head">
          <div className="modal-head" style={{ marginBottom: 0 }}>
            <div>
              <p className="eyebrow">{isPrivacy ? 'Privacy & data promise' : 'Terms & wellness notice'}</p>
              <h2 id="legal-modal-title" style={{ marginTop: 4 }}>
                {isPrivacy ? 'Privacy Policy' : 'Terms of Use & Disclaimer'}
              </h2>
            </div>
            <button
              id="legal-modal-close"
              type="button"
              className="icon-btn"
              aria-label="Close legal dialog"
              onClick={onClose}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="modal-sticky-body stack-md" style={{ fontSize: '0.9rem', lineHeight: 1.65 }}>
          {isPrivacy ? (
            <>
              <div className="callout sage">
                <ShieldCheck size={18} aria-hidden="true" />
                <div>
                  <strong>Short version:</strong> Stillform processes camera video 100% on your device and never uploads
                  your face, photos, or wellness logs to our servers.
                </div>
              </div>

              <section className="stack-sm">
                <h3>1. Camera &amp; facial-landmark tracking</h3>
                <p>
                  When you enable Mirror AI, facial landmark tracking runs locally inside your browser using MediaPipe
                  WebAssembly. Zero video frames, images, or biometric landmarks are transmitted or stored remotely.
                  Your camera stays off by default until you explicitly allow access.
                </p>
              </section>

              <section className="stack-sm">
                <h3>2. Data stored on your device</h3>
                <p>
                  Your onboarding preferences, injury guardrails, custom workouts, session history, streaks, skincare and
                  hydration logs, diagnostic scan summaries, and optional profile name/email are saved strictly in your
                  browser&rsquo;s <code>localStorage</code>. Progress photos and downloaded offline routines are stored
                  in your browser&rsquo;s <code>IndexedDB</code>. Clearing browser data or using{' '}
                  <strong>Wipe all local data</strong> in Settings permanently removes them.
                </p>
              </section>

              <section className="stack-sm">
                <h3>3. Optional network requests</h3>
                <p>
                  Stillform runs with zero third-party ad trackers or analytics pixels. Your browser may fetch display
                  fonts (Google Fonts) and, if you activate Mirror AI landmarks or download the optional model in the
                  Offline Vault, the open-source <code>face_landmarker.task</code> model file (~3.7 MB) from Google
                  Storage so inference can run locally offline.
                </p>
              </section>

              <section className="stack-sm">
                <h3>4. Shared workout links &amp; backups</h3>
                <p>
                  Shareable <code>#workout=</code> codes encode only that workout&rsquo;s exercise sequence, timings,
                  and notes directly inside the URL text—nothing is uploaded to a database. JSON backup files stay under
                  your direct control.
                </p>
              </section>

              <section className="stack-sm">
                <h3>5. Payments &amp; contact</h3>
                <p>
                  When online checkout is enabled, payments and receipts are processed directly by Stripe under Stripe&rsquo;s
                  privacy policy; Stillform never sees or stores your card number.
                  {SUPPORT_EMAIL ? (
                    <>
                      {' '}Questions? Contact{' '}
                      <a href={`mailto:${SUPPORT_EMAIL}`} style={{ textDecoration: 'underline' }}>
                        {SUPPORT_EMAIL}
                      </a>
                      .
                    </>
                  ) : null}
                </p>
              </section>
            </>
          ) : (
            <>
              <div className="callout">
                <ShieldCheck size={18} aria-hidden="true" />
                <div>
                  <strong>Wellness guidance only:</strong> Stillform is not medical advice, physical therapy, or
                  dermatological diagnosis. Always follow the advice of a qualified clinician after injury, surgery, or
                  stroke.
                </div>
              </div>

              <section className="stack-sm">
                <h3>1. Safe practice &amp; contraindications</h3>
                <p>
                  Safety guardrails help filter common movements (such as head-lifting curls for neck discomfort or
                  heavy jaw resistance for TMJ), but automated filters cannot replace individualized clinical judgment.
                  Stop immediately if you feel sharp pain, dizziness, jaw locking, numbness, or eye strain.
                </p>
              </section>

              <section className="stack-sm">
                <h3>2. Realistic expectations</h3>
                <p>
                  Facial exercises, feather-light lymphatic massage, posture training, and low-impact mobility can ease
                  muscular tension, temporarily soften puffiness, and support subtle tone with consistent practice over
                  many weeks. They do not reshape adult bone, spot-reduce body fat, or replace medical or dermatological
                  treatments.
                </p>
              </section>

              <section className="stack-sm">
                <h3>3. Backups &amp; your content</h3>
                <p>
                  Because your workouts, photos, and history live on your device, please export a JSON backup in
                  Settings before clearing browser storage or switching devices. You retain ownership of every custom
                  workout, note, and photo you create.
                </p>
              </section>

              <section className="stack-sm">
                <h3>4. Memberships &amp; billing</h3>
                <p>
                  Core routines, safety guardrails, and accessibility features are free forever. During early access
                  before Stripe checkout is connected, paid Studio tracks are accessible at no charge and no payment
                  method is collected. Once Stripe billing is active, subscriptions may be paused or canceled anytime
                  with no hidden cancellation steps.
                  {SUPPORT_EMAIL ? (
                    <>
                      {' '}For billing support, email{' '}
                      <a href={`mailto:${SUPPORT_EMAIL}`} style={{ textDecoration: 'underline' }}>
                        {SUPPORT_EMAIL}
                      </a>
                      .
                    </>
                  ) : null}
                </p>
              </section>
            </>
          )}
        </div>

        <div className="modal-sticky-foot" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
