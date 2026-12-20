/** @type {import('next').NextConfig} */
const nextConfig = {
    async rewrites() {
        return { beforeFiles: [
            { source: '/', has: [{ type: 'host', value: 'build-a-pearl[.]tacotribe[.]shop' }], destination: '/build-a-pearl.html' },
            { source: '/build-a-pearl', destination: '/build-a-pearl.html' }
        ] }
    },
    images: {
        unoptimized: true,
        remotePatterns: [
            {
              protocol: "https",
              hostname: "**",
            },
        ]
    },
    reactStrictMode: false
};

export default nextConfig;
