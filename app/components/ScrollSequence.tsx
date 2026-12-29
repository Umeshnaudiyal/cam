"use client";

import { useEffect, useRef, useState } from "react";

const TOTAL_FRAMES = 96;
const MOBILE_BREAKPOINT = 768;

// Height of the tall scroll track.
// Higher value (e.g. "600vh") = slower, more granular animation.
// Lower value (e.g. "250vh") = faster animation.
const DESKTOP_SCROLL_HEIGHT = "400vh";
const MOBILE_SCROLL_HEIGHT = "280vh";

// Exponential damping factor for smooth wheel/touch scrolling
const DESKTOP_LERP = 0.16;
const MOBILE_LERP = 0.22;

// Background color matching the studio backdrop of the camera frames
const CANVAS_BG = "#e5e6e6";

// Build the path for a 1-based frame index: /frames/ezgif-frame-001.jpg ... 096.jpg
const getFrameSrc = (frameNumber: number) =>
  `/frames/ezgif-frame-${String(frameNumber).padStart(3, "0")}.jpg`;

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
  { id: "overview", label: "Overview" },
  { id: "philosophy", label: "Philosophy" },
  { id: "craft", label: "Craft" },
  { id: "specs", label: "Specs" },
];

type DecodedFrame = ImageBitmap | HTMLImageElement;

