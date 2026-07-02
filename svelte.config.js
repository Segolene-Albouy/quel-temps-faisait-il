import adapter from "@sveltejs/adapter-static";

// Remplace 'meteo-histo' par le nom exact de ton dépôt GitHub.
const repo = "meteo-histo";

export default {
  kit: {
    adapter: adapter({ fallback: "404.html" }),
    paths: { base: process.env.NODE_ENV === "production" ? `/${repo}` : "" },
  },
};
