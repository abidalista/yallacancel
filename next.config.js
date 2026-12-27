module.exports = {
  output: "export",
  images: { unoptimized: true },
  // Local `next dev` only. `output: "export"` ignores rewrites in the production
  // build; Cloudflare Pages pretty URLs serve /cancel-netflix from cancel-netflix.html.
  async rewrites() {
    return [
      { source: "/privacy", destination: "/privacy.html" },
      { source: "/preview-a", destination: "/preview-a.html" },
      { source: "/cancel-:slug", destination: "/cancel-:slug.html" },
      { source: "/blog", destination: "/blog/index.html" },
      { source: "/blog/", destination: "/blog/index.html" },
      { source: "/blog/:slug", destination: "/blog/:slug.html" },
    ];
  },
};
