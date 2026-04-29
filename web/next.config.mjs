/** @type {import('next').NextConfig} */
const backend = process.env.AGENTFLOW_BACKEND ?? "http://localhost:8787";

const nextConfig = {
  reactStrictMode: true,
  experimental: { typedRoutes: true },
  async rewrites() {
    return [
      { source: "/api/agents/:path*", destination: `${backend}/api/agents/:path*` },
      { source: "/api/agents", destination: `${backend}/api/agents` },
      { source: "/agents/:name/events", destination: `${backend}/agents/:name/events` }
    ];
  }
};

export default nextConfig;
