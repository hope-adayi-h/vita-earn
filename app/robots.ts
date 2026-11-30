import type { MetadataRoute } from "next";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://vita-earn.netlify.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/marche", "/marche/", "/emploi", "/formations", "/communaute"],
        disallow: [
          "/admin",
          "/admin/",
          "/api/",
          "/auth/",
          "/portefeuille",
          "/retraits",
          "/profil",
          "/parametres",
          "/activation",
          "/vendre",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
