"use client";

import Image from "next/image";
import { ArrowUpRight, Pause, Play, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { GoogleReviewCard } from "@/lib/google-review-selection";

export function GoogleReviewsCarousel({ reviews }: { reviews: GoogleReviewCard[] }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const firstSetRef = useRef<HTMLOListElement>(null);
  const touchStartedAt = useRef<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isTouched, setIsTouched] = useState(false);
  const [hasKeyboardFocus, setHasKeyboardFocus] = useState(false);
  const paused = isPaused || isHovered || isTouched || hasKeyboardFocus;

  useEffect(() => {
    const viewport = viewportRef.current;
    const firstSet = firstSetRef.current;
    if (paused || !viewport || !firstSet) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let lastTime = 0;
    let remainder = 0;
    let inView = false;
    let setWidth = firstSet.getBoundingClientRect().width;

    const resize = new ResizeObserver(() => {
      setWidth = firstSet.getBoundingClientRect().width;
    });
    resize.observe(firstSet);

    function animate(now: number) {
      if (viewport && lastTime && setWidth > 0) {
        remainder += Math.min(now - lastTime, 50) * 0.032;
        const step = Math.floor(remainder);
        if (step > 0) {
          viewport.scrollLeft = (viewport.scrollLeft + step) % setWidth;
          remainder -= step;
        }
      }
      lastTime = now;
      frame = window.requestAnimationFrame(animate);
    }

    function updateAnimation() {
      window.cancelAnimationFrame(frame);
      lastTime = 0;
      if (inView && !reducedMotion.matches) {
        frame = window.requestAnimationFrame(animate);
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      updateAnimation();
    });
    observer.observe(viewport);
    reducedMotion.addEventListener("change", updateAnimation);

    return () => {
      observer.disconnect();
      resize.disconnect();
      reducedMotion.removeEventListener("change", updateAnimation);
      window.cancelAnimationFrame(frame);
    };
  }, [paused]);

  return (
    <div className="mt-4" role="group" aria-label="Avaliações selecionadas" aria-roledescription="carrossel">
      <div className="mb-2 flex justify-end motion-reduce:hidden">
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-white/70 transition hover:text-white focus-visible:outline-2 focus-visible:outline-brand"
          onClick={() => setIsPaused((value) => !value)}
        >
          {isPaused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
          {isPaused ? "Retomar carrossel" : "Pausar carrossel"}
        </button>
      </div>

      <div
        ref={viewportRef}
        className="no-scrollbar w-full overflow-x-auto [container-type:inline-size]"
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setIsHovered(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setIsHovered(false);
        }}
        onPointerDown={(event) => {
          if (event.pointerType === "mouse") touchStartedAt.current = null;
        }}
        onTouchStart={() => {
          touchStartedAt.current = performance.now();
          setIsTouched(true);
        }}
        onTouchEnd={(event) => {
          if (!event.touches.length) setIsTouched(false);
        }}
        onTouchCancel={(event) => {
          if (!event.touches.length) setIsTouched(false);
        }}
        onContextMenu={(event) => {
          if (touchStartedAt.current !== null) event.preventDefault();
        }}
        onClickCapture={(event) => {
          const started = touchStartedAt.current;
          touchStartedAt.current = null;
          if (event.detail && started !== null && performance.now() - started > 350) {
            event.preventDefault();
          }
        }}
        onFocusCapture={(event) => setHasKeyboardFocus(event.target.matches(":focus-visible"))}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setHasKeyboardFocus(false);
        }}
      >
        <div className="flex w-max py-1">
          {[false, true].map((isCopy) => (
            <ol
              key={String(isCopy)}
              ref={isCopy ? undefined : firstSetRef}
              className={isCopy ? "flex shrink-0 gap-5 pr-5 motion-reduce:hidden" : "flex shrink-0 gap-5 pr-5"}
              aria-hidden={isCopy || undefined}
            >
              {reviews.map((review, index) => (
                <li
                  key={review.reviewUrl}
                  className="flex w-[min(86cqw,24rem)] shrink-0 md:w-[calc((100cqw-1.25rem)/2)] lg:w-[calc((100cqw-2.5rem)/3)]"
                >
                  <a
                    href={review.reviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Avaliação de ${review.authorName} no Google, 5 de 5 estrelas`}
                    aria-describedby={isCopy ? undefined : `google-review-comment-${index}`}
                    tabIndex={isCopy ? -1 : undefined}
                    onMouseDown={isCopy ? (event) => event.preventDefault() : undefined}
                    className="group flex min-h-64 w-full flex-col rounded-2xl border border-white/12 bg-white/5 p-5 text-white transition-colors [-webkit-touch-callout:none] hover:border-brand/65 focus-visible:border-brand focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:p-6"
                  >
                    <span className="flex gap-1 text-brand">
                      {Array.from({ length: 5 }, (_, index) => (
                        <Star key={index} className="size-[17px] fill-current" aria-hidden />
                      ))}
                    </span>
                    <blockquote
                      id={isCopy ? undefined : `google-review-comment-${index}`}
                      className="mt-4 mb-5 whitespace-pre-line text-base leading-relaxed wrap-anywhere text-white/90"
                    >
                      {review.text}
                    </blockquote>
                    <div className="mt-auto flex items-center gap-3 border-t border-white/12 pt-4">
                      <span className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/12 text-sm font-semibold">
                        <span aria-hidden>{review.authorName.slice(0, 1).toUpperCase()}</span>
                        <Image
                          src={review.authorPhotoUrl}
                          alt=""
                          width={44}
                          height={44}
                          unoptimized
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 size-full object-cover"
                          onError={(event) => { event.currentTarget.style.visibility = "hidden"; }}
                        />
                      </span>
                      <span className="text-sm font-semibold wrap-anywhere underline decoration-white/40 underline-offset-4 group-hover:decoration-brand">
                        {review.authorName}
                      </span>
                      <ArrowUpRight className="ml-auto size-4 shrink-0 text-white/45 group-hover:text-brand" aria-hidden />
                    </div>
                  </a>
                </li>
              ))}
            </ol>
          ))}
        </div>
      </div>
    </div>
  );
}
