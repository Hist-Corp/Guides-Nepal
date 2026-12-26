import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './annapurnaTrek.css';
import {
  changuNarayanSprite,
  changuNarayanHeadingHtml,
  changuNarayanStickyHtml,
  changuNarayanGalleryHtml,
  changuNarayanTrustHtml,
  changuNarayanMainHtml,
  changuNarayanGalleryData,
} from './changuNarayanContent';

interface GItem {
  src: string;
  review?: string;
}

interface TgReview {
  name: string;
  country: string;
  rating: string | number;
  full: string;
  date: string;
  guide: string;
  gphoto: string;
  avatar: string;
}

const DATA = changuNarayanGalleryData as unknown as {
  our: GItem[];
  photos: GItem[];
  reviews: TgReview[];
};

const scrollToId = (id: string) => {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

/* SVG icon sprite referenced through <use href="#i-..."> in the ported markup. */
export const ChanguNarayanSprite: React.FC = () => (
  <div aria-hidden="true" dangerouslySetInnerHTML={{ __html: changuNarayanSprite }} />
);

/* Breadcrumb + eyebrow + title + at-a-glance + rating trust line. */
export const ChanguNarayanHeading: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('.th-share__menu a'));
    const url = encodeURIComponent(window.location.href);
    const title = encodeURIComponent(document.title);
    if (links[0]) links[0].href = `https://www.facebook.com/sharer/sharer.php?u=${url}`;
    if (links[1]) links[1].href = `https://twitter.com/intent/tweet?url=${url}&text=${title}`;
    if (links[2] && !links[2].getAttribute('href'))
      links[2].href = `mailto:?subject=${title}&body=${url}`;

    root.querySelectorAll('.th-ta').forEach((el) => el.remove());
    root.querySelectorAll('.th-trust--line .th-dot').forEach((el) => el.remove());

    let tipTimer: ReturnType<typeof setTimeout> | undefined;

    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      const shareWrap = t.closest('.th-share') as HTMLElement | null;
      const wishWrap = t.closest('.th-wish') as HTMLElement | null;

      if (shareWrap) {
        const copyBtn = t.closest('.th-copy, .th-share__menu button');
        if (copyBtn) {
          try {
            navigator.clipboard?.writeText(window.location.href);
          } catch {
            /* clipboard unavailable */
          }
          const tip = shareWrap.querySelector<HTMLElement>('.th-act__tip');
          if (tip) {
            tip.style.display = 'block';
            clearTimeout(tipTimer);
            tipTimer = setTimeout(() => (tip.style.display = 'none'), 1600);
          }
          return;
        }
        const act = t.closest('.th-act');
        if (act && !t.closest('.th-share__menu')) {
          const menu = shareWrap.querySelector<HTMLElement>('.th-share__menu');
          if (menu) menu.style.display = menu.style.display === 'none' ? '' : 'none';
          return;
        }
      }
      if (wishWrap) {
        const act = t.closest('.th-act');
        if (act && !t.closest('.th-wish__panel')) {
          const panel = wishWrap.querySelector<HTMLElement>('.th-wish__panel');
          if (panel) panel.style.display = panel.style.display === 'none' ? '' : 'none';
          return;
        }
      }
      const m = root.querySelector<HTMLElement>('.th-share__menu');
      if (m && m.style.display !== 'none' && !t.closest('.th-share')) m.style.display = 'none';
      const p = root.querySelector<HTMLElement>('.th-wish__panel');
      if (p && p.style.display !== 'none' && !t.closest('.th-wish')) p.style.display = 'none';
    };

    root.addEventListener('click', onClick);
    return () => {
      root.removeEventListener('click', onClick);
      clearTimeout(tipTimer);
    };
  }, []);

  return <div ref={ref} dangerouslySetInnerHTML={{ __html: changuNarayanHeadingHtml }} />;
};

