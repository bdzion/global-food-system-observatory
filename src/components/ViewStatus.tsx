import { useEffect, useState } from "react";
import { announcement, type View, type Names } from "../lib/viewLabel";

/**
 * The last view announced, held outside the component.
 *
 * The page component is re-mounted when the route's query string changes,
 * which is exactly when a change needs announcing, so a ref inside the
 * component is always null at the moment it matters. The view is a property
 * of the application, not of any one mount, so it is tracked as one.
 */
let lastAnnounced: (View & Names) | null = null;

/** Tests mount these components repeatedly; let them start from nothing. */
export function resetViewStatus(): void { lastAnnounced = null; }

/**
 * The bar that says what the reader is looking at.
 *
 * It stays on screen while the page scrolls, because these pages are long and
 * a reader who has scrolled to a chart would otherwise have no way to tell
 * which food and country it belongs to, nor any way back to the controls.
 *
 * `role="status"` carries an implicit polite live region, so a change is
 * announced without stealing focus. The announcement is the change itself
 * ("Country changed from Global to Egypt"), not a restatement of the view,
 * because a reader who hears only the new value cannot tell whether their
 * keystroke did anything.
 */
export function ViewStatus({ view, names, note }: {
  view: View;
  names: Names;
  note?: string;
}) {
  const [said, setSaid] = useState("");
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    const now = { ...view, ...names };
    const prev = lastAnnounced;
    const changed = prev !== null
      && (prev.commodity !== now.commodity || prev.geo !== now.geo);
    lastAnnounced = now;
    setSaid(announcement(prev, now));
    if (!changed) return;
    // A brief highlight gives the same signal to someone watching the screen
    // that the live region gives to someone listening to it.
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 1200);
    return () => clearTimeout(t);
  }, [view.commodity, view.geo, names.product, names.country]);

  return (
    <div className={"view-status" + (flash ? " view-status-changed" : "")}>
      <p className="view-status-line">
        <span className="view-status-label">Showing</span>{" "}
        <strong>{names.product}</strong>
        <span aria-hidden="true"> · </span>
        <span className="sr-only">for </span>
        <strong>{names.country}</strong>
        {note ? <span className="view-status-note"> · {note}</span> : null}
      </p>
      {/* The spoken half. Kept out of sight so the visible line can stay
          short, and separate from it so a re-render that changes nothing
          does not re-announce the view. */}
      <p className="sr-only" role="status">{said}</p>
    </div>
  );
}