export default function ScrollSequence() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const frameTextRef = useRef<HTMLSpanElement>(null);

  const heroOverlayRef = useRef<HTMLDivElement>(null);
  const scrollHintRef = useRef<HTMLDivElement>(null);
  const callout1Ref = useRef<HTMLDivElement>(null);
  const callout2Ref = useRef<HTMLDivElement>(null);
  const callout3Ref = useRef<HTMLDivElement>(null);

  const [loadProgress, setLoadProgress] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [isReducedMotion, setIsReducedMotion] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);
  const [activeNav, setActiveNav] = useState("overview");
  const [menuOpen, setMenuOpen] = useState(false);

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

    // On viewports under 768px, load every 2nd frame to save memory and bandwidth
    const isMobile = window.innerWidth < MOBILE_BREAKPOINT;
    setIsMobileView(isMobile);
    const frameStep = isMobile ? 2 : 1;
    const lerpFactor = isMobile ? MOBILE_LERP : DESKTOP_LERP;

    // Build the exact list of frame numbers to preload
    const frameNumbers: number[] = [];
    if (prefersReducedMotion) {
      frameNumbers.push(1);
    } else {
      for (let i = 1; i <= TOTAL_FRAMES; i += frameStep) {
        frameNumbers.push(i);
      }
    }

    const frames: DecodedFrame[] = new Array(frameNumbers.length);

    // Cache scaling geometry once on resize instead of recomputing every frame.
    // Landscape/desktop uses edge-to-edge "cover"; portrait mobile uses seamless "contain"
    // so the camera never gets cropped off the sides of narrow phone screens.
    const updateDrawBounds = () => {
      const canvasRatio = canvasWidth / canvasHeight;
      const useContain = canvasRatio < 1.0;

      if (useContain) {
        if (canvasRatio > imgRatio) {
          drawH = canvasHeight;
          drawW = drawH * imgRatio;
        } else {
          drawW = canvasWidth;
          drawH = drawW / imgRatio;
        }
      } else {
        if (canvasRatio > imgRatio) {
          drawW = canvasWidth;
          drawH = drawW / imgRatio;
        } else {
          drawH = canvasHeight;
          drawW = drawH * imgRatio;
        }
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

    // Pure GPU blit using pre-decoded ImageBitmap + precomputed draw bounds
    const drawFrame = (index: number) => {
      const frame = frames[index];
      if (!frame) return;

      // In portrait "contain" mode, fill the studio gray backdrop so frame edges vanish seamlessly
      if (canvasWidth / canvasHeight < 1.0) {
        ctx.fillStyle = CANVAS_BG;
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);
      }

      ctx.drawImage(frame, drawX, drawY, drawW, drawH);
    };

    // Update header progress, live frame telemetry, and editorial overlays without React re-renders
    const updateOverlays = (progress: number, frameIdx: number) => {
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${progress})`;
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
        )} / ${String(TOTAL_FRAMES).padStart(3, "0")}`;
      }

      if (heroOverlayRef.current) {
        const heroOpacity =
          1 - Math.min(Math.max((progress - 0.04) / 0.14, 0), 1);
        heroOverlayRef.current.style.opacity = heroOpacity.toFixed(3);
        heroOverlayRef.current.style.transform = `translate3d(0, ${(
          progress * -32
        ).toFixed(1)}px, 0)`;
      }

      if (scrollHintRef.current) {
        const hintOpacity = 1 - Math.min(Math.max(progress / 0.08, 0), 1);
        scrollHintRef.current.style.opacity = hintOpacity.toFixed(3);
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
    let navObserver: IntersectionObserver | null = null;
    if ("IntersectionObserver" in window) {
      navObserver = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((entry) => entry.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
          if (visible[0]?.target?.id) {
            setActiveNav(visible[0].target.id);
          }
        },
        { threshold: [0.2, 0.5], rootMargin: "-20% 0px -45% 0px" }
      );
      NAV_ITEMS.forEach((item) => {
        const el = document.getElementById(item.id);
        if (el) navObserver?.observe(el);
      });
    }

    resizeCanvas();

    // Target decode width for mobile bitmaps (huge VRAM savings on phones!)
    const targetBitmapWidth = isMobile
      ? Math.min(Math.round(window.innerWidth * 1.5), 960)
      : undefined;

    let loadedCount = 0;

    const loadSingleFrame = async (frameNum: number, idx: number) => {
      const src = getFrameSrc(frameNum);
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
      revealObserver?.disconnect();
      navObserver?.disconnect();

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
              <path d="M12 3.5v5.5M20.5 12H15M12 20.5V15M3.5 12H9" opacity="0.6" />
            </svg>
          </span>
          <span className="brand-text">
            <span className="brand-name">KRONOS</span>
            <span className="brand-sub">M-1 · Series IV</span>
          </span>
        </a>

        <nav className="nav-capsule" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.id}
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
            className="mobile-menu-btn"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            ) : (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>

        <div className="header-progress" aria-hidden="true">
          <div ref={progressBarRef} className="header-progress-bar" />
        </div>
      </header>

      {/* Mobile slide-down navigation drawer */}
      {menuOpen && (
        <div
          className="mobile-nav-drawer"
          role="dialog"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={activeNav === item.id ? "active" : undefined}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </a>
          ))}
          <a
            href="#reserve"
            className="mobile-nav-cta"
            onClick={() => setMenuOpen(false)}
          >
            Reserve Kronos M-1
          </a>
        </div>
      )}

      {/* Full-bleed sticky scroll-linked canvas sequence */}
      <section
        id="overview"
        ref={containerRef}
        style={{
          position: "relative",
          height: sectionHeight,
          width: "100%",
          backgroundColor: CANVAS_BG,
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
            backgroundColor: CANVAS_BG,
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

          {/* Scroll-synced editorial overlays */}
          {isReady && (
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
              </div>

              <div ref={scrollHintRef} className="scroll-hint">
                <span>Scroll to explore</span>
                <span className="scroll-hint-track" aria-hidden="true" />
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
                backgroundColor: CANVAS_BG,
                color: "#111111",
              }}
            >
              <div
                style={{
                  width: "200px",
                  height: "2px",
                  backgroundColor: "rgba(17, 17, 17, 0.14)",
                  borderRadius: "999px",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${loadProgress}%`,
                    height: "100%",
                    backgroundColor: "#111111",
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
                  color: "#585b5c",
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
