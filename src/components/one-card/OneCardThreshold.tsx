"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { checkoutCompleteCopy } from "@/content/checkout";
import { artwork, brand } from "@/lib/assets";
import type { ThresholdDoor } from "@/lib/one-card/threshold";

import styles from "./OneCardThreshold.module.css";

/** The prototype's deck: 22 copies of one card back. */
const N = 22;

const copy = checkoutCompleteCopy.oneCardThreshold;

/** Where the stage stands, once it has been measured. */
type Measured = { width: number; stageHeight: number };

/**
 * **The threshold** (#205): a One Card buyer's `received` screen on
 * `/checkout/complete/`, the prototype's stage I, "Arrive".
 *
 * The homepage hero's composition: copy on the left, and on the right the
 * compass card resting in the gold halo; stacked and centred below 640px. Its
 * button opens the reading link `POST /orders/status` hands back (backend
 * #146), in the same tab, and only when the buyer presses it: there is no
 * auto-forward. `lib/one-card/threshold.ts` decides what stands in the
 * button's place (`door`).
 *
 * ## The deck's resting pose is the prototype's `toArrive()`, ported as it is
 *
 * `measure()`, `deckPoint('arrive')`, `setHalo()` and `stackPose()`, with the
 * prototype's numbers: a card 70px wide (58px when the stage is under 640px),
 * the deck at 72% across and half way down a 680px stage (centred, 74% down a
 * 640px one), the halo 2.25 card heights across, and 22 cards stacked 0.55px
 * apart with up to 1.5 degrees of random tilt, scaled 1.7 (1.25 on a phone).
 * Nothing moves: `toArrive()` places the cards rather than animating them, and
 * the motion begins on the reading page (#206 onwards), whose Stage owns the
 * animation loop.
 *
 * The pose needs the stage's width, so the deck and the halo are drawn once
 * the stage has been measured, and again whenever it is resized, as the
 * prototype's `resize` handler calls `toArrive()` again. The copy is in the
 * first paint.
 */
export function OneCardThreshold({ door }: { door: ThresholdDoor }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<Measured | null>(null);
  /*
    The prototype's `jitter`, drawn once per page load. This component is only
    ever mounted on the client, after the confirmation has read its record, so
    a random draw here cannot disagree with a server render.
  */
  const [jitter] = useState(() => Array.from({ length: N }, () => (Math.random() - 0.5) * 3));

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const measure = () => {
      const stageHeight = parseFloat(getComputedStyle(stage).getPropertyValue("--stage-h")) || 680;
      setMeasured({ width: stage.clientWidth, stageHeight });
    };

    const observer = new ResizeObserver(measure);
    observer.observe(stage);

    return () => observer.disconnect();
  }, []);

  const pose = measured ? arrivePose(measured) : null;

  return (
    <div className={styles.wrap}>
      <div ref={stageRef} className={styles.stage} data-threshold>
        <div className={styles.field} aria-hidden>
          {pose ? (
            <>
              <div className={`${styles.halo} ${styles.on}`} style={pose.halo}>
                <Image
                  src={artwork.goldCircleLeft.src}
                  alt=""
                  width={artwork.goldCircleLeft.width}
                  height={artwork.goldCircleLeft.height}
                />
                <Image
                  src={artwork.goldCircleRight.src}
                  alt=""
                  width={artwork.goldCircleRight.width}
                  height={artwork.goldCircleRight.height}
                />
              </div>

              {jitter.map((tilt, i) => (
                <div key={i} className={styles.tc} style={pose.card(i, tilt)}>
                  <Image
                    src={artwork.heroCardBack.src}
                    alt=""
                    width={artwork.heroCardBack.width}
                    height={artwork.heroCardBack.height}
                    draggable={false}
                  />
                </div>
              ))}
            </>
          ) : null}
        </div>

        <div className={styles.scenes}>
          {/*
            `aria-live` because the button changes under somebody already
            reading: from "Preparing" to the open door, or to the email line.
          */}
          <div className={`${styles.scene} ${styles.arrive}`} aria-live="polite">
            <p className={styles.sub}>{copy.eyebrow}</p>

            <h1 className={styles.display}>
              <small>{copy.displayLead}</small>
              {copy.display}
            </h1>

            <Image
              className={styles.divider}
              src="/figma/divider-hero.webp"
              alt=""
              width={448}
              height={55}
            />

            <p className={styles.body}>{copy.body}</p>

            <Door door={door} />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The gold button, in its three states.
 *
 * **A plain `<a>` once the link is here**, not Next's `Link`: the reading link
 * is a whole address the backend built, with its token in the fragment, and it
 * is opened as it is, in the same tab. Until then a disabled `<button>`, since
 * a link with nowhere to go cannot be disabled. After thirty seconds with no
 * link, a sentence instead of either.
 */
function Door({ door }: { door: ThresholdDoor }) {
  const star = (
    <Image src={brand.revealStar.src} alt="" width={brand.revealStar.width} height={brand.revealStar.height} />
  );

  if (door.kind === "on-its-way") {
    return (
      <p className={styles.body} data-threshold-email>
        {copy.onItsWay}
      </p>
    );
  }

  if (door.kind === "begin") {
    return (
      <a className={`btn btn-gold ${styles.button}`} href={door.href}>
        {star}
        {copy.beginLabel}
      </a>
    );
  }

  return (
    <button type="button" className={`btn btn-gold ${styles.button}`} disabled>
      {star}
      {copy.preparingLabel}
    </button>
  );
}

/**
 * `toArrive()`'s pose for a stage of this size: where the halo goes, and each
 * card's transform, as the prototype's `frame()` writes them.
 */
function arrivePose({ width, stageHeight }: Measured) {
  // measure()
  const narrow = width < 640;
  const cardWidth = narrow ? 58 : 70;
  const cardHeight = (cardWidth * 743) / 449;

  // deckPoint('arrive')
  const point = narrow ? { x: width / 2, y: stageHeight * 0.74 } : { x: width * 0.72, y: stageHeight * 0.5 };

  // setHalo(p, CH * 2.25)
  const diameter = cardHeight * 2.25;
  const haloWidth = (diameter * 674) / 685;

  // stackPose(i, p.x, p.y, { s: narrow ? 1.25 : 1.7 })
  const scale = narrow ? 1.25 : 1.7;

  return {
    halo: {
      width: `${haloWidth}px`,
      height: `${diameter}px`,
      transform: `translate(${point.x - haloWidth / 2}px,${point.y - diameter / 2}px)`,
    },
    card: (i: number, tilt: number) => ({
      "--cw": `${cardWidth}px`,
      transform: `translate3d(${(point.x - cardWidth / 2).toFixed(1)}px,${(point.y - i * 0.55 - cardHeight / 2).toFixed(1)}px,0) rotate(${tilt.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
      zIndex: 150 + i,
    }) as React.CSSProperties,
  };
}
