import { useState } from "react";
import { BookOpen, ChevronUp, ExternalLink, FileText, Globe } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export interface SourceCitationItem {
  title: string;
  kind: string;
  url?: string;
  snippet: string;
}

interface SourcesDisclosureProps {
  citations: SourceCitationItem[];
  defaultOpen?: boolean;
  className?: string;
}

function getHostname(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

function SourceFavicon({ url }: { url?: string }) {
  const [failed, setFailed] = useState(false);
  const host = getHostname(url);

  if (!host || failed) {
    return <Globe aria-hidden="true" className="size-3.5 shrink-0 text-[#828794]" />;
  }

  return (
    <img
      src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`}
      alt=""
      aria-hidden="true"
      width={16}
      height={16}
      onError={() => setFailed(true)}
      className="size-4 shrink-0 rounded-[4px] bg-[#1a1c22] object-cover"
    />
  );
}

export function SourcesDisclosure({
  citations,
  defaultOpen = true,
  className,
}: SourcesDisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [openKbIndex, setOpenKbIndex] = useState<number | null>(null);
  const reduceMotion = useReducedMotion();

  if (!citations || citations.length === 0) return null;

  return (
    <div className={cn("max-w-[65ch] pt-1", className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex cursor-pointer items-center gap-2 rounded-[6px] py-1 pr-2 text-left text-[13.5px] font-medium text-[#a6aab4] transition-colors hover:text-[#f5f6f8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff]"
      >
        <BookOpen aria-hidden="true" className="size-4 shrink-0 text-[#828794]" />
        <span>Sources</span>
        <span className="font-mono-tabular inline-flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-[#242730] px-1.5 text-[11px] font-medium text-[#d2d6df]">
          {citations.length}
        </span>
        <ChevronUp
          aria-hidden="true"
          className={cn(
            "size-3.5 text-[#828794] transition-transform duration-150",
            !open && "rotate-180"
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            initial={reduceMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={reduceMotion ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="mt-1 space-y-0.5 overflow-hidden"
          >
            {citations.map((cit, idx) => {
              const host = getHostname(cit.url);
              const isWeb = Boolean(cit.url && host);
              const kbOpen = openKbIndex === idx;

              const rowInner = (
                <>
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {isWeb ? (
                      <SourceFavicon url={cit.url} />
                    ) : (
                      <FileText aria-hidden="true" className="size-3.5 shrink-0 text-[#828794]" />
                    )}
                    <span className="truncate text-[13.5px] font-medium text-[#f5f6f8]">
                      {cit.title || host || "Source"}
                    </span>
                    <span className="hidden shrink-0 text-[12.5px] text-[#828794] sm:inline">
                      {host || (cit.kind === "kb" ? "local guide" : "reference")}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="font-mono-tabular inline-flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-[#242730] px-1 text-[11px] font-medium text-[#a6aab4]">
                      {idx + 1}
                    </span>
                    {isWeb ? (
                      <ExternalLink
                        aria-hidden="true"
                        className="size-3.5 text-[#828794] transition-colors group-hover:text-[#d2d6df]"
                      />
                    ) : (
                      <ChevronUp
                        aria-hidden="true"
                        className={cn(
                          "size-3.5 text-[#828794] transition-transform duration-150",
                          !kbOpen && "rotate-180"
                        )}
                      />
                    )}
                  </div>
                </>
              );

              return (
                <li key={`${idx}-${cit.title}`}>
                  {isWeb ? (
                    <a
                      href={cit.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={cit.snippet || cit.url}
                      className="group -mx-2 flex items-center justify-between gap-3 rounded-[8px] px-2 py-1.5 transition-colors hover:bg-white/[0.035] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#638cff]"
                    >
                      {rowInner}
                    </a>
                  ) : (
                    <div>
                      <button
                        type="button"
                        aria-expanded={kbOpen}
                        onClick={() => setOpenKbIndex(kbOpen ? null : idx)}
                        className="group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center justify-between gap-3 rounded-[8px] px-2 py-1.5 text-left transition-colors hover:bg-white/[0.035] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#638cff]"
                      >
                        {rowInner}
                      </button>
                      {kbOpen && cit.snippet && (
                        <p className="mt-1 mb-1.5 pl-6 text-[12px] leading-relaxed text-[#a6aab4]">
                          {cit.snippet}
                        </p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
