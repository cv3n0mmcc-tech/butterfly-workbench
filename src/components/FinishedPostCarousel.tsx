"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Sparkles } from "lucide-react";
import type { FinishedPostImage } from "@/lib/types";

interface FinishedPostCarouselProps {
  images: FinishedPostImage[];
  title?: string;
  showDownload?: boolean;
  onSlideChange?: (index: number) => void;
}

export function FinishedPostCarousel({
  images,
  title = "成品文案配图",
  showDownload = false,
  onSlideChange,
}: FinishedPostCarouselProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const prevBtnRef = useRef<HTMLButtonElement | null>(null);
  const nextBtnRef = useRef<HTMLButtonElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingTargetRef = useRef<number | null>(null);
  const settledIndexRef = useRef<number>(0);
  const initializedRef = useRef(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [announcement, setAnnouncement] = useState("");

  const safeIndex =
    images.length > 0 ? Math.min(activeIndex, images.length - 1) : 0;

  // Reset to first slide when image list identity changes length downward
  useEffect(() => {
    if (activeIndex >= images.length && images.length > 0) {
      setActiveIndex(0);
      settledIndexRef.current = 0;
      if (trackRef.current) {
        trackRef.current.scrollTo({ left: 0, behavior: "instant" as ScrollBehavior });
      }
    }
  }, [images.length, activeIndex]);

  const computeNearestSlide = useCallback((): number => {
    const track = trackRef.current;
    if (!track || images.length === 0) return 0;
    const width = track.clientWidth || 1;
    const idx = Math.round(track.scrollLeft / width);
    return Math.max(0, Math.min(images.length - 1, idx));
  }, [images.length]);

  const handleSettled = useCallback(() => {
    const idx = computeNearestSlide();
    pendingTargetRef.current = null;
    setActiveIndex(idx);
    onSlideChange?.(idx);
    if (initializedRef.current && idx !== settledIndexRef.current) {
      setAnnouncement(`第 ${idx + 1} 张，共 ${images.length} 张`);
    }
    settledIndexRef.current = idx;
    initializedRef.current = true;
  }, [computeNearestSlide, images.length, onSlideChange]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || images.length <= 1) return;

    const supportsScrollEnd = "onscrollend" in window;

    const onScroll = () => {
      if (pendingTargetRef.current === null) {
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
          const nearest = computeNearestSlide();
          setActiveIndex((prev) => (prev === nearest ? prev : nearest));
        });
      }
      if (!supportsScrollEnd) {
        if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(() => {
          handleSettled();
        }, 120);
      }
    };

    const onScrollEnd = () => {
      handleSettled();
    };

    track.addEventListener("scroll", onScroll, { passive: true });
    if (supportsScrollEnd) {
      track.addEventListener("scrollend", onScrollEnd);
    }
    initializedRef.current = true;

    return () => {
      track.removeEventListener("scroll", onScroll);
      if (supportsScrollEnd) {
        track.removeEventListener("scrollend", onScrollEnd);
      }
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [computeNearestSlide, handleSettled, images.length]);

  const scrollToSlide = (targetIdx: number) => {
    const track = trackRef.current;
    if (!track || images.length === 0) return;
    const clamped = Math.max(0, Math.min(images.length - 1, targetIdx));
    pendingTargetRef.current = clamped;
    setActiveIndex(clamped);
    onSlideChange?.(clamped);
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const targetSlide = track.children[clamped] as HTMLElement | undefined;
    if (targetSlide) {
      const delta = targetSlide.offsetLeft - track.scrollLeft;
      track.scrollBy({
        left: delta,
        behavior: prefersReduced ? "auto" : "smooth",
      });
    } else {
      track.scrollTo({
        left: clamped * track.clientWidth,
        behavior: prefersReduced ? "auto" : "smooth",
      });
    }
    setAnnouncement(`第 ${clamped + 1} 张，共 ${images.length} 张`);
    settledIndexRef.current = clamped;

    // Redirect focus if clicked boundary control becomes disabled
    if (clamped === 0 && document.activeElement === prevBtnRef.current) {
      nextBtnRef.current?.focus();
    } else if (
      clamped === images.length - 1 &&
      document.activeElement === nextBtnRef.current
    ) {
      prevBtnRef.current?.focus();
    }
  };

  const handleStep = (delta: -1 | 1) => {
    const base =
      pendingTargetRef.current !== null ? pendingTargetRef.current : safeIndex;
    scrollToSlide(base + delta);
  };

  if (images.length === 0) {
    return (
      <div className="wb-carousel-empty">
        <span className="wb-hint" style={{ fontSize: "0.84rem" }}>
          暂未配置配图
        </span>
      </div>
    );
  }

  const currentImg = images[safeIndex];

  return (
    <section
      className="wb-carousel"
      aria-roledescription="carousel"
      aria-label={`${title} 配图轮播`}
    >
      <div className="wb-carousel-stage">
        {images.length > 1 ? (
          <div className="wb-carousel-controls">
            <button
              ref={prevBtnRef}
              type="button"
              className="wb-carousel-nav-btn"
              aria-label="上一张配图"
              disabled={safeIndex === 0}
              onClick={() => handleStep(-1)}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              ref={nextBtnRef}
              type="button"
              className="wb-carousel-nav-btn"
              aria-label="下一张配图"
              disabled={safeIndex === images.length - 1}
              onClick={() => handleStep(1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        ) : null}

        {/* Top subtle overlay badges */}
        <div className="wb-carousel-overlay-top">
          {currentImg?.isEdited ? (
            <span className="wb-carousel-badge wb-carousel-badge-ai">
              <Sparkles size={11} />
              AI 调图
            </span>
          ) : (
            <span />
          )}
          <span className="wb-carousel-badge">
            {safeIndex + 1} / {images.length}
          </span>
        </div>

        <div
          ref={trackRef}
          className="wb-carousel-track"
          tabIndex={0}
          role="group"
          aria-label="配图滑动区"
        >
          {images.map((img, idx) => (
            <div
              key={`${img.url}-${idx}`}
              className="wb-carousel-slide"
              role="group"
              aria-roledescription="slide"
              aria-label={`第 ${idx + 1} 张，共 ${images.length} 张`}
            >
              <img
                src={img.url}
                alt={img.label || `帖子配图 ${idx + 1}`}
                loading={idx === 0 ? "eager" : "lazy"}
              />
            </div>
          ))}
        </div>
      </div>

      <p className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>

      {/* Markers + Optional Current Image Download */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: showDownload ? "space-between" : "center",
          gap: "0.5rem",
          marginBlockStart: "0.65rem",
          minHeight: "28px",
        }}
      >
        {showDownload ? (
          <span className="wb-hint" style={{ fontSize: "0.75rem" }}>
            {safeIndex === 0 ? "封面首图" : `图 ${safeIndex + 1}`}
            {currentImg?.label ? ` · ${currentImg.label}` : ""}
          </span>
        ) : null}

        {images.length > 1 ? (
          <nav className="wb-carousel-markers" aria-label="切换配图">
            {images.map((img, idx) => (
              <button
                key={`dot-${img.url}-${idx}`}
                type="button"
                className="wb-carousel-dot"
                aria-label={`查看第 ${idx + 1} 张配图`}
                aria-current={idx === safeIndex ? "true" : undefined}
                onClick={() => scrollToSlide(idx)}
              />
            ))}
          </nav>
        ) : null}

        {showDownload && currentImg ? (
          <a
            href={currentImg.url}
            download={`${title || "小红书配图"}-图${safeIndex + 1}.png`}
            className="wb-btn wb-btn-ghost wb-btn-sm"
            style={{ textDecoration: "none", fontSize: "0.76rem" }}
          >
            <Download size={13} />
            下载此图
          </a>
        ) : null}
      </div>
    </section>
  );
}
