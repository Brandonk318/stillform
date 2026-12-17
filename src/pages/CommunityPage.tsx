import {
  CalendarCheck,
  Camera,
  CameraOff,
  Heart,
  Info,
  MessageCircle,
  Play,
  Send,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { COACH_PROFILES, COMMUNITY_GROUPS, LIVE_SESSIONS } from '../data/community';
import { generateSequence } from '../engine/sequenceEngine';
import { useApp } from '../state/useApp';
import type { LiveSession } from '../types/domain';

export function CommunityPage() {
  const {
    user,
    toggleRsvp,
    addCommunityPost,
    toggleLikePost,
    addCommunityReply,
    sendCoachMessage,
    toggleShareSafetyWithCoach,
    startRoutine,
  } = useApp();

  const [subTab, setSubTab] = useState<'live' | 'groups' | 'coach'>('live');
  const [durationFilter, setDurationFilter] = useState<'all' | 'short' | 'medium' | 'long'>('all');
  const [previewRoom, setPreviewRoom] = useState<LiveSession | null>(null);
  const [twoWayCamOptIn, setTwoWayCamOptIn] = useState(false);

  // Groups
  const [activeGroupId, setActiveGroupId] = useState(COMMUNITY_GROUPS[0].id);
  const [postDraft, setPostDraft] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Coach
  const [activeCoachId, setActiveCoachId] = useState(COACH_PROFILES[0].id);
  const [coachDraft, setCoachDraft] = useState('');

  const filteredSessions = LIVE_SESSIONS.filter((s) => {
    if (durationFilter === 'short') return s.durationMin <= 15;
    if (durationFilter === 'medium') return s.durationMin > 15 && s.durationMin <= 30;
    if (durationFilter === 'long') return s.durationMin > 30;
    return true;
  });

  const groupPosts = user.communityPosts.filter((p) => p.groupId === activeGroupId);
  const activeGroup = COMMUNITY_GROUPS.find((g) => g.id === activeGroupId)!;
  const activeCoach = COACH_PROFILES.find((c) => c.id === activeCoachId)!;
  const activeThread = user.coachMessages[activeCoachId] ?? [];

  const launchOnDemandMatch = (session: LiveSession) => {
    const rt = generateSequence(
      {
        style: session.style,
        durationMin: session.durationMin,
        level: 'beginner',
        primaryBoost: session.boost,
        secondaryBoost: 'none',
        pace: session.durationMin >= 45 ? 'slow' : 'steady',
        restSec: user.defaultRestSec,
        seed: Array.from(session.id).reduce((a, c) => a + c.charCodeAt(0), 77),
      },
      {
        contraindications: user.contraindications,
        hiddenIds: user.hiddenExerciseIds,
        recentIds: user.recentExerciseIds,
        title: `${session.title} (On-Demand)`,
        subtitle: `Guided by ${session.instructor} · Safety-adapted · ${session.durationMin} min`,
      },
    );
    setPreviewRoom(null);
    startRoutine(rt, session.style === 'bed_winddown');
  };

  return (
    <div className="animate-in">
      <div className="page-intro">
        <div>
          <p className="eyebrow">Together, at your own pace</p>
          <h1>Live studio, peer groups &amp; coaching</h1>
          <p>
            Join 3- to 60-minute live-style classes with optional camera-off privacy, connect in supportive circles, or
            message a specialist coach.
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="Community sections">
          {([
            ['live', 'Live & On-Demand'],
            ['groups', 'Peer Groups'],
            ['coach', '1-on-1 Coach'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              id={`community-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={subTab === id}
              className="segmented-btn"
              onClick={() => setSubTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* === LIVE & ON-DEMAND CLASSES === */}
      {subTab === 'live' && (
        <div className="stack-md">
          <div className="callout">
            <Info size={18} aria-hidden="true" />
            <div>
              <strong>Guided studio sessions:</strong> Reserve upcoming scheduled times to keep them handy, or open any
              class below to start the matching full-length, safety-adapted interactive on-demand session right away.
              Your camera always stays off by default.
            </div>
          </div>

          <div className="chip-row">
            {([
              ['all', 'All lengths (3–60 min)'],
              ['short', '3–15 min'],
              ['medium', '20–30 min'],
              ['long', '45–60 min'],
            ] as const).map(([id, lbl]) => (
              <button key={id} type="button" className="chip" aria-pressed={durationFilter === id} onClick={() => setDurationFilter(id)}>
                {lbl}
              </button>
            ))}
          </div>

          <div className="grid-3">
            {filteredSessions.map((s) => {
              const rsvped = user.rsvpSessionIds.includes(s.id);
              return (
                <article key={s.id} className="media-card">
                  <div className="media-card-img">
                    <img src={s.image} alt={s.title} />
                  </div>
                  <div className="media-card-body">
                    <div className="row">
                      <span className={s.isLiveNow ? 'tag tag-accent' : 'tag'}>{s.startsLabel}</span>
                      <span className="tag tabular">{s.durationMin} min</span>
                    </div>
                    <h3>{s.title}</h3>
                    <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                      {s.instructor} · {s.instructorRole}
                    </p>
                    <p style={{ fontSize: '0.86rem' }}>{s.description}</p>
                    <div className="row" style={{ marginTop: 2 }}>
                      {s.twoWayCameraOptional ? (
                        <span className="tag tag-sage"><Video size={12} /> Optional 2-way form check</span>
                      ) : (
                        <span className="tag">Audio / view-only · camera off</span>
                      )}
                    </div>
                    <div className="media-card-foot">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setTwoWayCamOptIn(false);
                          setPreviewRoom(s);
                        }}
                      >
                        {s.isLiveNow ? 'Start class' : 'Preview class'}
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${rsvped ? 'btn-sage' : 'btn-secondary'}`}
                        onClick={() => toggleRsvp(s.id)}
                      >
                        <CalendarCheck size={14} />
                        {rsvped ? 'Reserved' : 'Save reminder'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* === PEER DISCUSSION GROUPS === */}
      {subTab === 'groups' && (
        <div className="split-asymmetric">
          <div className="stack-md">
            <div className="callout">
              <Info size={18} aria-hidden="true" />
              <div>
                <strong>Community showcase &amp; private notes:</strong> Browse featured member reflections below. Any
                notes or replies you add are saved privately on this device while shared community circles roll out.
              </div>
            </div>

            <div className="surface surface-pad stack-md">
              <div>
                <p className="eyebrow">{activeGroup.topic} · Practice circle</p>
                <h2 style={{ marginTop: 4 }}>{activeGroup.name}</h2>
                <p style={{ fontSize: '0.9rem', marginTop: 4 }}>{activeGroup.description}</p>
              </div>
              <form
                className="stack-sm"
                onSubmit={(e) => {
                  e.preventDefault();
                  addCommunityPost(activeGroupId, postDraft);
                  setPostDraft('');
                }}
              >
                <textarea
                  id="community-post-input"
                  className="textarea"
                  placeholder="Write a win, gentle modification, or question for this circle (saved privately on this device)…"
                  value={postDraft}
                  onChange={(e) => setPostDraft(e.target.value)}
                />
                <div className="row-between">
                  <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>Kind, science-grounded encouragement · saved on this device</span>
                  <button id="community-post-btn" type="submit" className="btn btn-primary btn-sm" disabled={!postDraft.trim()}>
                    <Send size={14} /> Save note
                  </button>
                </div>
              </form>
            </div>

            {groupPosts.map((post) => (
              <article key={post.id} className="surface surface-pad stack-sm">
                <div className="row-between">
                  <div className="row">
                    <strong>{post.author}</strong>
                    <span className="tag">{post.badge}</span>
                  </div>
                  <span className="meta-line">{post.createdAt}</span>
                </div>
                <p style={{ color: 'var(--ink-primary)', fontSize: '0.95rem' }}>{post.body}</p>
                <div className="row" style={{ marginTop: 4 }}>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleLikePost(post.id)}>
                    <Heart size={14} fill={post.likedByMe ? 'currentColor' : 'none'} color={post.likedByMe ? 'var(--accent)' : undefined} />
                    <span className="tabular">{post.likes}</span>
                  </button>
                  <span className="meta-line"><MessageCircle size={14} /> {post.replies.length} replies</span>
                </div>

                {post.replies.length > 0 && (
                  <div className="stack-sm" style={{ paddingLeft: 16, borderLeft: '2px solid var(--line)', marginTop: 6 }}>
                    {post.replies.map((r) => (
                      <div key={r.id}>
                        <div className="row" style={{ gap: 6 }}>
                          <strong style={{ fontSize: '0.86rem' }}>{r.author}</strong>
                          <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>{r.createdAt}</span>
                        </div>
                        <p style={{ fontSize: '0.88rem' }}>{r.body}</p>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  className="row"
                  style={{ flexWrap: 'nowrap', marginTop: 6 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    addCommunityReply(post.id, replyDrafts[post.id] ?? '');
                    setReplyDrafts((prev) => ({ ...prev, [post.id]: '' }));
                  }}
                >
                  <input
                    type="text"
                    className="input"
                    style={{ minHeight: 38, fontSize: '0.86rem' }}
                    placeholder="Write a supportive reply…"
                    value={replyDrafts[post.id] ?? ''}
                    onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))}
                  />
                  <button type="submit" className="btn btn-soft btn-sm">Reply</button>
                </form>
              </article>
            ))}
          </div>

          <aside className="surface surface-pad stack-sm">
            <div className="row">
              <Users size={18} aria-hidden="true" />
              <h3>Circles</h3>
            </div>
            {COMMUNITY_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                className="select-tile"
                aria-pressed={activeGroupId === g.id}
                onClick={() => setActiveGroupId(g.id)}
              >
                <strong style={{ fontSize: '0.92rem' }}>{g.name}</strong>
                <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>{g.topic}</span>
              </button>
            ))}
          </aside>
        </div>
      )}

      {/* === OPTIONAL 1-ON-1 COACH GUIDANCE === */}
      {subTab === 'coach' && (
        <div className="split-asymmetric">
          <div className="surface surface-pad stack-md">
            <div className="row-between">
              <div>
                <p className="eyebrow">Practice guidance</p>
                <h2 style={{ marginTop: 4 }}>{activeCoach.name}</h2>
                <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{activeCoach.credentials}</p>
              </div>
              <span className="tag tag-sage">Instant guided tips</span>
            </div>

            <div className="chat-stream" aria-live="polite">
              {activeThread.map((msg) => (
                <div key={msg.id} className={`chat-bubble ${msg.sender}`}>
                  <p>{msg.body}</p>
                  <div className="chat-time">
                    {msg.createdAt}
                    {msg.isLocalPreviewReply ? ' · Automated guide' : ''}
                  </div>
                </div>
              ))}
            </div>

            <form
              className="row"
              style={{ flexWrap: 'nowrap' }}
              onSubmit={(e) => {
                e.preventDefault();
                sendCoachMessage(activeCoachId, coachDraft);
                setCoachDraft('');
              }}
            >
              <input
                id="coach-msg-input"
                type="text"
                className="input"
                placeholder={`Ask ${activeCoach.name} about jaw tension, neck swaps, or slip…`}
                value={coachDraft}
                onChange={(e) => setCoachDraft(e.target.value)}
              />
              <button id="coach-msg-send" type="submit" className="btn btn-primary" disabled={!coachDraft.trim()}>
                <Send size={15} /> Send
              </button>
            </form>
          </div>

          <aside className="surface surface-pad stack-md">
            <h3>Choose a specialist</h3>
            <div className="stack-sm">
              {COACH_PROFILES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="select-tile"
                  aria-pressed={activeCoachId === c.id}
                  onClick={() => setActiveCoachId(c.id)}
                >
                  <strong style={{ fontSize: '0.94rem' }}>{c.name}</strong>
                  <span style={{ fontSize: '0.8rem', color: 'var(--accent-ink)', fontWeight: 500 }}>{c.specialty}</span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: 2 }}>{c.bio}</span>
                </button>
              ))}
            </div>
            <div className="switch-row">
              <div>
                <strong>Share safety guardrails with coach</strong>
                <span>Includes your active injury tags ({user.contraindications.length} active) when messaging — photos stay private.</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={user.shareSafetyWithCoach}
                aria-label="Share safety guardrails with coach"
                className="switch"
                onClick={toggleShareSafetyWithCoach}
              />
            </div>
          </aside>
        </div>
      )}

      {/* Class Preview Lobby Modal */}
      {previewRoom && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="lobby-title" onClick={() => setPreviewRoom(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">{previewRoom.startsLabel} · {previewRoom.durationMin} min</p>
                <h2 id="lobby-title" style={{ marginTop: 4 }}>{previewRoom.title}</h2>
              </div>
              <button type="button" className="icon-btn" aria-label="Close class lobby" onClick={() => setPreviewRoom(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="stack-md">
              <p><strong>{previewRoom.instructor}</strong> — {previewRoom.instructorRole}</p>
              <p>{previewRoom.description}</p>

              {previewRoom.twoWayCameraOptional && (
                <div className="switch-row">
                  <div>
                    <strong>Optional two-way camera form check</strong>
                    <span>Off by default. During hosted live broadcasts, only your instructor sees your feed—never other students.</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={twoWayCamOptIn}
                    aria-label="Enable optional two-way camera form check"
                    className="switch"
                    onClick={() => setTwoWayCamOptIn((v) => !v)}
                  />
                </div>
              )}

              <div className="callout">
                {twoWayCamOptIn ? <Camera size={17} /> : <CameraOff size={17} />}
                <div style={{ fontSize: '0.84rem' }}>
                  {twoWayCamOptIn
                    ? 'Camera preference saved as opt-in for future live broadcasts. Starting the matching interactive on-demand class runs 100% privately on your device right now.'
                    : 'Your camera stays completely off. Start the matching safety-adapted on-demand flow now or save a reminder for the scheduled slot.'}
                </div>
              </div>

              <div className="row-between">
                <button type="button" className="btn btn-secondary" onClick={() => toggleRsvp(previewRoom.id)}>
                  {user.rsvpSessionIds.includes(previewRoom.id) ? 'Cancel RSVP' : 'Save RSVP'}
                </button>
                <button type="button" className="btn btn-primary" onClick={() => launchOnDemandMatch(previewRoom)}>
                  <Play size={15} /> Start matching {previewRoom.durationMin}-min class
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
