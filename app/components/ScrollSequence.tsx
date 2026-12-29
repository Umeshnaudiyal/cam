"use client";

import { useEffect, useRef, useState } from "react";

const DESKTOP_TOTAL_FRAMES = 96;
const MOBILE_TOTAL_FRAMES = 300;
const MOBILE_BREAKPOINT = 768;

// Height of the tall scroll track.
// Higher value (e.g. "600vh") = slower, more granular animation.
// Lower value (e.g. "250vh") = faster animation.
const DESKTOP_SCROLL_HEIGHT = "400vh";
const MOBILE_SCROLL_HEIGHT = "360vh";

// Exponential damping factor for smooth wheel/touch scrolling
const DESKTOP_LERP = 0.16;
const MOBILE_LERP = 0.22;

// Background color matching the studio backdrop of the camera frames
const CANVAS_BG = "#e1e2e2";

// Build the path for a 1-based frame index:
// - Mobile (< 768px): lightweight WebP frames in /frames-mobile/frame_0001.webp ... 0096.webp
// - Desktop: full JPEG frames in /frames/ezgif-frame-001.jpg ... 096.jpg
const getFrameSrc = (frameNumber: number, isMobile: boolean) =>
  isMobile
    ? `/frames-mobile/frame_${String(frameNumber).padStart(4, "0")}.webp`
    : `/frames/ezgif-frame-${String(frameNumber).padStart(3, "0")}.jpg`;

// Compute smooth 0..1 opacity for a caption visible between [fadeInStart, fadeOutEnd]
const getRangeOpacity = (
  progress: number,
  fadeInStart: number,
  fadeInEnd: number,
  fadeOutStart: number,
  fadeOutEnd: number
) => {
  if (progress <= fadeInStart || progress >= fadeOutEnd) return 0;
  if (progress < fadeInEnd) {
    return (progress - fadeInStart) / (fadeInEnd - fadeInStart);
  }
  if (progress > fadeOutStart) {
    return 1 - (progress - fadeOutStart) / (fadeOutEnd - fadeOutStart);
  }
  return 1;
};

const NAV_ITEMS = [
  { id: "overview", num: "01", label: "Overview", desc: "Exploded 3D sequence" },
  { id: "philosophy", num: "02", label: "Philosophy", desc: "Pure mechanical design" },
  { id: "craft", num: "03", label: "Craft", desc: "Brass, prism & barrel" },
  { id: "specs", num: "04", label: "Specs", desc: "Full technical sheet" },
];

type DecodedFrame = ImageBitmap | HTMLImageElement;