/* Fixed tab navbar that appears once the page is scrolled (id="tripStickyNavbar"). */
export const ChanguNarayanStickyNav: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const nav = root.querySelector<HTMLElement>('#tripStickyNavbar');
    if (!nav) return;
    const wrapper = nav.querySelector<HTMLElement>('.sticky-navbar-wrapper');
    const trigger = nav.querySelector<HTMLElement>('.sticky-navbar-trigger');

    const tabs: Array<[string, string]> = [
      ['overview', 'Overview'],
      ['itinerary', 'Itinerary'],
      ['what-to-bring', 'What to bring'],
      ['best-time-to-go', 'Best time to go'],
      ['getting-there', 'Getting there'],
      ['tripdetails', 'Trip Details'],
      ['map', 'Map'],
      ['reviews', 'Reviews'],
    ];

    const header = document.querySelector<HTMLElement>('header.sticky');
    let rafId = 0;
    let stableFrames = 0;
    let lastTop = '';

    const syncTop = () => {
      const bottom = header ? header.getBoundingClientRect().bottom : 0;
      const next = `${Math.max(0, Math.round(bottom * 2) / 2)}px`;
      if (next !== nav.style.top) nav.style.top = next;
      return next;
    };

    const tick = () => {
      const top = syncTop();
      if (top === lastTop) {
        if (++stableFrames >= 3) {
          rafId = 0;
          return;
        }
      } else {
        stableFrames = 0;
        lastTop = top;
      }
      rafId = requestAnimationFrame(tick);
    };

    const track = () => {
      stableFrames = 0;
      if (!rafId) rafId = requestAnimationFrame(tick);
    };

    const headerObserver = header ? new MutationObserver(() => track()) : null;
    headerObserver?.observe(header!, { attributes: true, attributeFilter: ['class'] });

    const onScroll = () => {
      const y = window.scrollY;
      track();

      nav.classList.toggle('hidden', y < 520);
      const threshold = 150;
      let active = tabs[0];
      for (const tab of tabs) {
        const el = document.getElementById(tab[0]);
        if (el && el.getBoundingClientRect().top <= threshold) active = tab;
      }
      if (trigger) trigger.textContent = active[1];
      nav.querySelectorAll('.sticky-navbar-wrapper a').forEach((node) => {
        const a = node as HTMLAnchorElement;
        a.classList.toggle('active', a.getAttribute('href') === `#${active[0]}`);
      });
    };

    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('.sticky-navbar-trigger')) {
        wrapper?.classList.toggle('hidden');
        return;
      }
      const scrollBtn = t.closest('[data-scroll-target]') as HTMLElement | null;
      if (scrollBtn?.dataset.scrollTarget) {
        scrollToId(scrollBtn.dataset.scrollTarget.replace('#', ''));
        return;
      }
      const link = t.closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (link) wrapper?.classList.add('hidden');
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', track);
    nav.addEventListener('click', onClick);
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', track);
      nav.removeEventListener('click', onClick);
      headerObserver?.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={ref}
      role="navigation"
      aria-label="Trip sections"
      dangerouslySetInnerHTML={{ __html: changuNarayanStickyHtml }}
    />
  );
};

/* Photo gallery with the two reference tabs (Hike gallery / Traveller photos) + lightbox. */
const OUR_LIMIT = 10;
const PHOTOS_LIMIT = 15;

const ourItems = (DATA.our || []).slice(0, OUR_LIMIT);
const photoItems = (DATA.photos || []).slice(0, PHOTOS_LIMIT);

