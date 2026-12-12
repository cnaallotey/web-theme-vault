"use client";

import { campaignRuns, EID_LAST_YEAR, HOLIDAY_KEYS, HOLIDAYS, holidayProblem, REPEAT_MAX_DAYS, type HolidayKey } from "@theme/shared";
import { useEffect, useState } from "react";
import { fromLocalInput, timeZoneName, toLocalInput } from "../lib/client/time";
import { Field, inputClass } from "./ui";

const MOVING = HOLIDAY_KEYS.filter((k) => HOLIDAYS[k].moves);

function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

const short = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** The next few runs, so the owner sees where a moving holiday takes the dates. */
function NextRuns({ start, end, holiday }: { start: string; end: string; holiday: HolidayKey | null }) {
  const now = Date.now();
  const lastYear = new Date(now).getUTCFullYear() + 3;
  const runs = campaignRuns({ startsAt: start, endsAt: end, repeat: "yearly", ...(holiday ? { holiday } : {}) }, lastYear)
    .filter(([, e]) => e > now)
    .slice(0, 3);
  if (!runs.length) return null;
  return (
    <p className="text-xs text-slate-500">
      Next runs: {runs.map(([s, e]) => `${short(s)} to ${short(e)}`).join("; ")}.
    </p>
  );
}

/**
 * Start and end dates, typed in the owner's time zone and sent as UTC, and how
 * they repeat: once, every year on the same dates, or every year with a holiday
 * that moves (Dec 12). Sends startsAt, endsAt, repeat and holiday.
 */
export function DateRange({
  startsAt,
  endsAt,
  repeat,
  holiday = null,
}: {
  startsAt: string | null;
  endsAt: string | null;
  repeat: "yearly" | null;
  holiday?: HolidayKey | null;
}) {
  const mounted = useMounted();
  const [start, setStart] = useState(startsAt);
  const [end, setEnd] = useState(endsAt);
  // "" once, "yearly" the same dates, or a holiday key.
  const [how, setHow] = useState<string>(repeat ? (holiday ?? "yearly") : "");
  const chosen = MOVING.find((k) => k === how) ?? null;
  const problem = chosen && start && end ? holidayProblem(chosen, Date.parse(start), Date.parse(end)) : null;
  return (
    <div className="space-y-3">
      <input type="hidden" name="startsAt" value={start ?? ""} />
      <input type="hidden" name="endsAt" value={end ?? ""} />
      <input type="hidden" name="repeat" value={how ? "yearly" : ""} />
      <input type="hidden" name="holiday" value={chosen ?? ""} />
      {mounted ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Starts">
              <input type="datetime-local" className={inputClass} value={toLocalInput(start)} onChange={(e) => setStart(fromLocalInput(e.target.value))} />
            </Field>
            <Field label="Ends" hint="The theme removes itself at this moment.">
              <input type="datetime-local" className={inputClass} value={toLocalInput(end)} onChange={(e) => setEnd(fromLocalInput(e.target.value))} />
            </Field>
          </div>
          <p className="text-xs text-slate-500">Times are in your time zone ({timeZoneName()}) and saved as UTC.</p>
          <Field label="Repeat">
            <select className={inputClass} value={how} onChange={(e) => setHow(e.target.value)}>
              <option value="">Runs once</option>
              <option value="yearly">Every year on these dates</option>
              <optgroup label="Every year with a holiday that moves">
                {MOVING.map((k) => (
                  <option key={k} value={k}>
                    Every year with {HOLIDAYS[k].name}
                  </option>
                ))}
              </optgroup>
            </select>
          </Field>
          {how === "yearly" && (
            <p className="text-xs text-slate-500">
              It comes back each year at the same UTC time, so clock changes can move it by an hour in your time zone. Up to {REPEAT_MAX_DAYS} days long.
            </p>
          )}
          {chosen && (
            <p className="text-xs text-slate-500">
              Set these dates around a coming {HOLIDAYS[chosen].name}. Each year the campaign moves by as many days
              as the holiday does, at the same time of day and for the same length. Up to {REPEAT_MAX_DAYS} days long.
              {chosen.startsWith("eid") && ` Eid dates are expected dates up to ${EID_LAST_YEAR}; the real day depends on the moon sighting, so check them each year.`}
            </p>
          )}
          {problem && (
            <p className="a-note a-note-warn" role="status">
              {problem}
            </p>
          )}
          {how && start && end && !problem && <NextRuns start={start} end={end} holiday={chosen} />}
        </>
      ) : (
        <p className="text-sm text-slate-500">Loading dates…</p>
      )}
    </div>
  );
}
