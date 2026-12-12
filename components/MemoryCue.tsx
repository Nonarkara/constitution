"use client";
import Image from "next/image";
import { palaceFor } from "@/lib/palace";
import { memoryCueFor, type MemoryItem } from "@/lib/cues";
import { tr } from "@/lib/i18n";
import { useStudy } from "./Provider";
// Scene edges in the source strips. The hand-drawn panels vary in width.
const sceneEdges = [
  [0, 502, 982, 1634, 2172],
  [0, 483, 1061, 1627, 2172],
  [0, 523, 1085, 1620, 2172],
  [0, 542, 1085, 1620, 2172],
];

export function PalacePicture({
  chapter,
  small = false,
  decorative = false,
  eager = false,
}: {
  chapter: number;
  small?: boolean;
  decorative?: boolean;
  eager?: boolean;
}) {
  const { lang } = useStudy();
  const p = palaceFor(chapter);
  if (!p) return null;
  const edges = sceneEdges[p.atlas - 1];
  const left = edges[p.panel];
  const sceneWidth = edges[p.panel + 1] - left;
  return (
    <span className={"palace-picture" + (small ? " palace-picture-small" : "")}
      style={{ aspectRatio: `${sceneWidth} / 724` }}>
      <Image
        src={`/illustrations/palace-${p.atlas}.webp`}
        alt={small || decorative ? "" : p.joke[lang]}
        width={2172}
        height={724}
        loading={eager ? "eager" : undefined}
        fetchPriority={eager ? "high" : undefined}
        style={{ width: `${217200 / sceneWidth}%`, left: `${-left * 100 / sceneWidth}%` }}
      />
    </span>
  );
}
export function MemoryCue({ chapter, item }: { chapter?: number; item?: MemoryItem }) {
  const { lang } = useStudy();
  const cue = item ? memoryCueFor(item) : null;
  const room = cue?.chapter ?? chapter;
  const palaceEntry = room ? palaceFor(room) : undefined;
  if (!cue && !palaceEntry) return null;
  const showImage = cue ? cue.image && Boolean(room) : Boolean(room);
  // A rule's number is written in the reader's language; a room's number is
  // the same in every language, because it is a section label.
  const number = cue?.numberText ? cue.numberText[lang] : (cue?.number ?? palaceEntry?.number ?? "");
  const meaning = cue?.meaning ?? palaceEntry?.meaning;
  const joke = cue?.joke ?? palaceEntry?.joke;
  if (!meaning || !joke) return null;
  return (
    <details className="memory-cue">
      <summary>
        {tr(
          lang,
          "ภาพขำ ๆ ช่วยจำ",
          "A little joke to remember it",
          "用小笑话帮助记忆",
        )}{" "}
        · {number}
      </summary>
      <figure>
        {showImage && room ? <PalacePicture chapter={room} /> : null}
        <figcaption>
          <strong className="palace-number">{number}</strong>
          <p>{meaning[lang]}</p>
          <p className="micro">{joke[lang]}</p>
        </figcaption>
      </figure>
      {room ? (
        <a href={`/memory/#room-${room}`}>
          {tr(
            lang,
            "เดินต่อในบ้านความจำ",
            "Walk through the memory house",
            "继续走进记忆屋",
          )}{" "}
          →
        </a>
      ) : null}
    </details>
  );
}
