import { cn } from "@/lib/utils";

/**
 * A couple at the kitchen table, printed in the site's own greens. The photos
 * are already toned (public/photos/*-green.webp) and their brightest green is
 * dark enough for the cream text, so nothing here depends on blend modes.
 */
export function GreenPhoto({ of, eager = false }: { of: "smiling" | "phones"; eager?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimizer
    <img
      // The photo covers the header, so a tall one draws it wider than the screen.
      sizes="(min-width: 1800px) 100vw, 1800px"
      srcSet={[1600, 2400, 3840].map((w) => `/photos/couple-${of}-green-${w}.webp ${w}w`).join(", ")}
      src={`/photos/couple-${of}-green-1600.webp`}
      alt=""
      width={3840}
      height={2160}
      fetchPriority={eager ? "high" : undefined}
      className={cn("green-photo", `green-photo-${of}`)}
    />
  );
}

/**
 * The paper front of an envelope, laid over the foot of a green section so
 * whatever stands behind it looks tucked into the pocket. Two drawings,
 * because one stretched to a phone turns the soft notch into a pinch.
 */
export function EnvelopeMouth({ className }: { className?: string }) {
  return (
    <div className={cn("mouth", className)} aria-hidden="true">
      <svg className="mouth-wide" viewBox="0 0 1440 230" preserveAspectRatio="none">
        <path className="mouth-paper" d="M0 0 L664 156 Q720 176 776 156 L1440 0 V230 H0Z" />
        <path className="mouth-stitch" d="M0 9 L664 165 Q720 185 776 165 L1440 9" />
      </svg>
      <svg className="mouth-narrow" viewBox="0 0 390 110" preserveAspectRatio="none">
        <path className="mouth-paper" d="M0 0 L171 60 Q195 70 219 60 L390 0 V110 H0Z" />
        <path className="mouth-stitch" d="M0 9 L171 69 Q195 79 219 69 L390 9" />
      </svg>
    </div>
  );
}

const MARK = "<g transform=\"translate(122.669 0)\"><g transform=\"matrix(1,0,-0.035,0.999,144.708,296.431)\"><circle cx=\"123.271\" cy=\"123.271\" r=\"98.092\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"50.358\"></circle></g><g transform=\"matrix(1,0,-0.035,0.999,15.993,0)\"><path d=\"M 332.135 2.935 C 348.002 -4.532 366.891 2.766 373.614 18.963 L 409.715 105.928 L 574.182 171.989 L 574.753 172.251 C 610.512 188.623 637.284 220.824 650.607 240.691 C 657.92 251.595 661.146 263.713 661.892 274.98 C 663.2 294.758 664.514 321.447 664.738 346.177 C 664.95 369.499 664.307 395.216 660.23 410.431 C 654.215 432.882 637.925 445.391 623.157 451.599 C 609.409 457.379 595.124 458.676 585.215 458.162 L 420.623 458.162 L 420.623 431.663 C 420.623 364.724 393.013 324.958 359.847 300.975 C 325.43 276.088 283.363 267.174 255.663 266.834 C 199.091 266.882 159.544 297.922 132.391 336.372 C 104.709 375.57 92.231 411.009 90.344 421.377 C 89.752 424.626 88.976 428.223 87.651 431.068 C 87.283 431.859 86.579 433.25 85.353 434.795 C 84.643 435.691 81.347 439.904 73.79 442.581 C 69.239 444.193 63.376 445.141 56.992 444.455 C 50.948 443.805 46.593 441.925 43.944 440.404 C 39.285 437.727 37.259 434.655 36.708 433.814 C 35.244 431.581 34.614 429.437 34.365 428.568 C 34.02 427.361 33.759 426.116 33.556 424.98 C 33.145 422.691 32.82 420.028 32.558 417.384 C 32.027 412.051 31.668 405.949 31.441 401.276 C 31.327 398.919 31.245 396.883 31.191 395.434 C 31.176 395.028 31.163 394.667 31.152 394.357 L 23.16 370.042 C 7.617 355.614 4.419 331.652 1.838 315.287 C -1.405 294.727 0.146 273.503 2.631 258.468 C 3.885 250.883 6.432 244.149 9.306 238.401 L 60.035 136.942 C 72.066 112.881 95.32 96.738 121.612 93.569 L 121.584 21.121 C 121.582 14.928 126.6 9.907 132.793 9.904 C 155.87 9.895 174.585 28.595 174.595 51.673 L 174.611 92.996 L 362.147 92.996 C 362.291 92.996 362.435 92.997 362.578 92.998 L 332.135 2.935 Z M 131.142 145.996 C 121.104 145.996 111.928 151.666 107.439 160.643 L 56.71 262.102 C 55.612 264.299 55.116 265.935 54.921 267.113 C 53.028 278.566 52.1 293.781 54.189 307.029 C 56.409 321.1 60.94 326.901 64.224 328.852 L 71.846 333.381 C 76.958 324.14 82.696 314.864 89.098 305.8 C 122.46 258.557 176.334 213.835 255.795 213.835 L 255.941 213.835 L 256.088 213.837 C 292.166 214.236 345.667 225.317 390.902 258.027 C 432.399 288.034 465.642 335.426 472.375 405.163 L 586.849 405.163 L 587.715 405.219 C 591.254 405.451 597.511 404.889 602.619 402.742 C 607.162 400.832 608.463 398.854 609.037 396.714 C 610.913 389.712 611.966 371.471 611.741 346.657 C 611.529 323.251 610.274 297.627 609.008 278.477 C 608.751 274.594 607.734 271.917 606.59 270.211 C 595.533 253.724 575.694 231.169 553.18 220.668 L 372.024 147.905 C 368.884 146.644 365.531 145.996 362.147 145.996 L 131.142 145.996 Z\" fill=\"currentColor\" fill-rule=\"nonzero\"></path></g></g><g transform=\"translate(0.001 138.351)\"><path d=\"M 117.973 0 C 129.755 0 139.307 9.551 139.307 21.333 C 139.307 33.115 129.755 42.667 117.973 42.667 L 21.333 42.667 C 9.551 42.667 0 33.115 0 21.333 C 0 9.551 9.551 0 21.333 0 L 117.973 0 Z\" fill=\"currentColor\" fill-rule=\"nonzero\"></path></g><g transform=\"translate(0.001 366.831)\"><path d=\"M 96.853 0 C 108.635 0 118.187 9.551 118.187 21.333 C 118.187 33.115 108.635 42.667 96.853 42.667 L 21.333 42.667 C 9.551 42.667 0 33.115 0 21.333 C 0 9.551 9.551 0 21.333 0 L 96.853 0 Z\" fill=\"currentColor\" fill-rule=\"nonzero\"></path></g><g transform=\"translate(0.001 253.764)\"><path d=\"M 83.2 0 C 94.982 0 104.533 9.551 104.533 21.333 C 104.533 33.115 94.982 42.667 83.2 42.667 L 21.333 42.667 C 9.551 42.667 0 33.115 0 21.333 C 0 9.551 9.551 0 21.333 0 L 83.2 0 Z\" fill=\"currentColor\" fill-rule=\"nonzero\"></path></g>";

/** The brandmark, inline so it can take the colour of whatever it sits on. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 803.437 542.822"
      fill="currentColor"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: MARK }}
    />
  );
}
