/**
 * Starts a file download without leaving the page.
 *
 * The file comes from another origin (the gateway) as an attachment. Navigating the page itself to it
 * (`<a href>` + click) is what some browsers cannot cope with: an installed app window or an in-app
 * browser that does not handle downloads replaces the whole page with its own "can't load this page" screen.
 * A hidden frame keeps our page in place; browsers that do handle downloads start the file as usual.
 */
export function startDownload(url: string): void {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:absolute;width:0;height:0;border:0;visibility:hidden";
  frame.src = url;
  document.body.appendChild(frame);
  // The browser takes over the transfer once it has the headers; the frame is only a launcher.
  window.setTimeout(() => frame.remove(), 120_000);
}
