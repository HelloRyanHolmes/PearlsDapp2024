/** @type {import('next').NextConfig} */
const nextConfig = {
    async redirects() {
        const oldPearlsHost = [{ type: 'host', value: 'pearls[.]tacotribe[.]shop' }];
        return [
            { source: '/generator/:path*', has: oldPearlsHost, destination: 'https://oysterbar.tacotribe.shop/pearls/overlays', permanent: false },
            { source: '/:path*', has: oldPearlsHost, destination: 'https://oysterbar.tacotribe.shop/pearls', permanent: false }
        ];
    },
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