export default function ScrollSequence() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const brandIconRef = useRef<HTMLSpanElement>(null);
  const navCapsuleRef = useRef<HTMLElement>(null);
  const navPillRef = useRef<HTMLSpanElement>(null);
  const frameTextRef = useRef<HTMLSpanElement>(null);

  const heroOverlayRef = useRef<HTMLDivElement>(null);
  const mobileHeroRef = useRef<HTMLDivElement>(null);
  const callout1Ref = useRef<HTMLDivElement>(null);
  const callout2Ref = useRef<HTMLDivElement>(null);
  const callout3Ref = useRef<HTMLDivElement>(null);

  const [loadProgress, setLoadProgress] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [isReducedMotion, setIsReducedMotion] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);
  const [activeNav, setActiveNav] = useState("overview");
  const [menuOpen, setMenuOpen] = useState(false);

  // Smoothly slide the floating white pill indicator to the active nav item
  useEffect(() => {
    const capsule = navCapsuleRef.current;
    const pill = navPillRef.current;
    if (!capsule || !pill) return;

    const updatePill = () => {
      const activeLink = capsule.querySelector<HTMLAnchorElement>(
        `a[data-nav="${activeNav}"]`
      );
      if (!activeLink) return;
      pill.style.width = `${activeLink.offsetWidth}px`;
      pill.style.transform = `translate3d(${activeLink.offsetLeft - 5}px, 0, 0)`;
      pill.style.opacity = "1";
    };

    updatePill();
    window.addEventListener("resize", updatePill, { passive: true });
    return () => window.removeEventListener("resize", updatePill);
  }, [activeNav]);

  // Close sidebar on Escape and lock background scroll while open
  useEffect(() => {
    if (!menuOpen) {
      document.body.style.overflow = "";
      return;
    }
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    // alpha: false disables expensive canvas transparency blending with the page behind it
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    let cancelled = false;
    let rafId: number | null = null;

    // Scroll/frame animation state (kept outside React state for 60–120fps)
    let lastResizeWidth = window.innerWidth;
    let containerTop = 0;
    let scrollableDistance = 1;
    let canvasWidth = window.innerWidth;
    let canvasHeight = window.innerHeight;
    let drawX = 0;
    let drawY = 0;
    let drawW = canvasWidth;
    let drawH = canvasHeight;
    let imgRatio = 16 / 9;

    let targetProgress = 0;
    let currentProgress = 0;
    let currentFrameIndex = -1;
    let isHeaderScrolled = false;
    let lastFrameDisplay = -1;

    // Respect the user's reduced-motion preference
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    setIsReducedMotion(prefersReducedMotion);

    // On viewports under 768px, use the dedicated 300-frame vertical WebP sequence (every 3rd frame = 100 frames)
    const isMobile = window.innerWidth < MOBILE_BREAKPOINT;
    setIsMobileView(isMobile);
    const totalFrames = isMobile ? MOBILE_TOTAL_FRAMES : DESKTOP_TOTAL_FRAMES;
    const frameStep = isMobile ? 3 : 1;
    const lerpFactor = isMobile ? MOBILE_LERP : DESKTOP_LERP;

    // Build the exact list of frame numbers to preload
    const frameNumbers: number[] = [];
    if (prefersReducedMotion) {
      frameNumbers.push(1);
    } else {
      for (let i = 1; i <= totalFrames; i += frameStep) {
        frameNumbers.push(i);
      }
    }

    const frames: DecodedFrame[] = new Array(frameNumbers.length);

    // Cache edge-to-edge "cover" scaling geometry once on resize so the canvas fills 100%
    // of both desktop and mobile viewports full-screen with zero seam bars.
    const updateDrawBounds = () => {
      const canvasRatio = canvasWidth / canvasHeight;
      if (canvasRatio > imgRatio) {
        drawW = canvasWidth;
        drawH = drawW / imgRatio;
      } else {
        drawH = canvasHeight;
        drawW = drawH * imgRatio;
      }

      drawX = (canvasWidth - drawW) * 0.5;
      drawY = (canvasHeight - drawH) * 0.5;
    };

    // Cache scroll geometry once on mount/resize to eliminate getBoundingClientRect() thrashing on scroll
    const measureContainer = () => {
      const rect = container.getBoundingClientRect();
      containerTop = rect.top + window.scrollY;
      scrollableDistance = Math.max(
        container.offsetHeight - window.innerHeight,
        1
      );
    };

    // Resize canvas backing store cleanly (lower DPR cap on mobile for faster GPU blits)
    const resizeCanvas = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5);
      canvasWidth = window.innerWidth;
      canvasHeight = window.innerHeight;

      canvas.width = Math.round(canvasWidth * dpr);
      canvas.height = Math.round(canvasHeight * dpr);
      canvas.style.width = `${canvasWidth}px`;
      canvas.style.height = `${canvasHeight}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = isMobile ? "low" : "medium";
      updateDrawBounds();
      measureContainer();
    };

    // Pure GPU blit using pre-decoded ImageBitmap + precomputed full-screen cover bounds
    const drawFrame = (index: number) => {
      const frame = frames[index];
      if (!frame) return;
      ctx.drawImage(frame, drawX, drawY, drawW, drawH);
    };

    // Update header progress, live frame telemetry, and editorial overlays without React re-renders
    const updateOverlays = (progress: number, frameIdx: number) => {
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${progress})`;
      }

      if (brandIconRef.current) {
        brandIconRef.current.style.transform = `rotate(${(
          progress * 180
        ).toFixed(1)}deg)`;
      }

      const scrolledNow = window.scrollY > 24;
      if (scrolledNow !== isHeaderScrolled && headerRef.current) {
        isHeaderScrolled = scrolledNow;
        headerRef.current.classList.toggle("scrolled", scrolledNow);
      }

      const displayNum = frameNumbers[frameIdx] ?? 1;
      if (displayNum !== lastFrameDisplay && frameTextRef.current) {
        lastFrameDisplay = displayNum;
        frameTextRef.current.textContent = `FRM ${String(displayNum).padStart(
          3,
          "0"
        )} / ${String(totalFrames).padStart(3, "0")}`;
      }

      if (heroOverlayRef.current) {
        const heroOpacity =
          1 - Math.min(Math.max((progress - 0.04) / 0.14, 0), 1);
        heroOverlayRef.current.style.opacity = heroOpacity.toFixed(3);
        heroOverlayRef.current.style.transform = `translate3d(0, ${(
          progress * -32
        ).toFixed(1)}px, 0)`;
      }

      if (mobileHeroRef.current) {
        const mOpacity = 1 - Math.min(Math.max((progress - 0.02) / 0.09, 0), 1);
        mobileHeroRef.current.style.opacity = mOpacity.toFixed(3);
        mobileHeroRef.current.style.transform = `translate3d(0, ${(
          progress * 18
        ).toFixed(1)}px, 0)`;
      }

      if (callout1Ref.current) {
        const opacity = getRangeOpacity(progress, 0.2, 0.27, 0.39, 0.46);
        callout1Ref.current.style.opacity = opacity.toFixed(3);
        callout1Ref.current.style.transform = `translate3d(0, ${(
          (1 - opacity) *
          16
        ).toFixed(1)}px, 0)`;
      }

      if (callout2Ref.current) {
        const opacity = getRangeOpacity(progress, 0.49, 0.56, 0.68, 0.75);
        callout2Ref.current.style.opacity = opacity.toFixed(3);
        callout2Ref.current.style.transform = `translate3d(0, ${(
          (1 - opacity) *
          16
        ).toFixed(1)}px, 0)`;
      }

      if (callout3Ref.current) {
        const opacity = getRangeOpacity(progress, 0.78, 0.85, 0.96, 1.01);
        callout3Ref.current.style.opacity = opacity.toFixed(3);
        callout3Ref.current.style.transform = `translate3d(0, ${(
          (1 - opacity) *
          16
        ).toFixed(1)}px, 0)`;
      }
    };

    // Convert cached scroll position into normalized 0..1 progress (zero layout read!)
    const computeTargetProgress = () => {
      const scrolled = window.scrollY - containerTop;
      return Math.min(Math.max(scrolled / scrollableDistance, 0), 1);
    };

    // Smooth rAF loop: interpolates progress for silky wheel/touch motion, stops when settled
    const tick = () => {
      rafId = null;

      const delta = targetProgress - currentProgress;
      if (Math.abs(delta) < 0.0006) {
        currentProgress = targetProgress;
      } else {
        currentProgress += delta * lerpFactor;
      }

      // Map 0..1 progress linearly onto 0..(frameNumbers.length - 1)
      const nextFrameIndex = Math.round(
        currentProgress * (frameNumbers.length - 1)
      );

      // Only repaint the canvas when the frame index actually changes
      if (nextFrameIndex !== currentFrameIndex) {
        currentFrameIndex = nextFrameIndex;
        drawFrame(currentFrameIndex);
      }

      updateOverlays(currentProgress, currentFrameIndex);

      if (currentProgress !== targetProgress) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(tick);
    };

    const onScroll = () => {
      if (prefersReducedMotion) {
        const scrolledNow = window.scrollY > 24;
        if (scrolledNow !== isHeaderScrolled && headerRef.current) {
          isHeaderScrolled = scrolledNow;
          headerRef.current.classList.toggle("scrolled", scrolledNow);
        }
        return;
      }
      targetProgress = computeTargetProgress();
      scheduleTick();
    };

    const onResize = () => {
      // On mobile, ignore address-bar height-only changes so scrolling never jitters or reallocates the canvas
      const nextWidth = window.innerWidth;
      if (isMobile && nextWidth === lastResizeWidth) {
        measureContainer();
        return;
      }
      lastResizeWidth = nextWidth;

      resizeCanvas();
      if (currentFrameIndex >= 0) {
        drawFrame(currentFrameIndex);
      }
      if (!prefersReducedMotion) {
        targetProgress = computeTargetProgress();
        scheduleTick();
      }
    };

    // Reveal-on-scroll observer for editorial sections below the hero
    const revealEls = Array.from(document.querySelectorAll(".reveal"));
    let revealObserver: IntersectionObserver | null = null;
    if (prefersReducedMotion || !("IntersectionObserver" in window)) {
      revealEls.forEach((el) => el.classList.add("is-visible"));
    } else {
      revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              revealObserver?.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.1, rootMargin: "0px 0px -24px 0px" }
      );
      revealEls.forEach((el) => revealObserver?.observe(el));
    }

    // Active section observer for header nav capsule highlight
    const updateActiveNavFromScroll = () => {
      const probeY = window.scrollY + window.innerHeight * 0.35;
      let nextId = "overview";
      for (const item of NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        if (probeY >= el.offsetTop) {
          nextId = item.id;
        }
      }
      setActiveNav(nextId);
    };

    window.addEventListener("scroll", updateActiveNavFromScroll, {
      passive: true,
    });
    updateActiveNavFromScroll();

    resizeCanvas();

    // Mobile frames are already compact vertical WebPs (~35-45 KB), decode natively without downscaling blur
    const targetBitmapWidth = undefined;

    let loadedCount = 0;

    const loadSingleFrame = async (frameNum: number, idx: number) => {
      const src = getFrameSrc(frameNum, isMobile);
      try {
        if (typeof window.createImageBitmap === "function") {
          const res = await fetch(src);
          const blob = await res.blob();
          const bitmap = targetBitmapWidth
            ? await window.createImageBitmap(blob, {
                resizeWidth: targetBitmapWidth,
                resizeQuality: "medium",
              })
            : await window.createImageBitmap(blob);

          if (cancelled) {
            bitmap.close();
            return;
          }
          frames[idx] = bitmap;
          if (idx === 0 && bitmap.width > 0 && bitmap.height > 0) {
            imgRatio = bitmap.width / bitmap.height;
            updateDrawBounds();
          }
        } else {
          await new Promise<void>((resolve) => {
            const img = new Image();
            img.decoding = "async";
            img.src = src;
            img.onload = () => {
              if (!cancelled) {
                frames[idx] = img;
                if (idx === 0 && img.naturalWidth > 0 && img.naturalHeight > 0) {
                  imgRatio = img.naturalWidth / img.naturalHeight;
                  updateDrawBounds();
                }
              }
              resolve();
            };
            img.onerror = () => resolve();
          });
        }
      } catch {
        // Skip failed frame gracefully
      } finally {
        if (!cancelled) {
          loadedCount += 1;
          setLoadProgress(
            Math.round((loadedCount / frameNumbers.length) * 100)
          );
        }
      }
    };

    // Batch concurrent downloads on mobile (6 at a time) so cellular connections stay responsive
    const preload = async () => {
      const concurrency = isMobile ? 6 : 16;
      let cursor = 0;

      const worker = async () => {
        while (cursor < frameNumbers.length && !cancelled) {
          const currentIdx = cursor;
          cursor += 1;
          await loadSingleFrame(frameNumbers[currentIdx], currentIdx);
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, frameNumbers.length) }, worker)
      );
      if (cancelled) return;

      measureContainer();
      setIsReady(true);

      targetProgress = prefersReducedMotion ? 0 : computeTargetProgress();
      currentProgress = targetProgress;
      currentFrameIndex = Math.round(
        currentProgress * (frameNumbers.length - 1)
      );
      drawFrame(currentFrameIndex);
      updateOverlays(currentProgress, currentFrameIndex);

      window.addEventListener("resize", onResize, { passive: true });
      window.addEventListener("scroll", onScroll, { passive: true });
    };

    preload();

    return () => {
      cancelled = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", updateActiveNavFromScroll);
      revealObserver?.disconnect();

      // Release decoded GPU bitmaps on unmount
      frames.forEach((frame) => {
        if (typeof ImageBitmap !== "undefined" && frame instanceof ImageBitmap) {
          frame.close();
        }
      });
    };
  }, []);

  const sectionHeight = isReducedMotion
    ? "100svh"
    : isMobileView
    ? MOBILE_SCROLL_HEIGHT
    : DESKTOP_SCROLL_HEIGHT;

  return (
    <>
      {/* Premium full-width header */}
      <header ref={headerRef} className="site-header">
        <a href="#overview" className="brand" aria-label="Kronos M-1 Home">
          <span
            ref={brandIconRef}
            className="brand-icon-wrap"
            aria-hidden="true"
          >
            <svg
              className="brand-mark"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <circle cx="12" cy="12" r="8.5" />
              <circle cx="12" cy="12" r="3" />
              <path d="M12 3.5v5.5M20.5 12H15M12 20.5V15M3.5 12H9" opacity="0.6" />
            </svg>
          </span>
          <span className="brand-text">
            <span className="brand-name">KRONOS</span>
            <span className="brand-sub">M-1 · Series IV</span>
          </span>
        </a>

        <nav
          ref={navCapsuleRef}
          className="nav-capsule"
          aria-label="Primary navigation"
        >
          <span ref={navPillRef} className="nav-pill-indicator" aria-hidden="true" />
          {NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              data-nav={item.id}
              href={`#${item.id}`}
              className={activeNav === item.id ? "active" : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="header-actions">
          <span className="frame-readout" aria-live="off">
            <span className="status-dot" aria-hidden="true" />
            <span ref={frameTextRef}>FRM 001 / 096</span>
          </span>

          <a href="#reserve" className="header-cta">
            <span>Reserve</span>
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
          </a>

          <button
            type="button"
            className={`mobile-menu-btn${menuOpen ? " is-open" : ""}`}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="site-sidebar"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span className="menu-line line-top" aria-hidden="true" />
            <span className="menu-line line-bottom" aria-hidden="true" />
          </button>
        </div>

        <div className="header-progress" aria-hidden="true">
          <div ref={progressBarRef} className="header-progress-bar" />
        </div>
      </header>

      {/* Dim backdrop behind sidebar */}
      <div
        className={`sidebar-backdrop${menuOpen ? " is-open" : ""}`}
        aria-hidden="true"
        onClick={() => setMenuOpen(false)}
      />

      {/* Full-height luxury slide-in sidebar drawer */}
      <aside
        id="site-sidebar"
        className={`site-sidebar${menuOpen ? " is-open" : ""}`}
        aria-label="Site navigation"
        aria-hidden={!menuOpen}
      >
        <div className="sidebar-header">
          <div className="brand">
            <span className="brand-icon-wrap" aria-hidden="true">
              <svg
                className="brand-mark"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <circle cx="12" cy="12" r="8.5" />
                <circle cx="12" cy="12" r="3" />
                <path
                  d="M12 3.5v5.5M20.5 12H15M12 20.5V15M3.5 12H9"
                  opacity="0.6"
                />
              </svg>
            </span>
            <span className="brand-text">
              <span className="brand-name">KRONOS</span>
              <span className="brand-sub">M-1 · Series IV</span>
            </span>
          </div>

          <button
            type="button"
            className="sidebar-close-btn"
            aria-label="Close navigation menu"
            onClick={() => setMenuOpen(false)}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Sidebar navigation">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={`sidebar-link${
                activeNav === item.id ? " active" : ""
              }`}
              onClick={() => setMenuOpen(false)}
            >
              <span className="sidebar-link-num">{item.num}</span>
              <span className="sidebar-link-copy">
                <span className="sidebar-link-label">{item.label}</span>
                <span className="sidebar-link-desc">{item.desc}</span>
              </span>
              <svg
                className="sidebar-link-arrow"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12h14M13 5l7 7-7 7" />
              </svg>
            </a>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-reserve-card">
            <span className="sidebar-card-eyebrow">
              First Production Run · 500 Units
            </span>
            <div className="sidebar-card-price">
              $1,890 <span>USD · Kit</span>
            </div>
            <a
              href="#reserve"
              className="sidebar-reserve-btn"
              onClick={() => setMenuOpen(false)}
            >
              <span>Reserve Kronos M-1</span>
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12h14M13 5l7 7-7 7" />
              </svg>
            </a>
          </div>

          <div className="sidebar-meta">
            <span>Precision Mechanical Optics</span>
            <span>Series IV · 2026</span>
          </div>
        </div>
      </aside>

      {/* Full-bleed sticky scroll-linked canvas sequence */}
      <section
        id="overview"
        ref={containerRef}
        style={{
          position: "relative",
          height: sectionHeight,
          width: "100%",
          backgroundColor: isMobileView ? "#000000" : CANVAS_BG,
        }}
        aria-label="Scroll-linked camera animation"
      >
        <div
          style={{
            position: "sticky",
            top: 0,
            height: "100svh",
            width: "100%",
            overflow: "hidden",
            backgroundColor: isMobileView ? "#000000" : CANVAS_BG,
          }}
        >
          <canvas
            ref={canvasRef}
            style={{
              display: "block",
              width: "100%",
              height: "100%",
              opacity: isReady ? 1 : 0,
              transition: "opacity 0.35s ease",
              willChange: "transform",
              transform: "translateZ(0)",
            }}
          />

          {/* Minimal dark hero data overlay on mobile opening frame (fades out immediately on scroll) */}
          {isReady && isMobileView && (
            <div ref={mobileHeroRef} className="mobile-hero-data">
              <div className="mobile-hero-top">
                <span className="mobile-hero-badge">
                  Series IV · Mechanical 35mm
                </span>
                <h1 className="mobile-hero-title">Kronos M-1.</h1>
              </div>

              <div className="mobile-hero-bottom">
                <div className="mobile-spec-pill">
                  <div>
                    <strong>1/1000s</strong>
                    <span>Shutter</span>
                  </div>
                  <i aria-hidden="true" />
                  <div>
                    <strong>50mm f/1.4</strong>
                    <span>Optics</span>
                  </div>
                  <i aria-hidden="true" />
                  <div>
                    <strong>540 g</strong>
                    <span>Chassis</span>
                  </div>
                </div>
                <span className="mobile-scroll-cue">
                  Scroll to disassemble ↓
                </span>
              </div>
            </div>
          )}

          {/* Scroll-synced editorial overlays (desktop only; mobile vertical frames have built-in typography) */}
          {isReady && !isMobileView && (
            <div className="story-overlay">
              <div ref={heroOverlayRef} className="story-hero">
                <span className="hero-badge">
                  Limited Mechanical Edition · 2026
                </span>
                <h1 className="hero-title">Kronos M-1.</h1>
                <p className="hero-subtitle">
                  Precision brass gearing, optical pentaprism glass, and zero
                  plastic compromises—disassembled smoothly as you scroll.
                </p>

                <div className="hero-metrics">
                  <div>
                    <strong>1/1000s</strong>
                    <span>Mech. Shutter</span>
                  </div>
                  <div>
                    <strong>50mm f/1.4</strong>
                    <span>Prime Optics</span>
                  </div>
                  <div>
                    <strong>540 g</strong>
                    <span>Alloy Chassis</span>
                  </div>
                </div>

                <div className="hero-actions">
                  <a href="#specs" className="hero-btn-primary">
                    <span>Explore Specs</span>
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M5 12h14M13 5l7 7-7 7" />
                    </svg>
                  </a>
                  <a href="#craft" className="hero-btn-secondary">
                    Inside the Body
                  </a>
                </div>
              </div>

              {/* Solid white corner plaque pinned across all frames to cover the bottom-right corner cleanly */}
              <div className="corner-plaque">
                <div className="corner-plaque-eyebrow">
                  <span className="corner-plaque-dot" aria-hidden="true" />
                  <span>Series IV · Mechanical</span>
                </div>
                <div className="corner-plaque-title">50mm f/1.4</div>
                <div className="corner-plaque-meta">
                  <span>142 parts · Zero batteries</span>
                  <span className="corner-plaque-scroll">
                    Scroll
                    <span className="scroll-hint-track" aria-hidden="true" />
                  </span>
                </div>
              </div>

              <div
                ref={callout1Ref}
                className="story-callout"
                style={{ opacity: 0 }}
              >
                <span className="callout-index">01 / CHASSIS</span>
                <h2>Die-Cast Top Plate</h2>
                <p>
                  CNC-finished aluminum-magnesium shell sealed over brushed
                  chrome controls and tactile film-advance levers.
                </p>
              </div>

              <div
                ref={callout2Ref}
                className="story-callout right"
                style={{ opacity: 0 }}
              >
                <span className="callout-index">02 / VIEWFINDER</span>
                <h2>Solid Optical Pentaprism</h2>
                <p>
                  Hand-ground glass prism delivering a bright, zero-latency
                  100% frame view with no electronic lag.
                </p>
              </div>

              <div
                ref={callout3Ref}
                className="story-callout"
                style={{ opacity: 0 }}
              >
                <span className="callout-index">03 / OPTICS</span>
                <h2>50mm f/1.4 Double-Gauss</h2>
                <p>
                  Six multi-coated elements housed in a solid anodized barrel
                  with damped helicoid focusing.
                </p>
              </div>
            </div>
          )}

          {/* Minimal loading overlay shown until frames finish preloading */}
          {!isReady && (
            <div
              role="status"
              aria-live="polite"
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "14px",
                backgroundColor: isMobileView ? "#050506" : CANVAS_BG,
                color: isMobileView ? "#f4f4f2" : "#111111",
              }}
            >
              <div
                style={{
                  width: "200px",
                  height: "2px",
                  backgroundColor: isMobileView
                    ? "rgba(255, 255, 255, 0.16)"
                    : "rgba(17, 17, 17, 0.14)",
                  borderRadius: "999px",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${loadProgress}%`,
                    height: "100%",
                    backgroundColor: isMobileView ? "#ffffff" : "#111111",
                    transition: "width 0.15s ease-out",
                  }}
                />
              </div>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 600,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: isMobileView ? "#a0a4a8" : "#585b5c",
                }}
              >
                Preparing Optics · {loadProgress}%
              </span>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
