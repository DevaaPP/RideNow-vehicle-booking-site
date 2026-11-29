/** The public crawlable origin, independent of deployment and OAuth hosts. */
export const PUBLIC_SITE_ORIGIN = "https://www.jaatri.in";

export const PUBLIC_SITE_TITLE = "Jaatri (যাত্ৰী) | Book Local & Intercity Rides in Assam";
export const PUBLIC_SITE_DESCRIPTION =
  "Plan rides in Guwahati and across Assam with Jaatri. Compare cab, auto and bike options, check estimated fares, and choose your pickup and destination.";

const home = new URL("/", PUBLIC_SITE_ORIGIN).href;
const provider = `${home}#organization`;

// Google uses this on the homepage as a site-name hint, not a rank guarantee.
export const PUBLIC_HOME_STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${home}#website`,
      url: home,
      name: "Jaatri",
      alternateName: "যাত্ৰী",
      publisher: { "@id": provider },
    },
    {
      "@type": "Organization",
      "@id": provider,
      url: home,
      name: "Jaatri",
      alternateName: "যাত্ৰী",
      logo: new URL("/logojatri.png", home).href,
      description: PUBLIC_SITE_DESCRIPTION,
    },
  ],
};
