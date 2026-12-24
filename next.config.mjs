/** @type {import('next').NextConfig} */
const nextConfig = {
    outputFileTracingIncludes: { "/api/announcements": ["./assets/images/discord-pearls-fallback.png"] },
    async redirects() {
        const oldPearlsHost = [{ type: 'host', value: 'pearls[.]tacotribe[.]shop' }];
        const oldBuilderHost = [{ type: 'host', value: 'build-a-pearl[.]tacotribe[.]shop' }];
        return [
            { source: '/generator/:path*', has: oldPearlsHost, destination: 'https://oysterbar.tacotribe.shop/build-a-pearl', permanent: false },
            { source: '/pearls/overlays/:path*', has: oldPearlsHost, destination: 'https://oysterbar.tacotribe.shop/build-a-pearl', permanent: false },
            { source: '/:path*', has: oldPearlsHost, destination: 'https://oysterbar.tacotribe.shop/pearls', permanent: false },
            { source: '/:path*', has: oldBuilderHost, destination: 'https://oysterbar.tacotribe.shop/build-a-pearl', permanent: false },
            { source: '/pearls/overlays/:path*', destination: '/build-a-pearl', permanent: false }
        ];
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