export const ChanguNarayanGallery: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<'our' | 'photos'>('our');
  const [lb, setLb] = useState<{ list: 'our' | 'photos'; index: number } | null>(null);
  const [imgOk, setImgOk] = useState(true);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.querySelectorAll<HTMLElement>('[data-gwrap]').forEach((w) => {
      w.style.display = w.dataset.gwrap === tab ? '' : 'none';
    });
    root.querySelectorAll<HTMLElement>('[data-gtab]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.gtab === tab);
    });
    root.querySelectorAll<HTMLElement>('[data-gopen]').forEach((btn) => {
      const raw = btn.dataset.gopen || '';
      const [list, idxRaw] = raw.split(':');
      const max = list === 'our' ? ourItems.length : photoItems.length;
      const idx = Math.max(0, Math.min(Number(idxRaw) || 0, Math.max(0, max - 1)));
      const fixed = `${list}:${idx}`;
      if (raw !== fixed) btn.dataset.gopen = fixed;
    });
    root.querySelectorAll<HTMLElement>('.tg-switch__btn').forEach((b) => {
      const count = b.querySelector('.tg-switch__count');
      if (!count) return;
      if (b.dataset.gtab === 'our') count.textContent = String(ourItems.length);
      if (b.dataset.gtab === 'photos') count.textContent = String(photoItems.length);
    });
    const pills = root.querySelectorAll<HTMLElement>('.tg-allpill');
    pills.forEach((pill) => {
      pill.innerHTML = pill.innerHTML.replace(
        /View all\s+\d+\s+photos?/i,
        `View all ${ourItems.length} photos`
      );
    });
    const mixMore = root.querySelectorAll<HTMLElement>('.tg-mixmore__n');
    mixMore.forEach((el) => {
      el.textContent = `+${Math.max(0, photoItems.length - 1)}`;
    });
  }, [tab]);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      const tabBtn = t.closest('[data-gtab]') as HTMLElement | null;
      if (tabBtn?.dataset.gtab) {
        setTab(tabBtn.dataset.gtab as 'our' | 'photos');
        return;
      }
      const openBtn = t.closest('[data-gopen]') as HTMLElement | null;
      if (openBtn?.dataset.gopen) {
        const [list, idx] = openBtn.dataset.gopen.split(':');
        const max = list === 'our' ? ourItems.length : photoItems.length;
        const safe = Math.max(0, Math.min(Number(idx) || 0, Math.max(0, max - 1)));
        setImgOk(true);
        setLb({ list: list as 'our' | 'photos', index: safe });
      }
    };
    root.addEventListener('click', onClick);
    return () => root.removeEventListener('click', onClick);
  }, []);

  useEffect(() => {
    if (!lb) return;
    document.body.style.overflow = 'hidden';
    const items = lb.list === 'our' ? ourItems : photoItems;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLb(null);
      if (e.key === 'ArrowRight' && lb.index < items.length - 1)
        setLb({ ...lb, index: lb.index + 1 });
      if (e.key === 'ArrowLeft' && lb.index > 0) setLb({ ...lb, index: lb.index - 1 });
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [lb]);

  useEffect(() => {
    setImgOk(true);
  }, [lb?.list, lb?.index]);

  const items = lb ? (lb.list === 'our' ? ourItems : photoItems) : [];
  const current = lb ? items[lb.index] : undefined;
  const reviewIndex = current?.review;
  const review =
    lb &&
    lb.list === 'photos' &&
    reviewIndex !== undefined &&
    reviewIndex !== '' &&
    !Number.isNaN(Number(reviewIndex))
      ? DATA.reviews[Number(reviewIndex)]
      : undefined;
  const step = (delta: number) => {
    if (!lb) return;
    const next = lb.index + delta;
    if (next >= 0 && next < items.length) {
      setImgOk(true);
      setLb({ ...lb, index: next });
    }
  };

  const personAvatar = (
    <span className="tg-lb__ava tg-lb__ava--ph">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </svg>
    </span>
  );

  return (
    <>
      <div ref={ref} dangerouslySetInnerHTML={{ __html: changuNarayanGalleryHtml }} />

      {lb &&
        current &&
        createPortal(
          <div className="mn-tt">
            <div
              className="tg-lb"
              role="dialog"
              aria-modal="true"
              aria-label={`Photo ${lb.index + 1} of ${items.length}`}
              onClick={(e) => {
                if (e.target === e.currentTarget) setLb(null);
              }}
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 100000,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1.25rem',
                background: 'rgba(4,12,22,.92)',
                backdropFilter: 'blur(5px)',
                WebkitBackdropFilter: 'blur(5px)',
              }}
            >
              <button
                type="button"
                className="tg-lb__x"
                onClick={() => setLb(null)}
                aria-label="Close"
                style={{
                  position: 'fixed',
                  top: 18,
                  right: 18,
                  width: 44,
                  height: 44,
                  fontSize: '1.6rem',
                  lineHeight: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: 0,
                  cursor: 'pointer',
                  color: '#fff',
                  background: 'rgba(255,255,255,.18)',
                  borderRadius: 999,
                  zIndex: 2,
                }}
              >
                &times;
              </button>
              <button
                type="button"
                className="tg-lb__nav tg-lb__prev"
                onClick={(e) => {
                  e.stopPropagation();
                  step(-1);
                }}
                aria-label="Previous"
                disabled={lb.index === 0}
                style={{
                  position: 'fixed',
                  left: 14,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: 46,
                  height: 46,
                  fontSize: '1.7rem',
                  lineHeight: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: 0,
                  cursor: lb.index === 0 ? 'default' : 'pointer',
                  color: '#fff',
                  background: 'rgba(255,255,255,.18)',
                  borderRadius: 999,
                  opacity: lb.index === 0 ? 0.35 : 1,
                  zIndex: 2,
                }}
              >
                &#8249;
              </button>
              <div
                className={`tg-lb__inner${review ? ' is-review' : ''}`}
                onClick={(e) => e.stopPropagation()}
                style={{ position: 'relative', zIndex: 1 }}
              >
                <div className="tg-lb__media" style={{ position: 'relative' }}>
                  {imgOk ? (
                    <>
                      <img
                        key={current.src}
                        className="tg-lb__img"
                        src={current.src}
                        alt={
                          lb.list === 'our'
                            ? 'Changu Narayan hike photo'
                            : 'Traveller photo of Changu Narayan Temple Hike'
                        }
                        referrerPolicy="no-referrer"
                        onError={() => setImgOk(false)}
                        style={{ maxWidth: '100%', height: 'auto' }}
                      />
                      {review && (
                        <div className="tg-lb__star-badge">
                          <span className="tg-lb__star-badge--active">
                            {'★'.repeat(Number(review.rating) || 5)}
                          </span>
                          <span className="tg-lb__star-badge--inactive">
                            {'☆'.repeat(5 - (Number(review.rating) || 5))}
                          </span>
                        </div>
                      )}
                    </>
                  ) : (
                    <div
                      style={{
                        color: '#fff',
                        textAlign: 'center',
                        padding: '3rem 2rem',
                        maxWidth: 420,
                      }}
                    >
                      <p style={{ fontSize: '2rem', margin: 0 }}>🖼️</p>
                      <p style={{ fontWeight: 700 }}>This photo failed to load.</p>
                      <p style={{ opacity: 0.75, fontSize: '.9rem' }}>
                        Please check your connection and try the next photo.
                      </p>
                    </div>
                  )}
                </div>
                {review && (
                  <div className="tg-lb__review">
                    <div className="tg-lb__person">
                      {review.avatar ? (
                        <img className="tg-lb__ava" src={review.avatar} alt="" />
                      ) : (
                        personAvatar
                      )}
                      <div className="tg-lb__pmeta">
                        <p className="tg-lb__name">
                          <strong>{review.name}</strong>
                          {review.country && <span> · {review.country}</span>}
                        </p>
                        {review.date && (
                          <p className="tg-lb__booked">
                            Travelled in <span>{review.date}</span>
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="tg-lb__stars">{'★'.repeat(Number(review.rating) || 5)}</div>
                    <p className="tg-lb__text">{review.full}</p>
                    {review.guide && (
                      <div className="tg-lb__guide">
                        {review.gphoto ? (
                          <img className="tg-lb__gava" src={review.gphoto} alt="" />
                        ) : (
                          <span className="tg-lb__gava tg-lb__ava--ph">
                            <svg
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.6"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <circle cx="12" cy="8" r="4" />
                              <path d="M4 21a8 8 0 0 1 16 0" />
                            </svg>
                          </span>
                        )}
                        <span className="tg-lb__gtext">
                          Guided by <strong>{review.guide}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="tg-lb__nav tg-lb__next"
                onClick={(e) => {
                  e.stopPropagation();
                  step(1);
                }}
                aria-label="Next"
                disabled={lb.index >= items.length - 1}
                style={{
                  position: 'fixed',
                  right: 14,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: 46,
                  height: 46,
                  fontSize: '1.7rem',
                  lineHeight: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: 0,
                  cursor: lb.index >= items.length - 1 ? 'default' : 'pointer',
                  color: '#fff',
                  background: 'rgba(255,255,255,.18)',
                  borderRadius: 999,
                  opacity: lb.index >= items.length - 1 ? 0.35 : 1,
                  zIndex: 2,
                }}
              >
                &#8250;
              </button>
              <div
                className="tg-lb__mnav"
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'fixed',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  zIndex: 2,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '.75rem',
                  padding: '.55rem 1rem calc(env(safe-area-inset-bottom,0px) + .55rem)',
                  background: 'rgba(255,255,255,.97)',
                  borderTop: '1px solid #e5e7eb',
                }}
              >
                <button
                  type="button"
                  onClick={() => step(-1)}
                  disabled={lb.index === 0}
                  style={{
                    border: 0,
                    cursor: 'pointer',
                    background: '#0f172a',
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: '.9rem',
                    borderRadius: 999,
                    padding: '.55rem 1.2rem',
                    opacity: lb.index === 0 ? 0.4 : 1,
                  }}
                >
                  &#8249; Prev
                </button>
                <span
                  className="tg-lb__count"
                  style={{ color: '#64748b', fontSize: '.82rem', fontWeight: 600 }}
                >
                  {lb.index + 1} / {items.length}
                </span>
                <button
                  type="button"
                  onClick={() => step(1)}
                  disabled={lb.index >= items.length - 1}
                  style={{
                    border: 0,
                    cursor: 'pointer',
                    background: '#0f172a',
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: '.9rem',
                    borderRadius: 999,
                    padding: '.55rem 1.2rem',
                    opacity: lb.index >= items.length - 1 ? 0.4 : 1,
                  }}
                >
                  Next &#8250;
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

/* "Licensed local guide · Private transport · Entry fees included" strip below the gallery. */
export const ChanguNarayanTrustStrip: React.FC = () => (
  <div dangerouslySetInnerHTML={{ __html: changuNarayanTrustHtml }} />
);

/* Main content: Introduction → Itinerary → What to bring → Best time to go →
   Getting there & meeting point → Trip details → Map → Reviews.
   Wires the itinerary + collapse accordions and dead CTAs. */
export const ChanguNarayanMain: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    root.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
      if (a.closest('.th-share__menu')) return;
      const href = a.getAttribute('href') || '';
      if (href.startsWith('#')) return;
      const frag = document.createElement('span');
      frag.innerHTML = a.innerHTML;
      a.replaceWith(frag);
    });

    const setDet = (det: HTMLElement, open: boolean) => {
      if (open) {
        det.style.height = `${det.scrollHeight}px`;
        det.dataset.open = '1';
        const onEnd = () => {
          if (det.dataset.open === '1') det.style.height = 'auto';
          det.removeEventListener('transitionend', onEnd);
        };
        det.addEventListener('transitionend', onEnd);
      } else {
        if (det.style.height === 'auto') det.style.height = `${det.scrollHeight}px`;
        det.dataset.open = '0';
        requestAnimationFrame(() => {
          det.style.height = '0px';
        });
      }
    };

    root
      .querySelectorAll<HTMLElement>('.block-itinerary__item__details, .block-collapse__details')
      .forEach((det) => {
        det.style.overflow = 'hidden';
        det.style.height = '0px';
        det.dataset.open = '0';
      });

    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;

      const trig = t.closest('.itn-toggle') as HTMLElement | null;
      if (trig) {
        const show = (trig.dataset.trigger || '').toLowerCase().includes('show');
        root
          .querySelectorAll<HTMLElement>('.block-itinerary__item__details')
          .forEach((det) => setDet(det, show));
        root
          .querySelectorAll('.block-itinerary__item__header')
          .forEach((h) => h.classList.toggle('active', show));
        const toggles = root.querySelectorAll<HTMLElement>('.itn-toggle');
        toggles[0]?.classList.toggle('hidden', show);
        toggles[1]?.classList.toggle('hidden', !show);
        toggles.forEach((tb) => tb.setAttribute('aria-expanded', String(show)));
        return;
      }

      const ihdr = t.closest('.block-itinerary__item__header') as HTMLElement | null;
      if (ihdr) {
        const wrap = ihdr.closest('.acf-innerblocks-container') || ihdr.parentElement;
        const det = wrap?.querySelector<HTMLElement>(':scope > .block-itinerary__item__details');
        if (det) {
          const open = det.dataset.open !== '1';
          setDet(det, open);
          ihdr.classList.toggle('active', open);
        }
        return;
      }

      const chdr = t.closest('.block-collapse__header') as HTMLElement | null;
      if (chdr) {
        const det = chdr.parentElement?.querySelector<HTMLElement>(
          ':scope > .block-collapse__details'
        );
        if (det) {
          const open = det.dataset.open !== '1';
          setDet(det, open);
          chdr.classList.toggle('active', open);
        }
        return;
      }

      if (t.closest('.modal-trigger')) {
        return;
      }
      const a = t.closest('a') as HTMLAnchorElement | null;
      if (a && !a.getAttribute('href')) {
        return;
      }
    };

    root.addEventListener('click', onClick);
    return () => root.removeEventListener('click', onClick);
  }, []);

  return (
    <div
      ref={ref}
      className="entry-content p-0 wp-block-post-content has-global-padding is-layout-constrained wp-block-post-content-is-layout-constrained"
      dangerouslySetInnerHTML={{ __html: changuNarayanMainHtml }}
    />
  );
};
