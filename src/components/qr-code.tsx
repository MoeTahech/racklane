import { encode } from "uqr";

/** Light modules around the code that the QR standard asks for. */
const QUIET_ZONE = 4;

/**
 * A QR code drawn as an inline SVG, so its content never leaves the page. Always black on white, not
 * theme tokens: scanners need dark on light, and the background is a shape so forced colours keep it.
 */
export function QrCode({ value, label }: { value: string; label: string }) {
  const { size, data } = encode(value, { border: QUIET_ZONE });
  const modules = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : [])));
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="w-60 max-w-full">
      <rect width={size} height={size} fill="white" />
      <path d={modules.join("")} fill="black" />
    </svg>
  );
}
