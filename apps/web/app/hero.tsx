"use client";
import { useRef, useState, type ReactNode } from "react";
export function Slider({
  children,
  count,
}: {
  children: ReactNode;
  count: number;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  return (
    <div className="slider">
      <div
        className="slides"
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / el.clientWidth));
        }}
      >
        {children}
      </div>
      {count > 1 && (
        <div className="dots">
          {Array.from({ length: count }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={"Show featured series " + (i + 1)}
              aria-current={i === index}
              className={i === index ? "on" : ""}
              onClick={() =>
                track.current?.scrollTo({
                  left: i * track.current.clientWidth,
                  behavior: "smooth",
                })
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}