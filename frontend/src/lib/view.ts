/**
 * The site has two views of the same content:
 *
 *   dev - the code-editor theme, for engineers
 *   pro - a clean professional layout, for recruiters and hiring managers
 *
 * The current view lives on <html data-view>, so CSS alone decides what shows
 * and nothing re-renders on a switch. `data-chosen` marks a visitor who has
 * picked one, which hides the first-visit chooser.
 */
export type View = "dev" | "pro";

const STORAGE_KEY = "portfolio:view";

export function setView(view: View) {
  const root = document.documentElement;
  root.dataset.view = view;
  root.dataset.chosen = "1";
  try {
    localStorage.setItem(STORAGE_KEY, view);
  } catch {
    // Storage can be blocked (private mode, cookie settings); the switch still
    // applies for this page view.
  }
  // Keep a shared link in step with what the visitor is looking at.
  const url = new URL(window.location.href);
  url.searchParams.set("view", view);
  window.history.replaceState(null, "", url);
}

/**
 * Runs inline in <head>, before first paint, so a returning visitor never sees
 * a flash of the other view. Order: ?view= in the URL (a link Dhruv shared),
 * then the visitor's saved choice, then the developer view.
 *
 * Kept as a string because it must run before any bundle loads.
 */
export const VIEW_BOOT_SCRIPT = `(function(){try{
var k=${JSON.stringify(STORAGE_KEY)},r=document.documentElement;
var q=new URLSearchParams(location.search).get("view");
var s=null;try{s=localStorage.getItem(k)}catch(e){}
var v=q==="pro"||q==="dev"?q:s==="pro"||s==="dev"?s:"dev";
r.dataset.view=v;
if(q==="pro"||q==="dev"||s)r.dataset.chosen="1";
}catch(e){}})();`;
