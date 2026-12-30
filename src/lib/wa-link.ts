/** WhatsApp chat link with a prefilled message that names the page it came from. */
export function waLink(number: string, pathname = "/"): string {
  const path = pathname.split(/[?#]/)[0]; // query and hash can hold personal data
  const from = path === "/" ? "" : ` (From withmeteoric.com${path})`;
  const text = `Hi Meteoric, I want to talk about a website.${from}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
