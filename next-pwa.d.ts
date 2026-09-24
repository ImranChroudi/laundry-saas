declare module "next-pwa" {
  import type { NextConfig } from "next";
  
  interface PWAConfig {
    dest?: string;
    register?: boolean;
    skipWaiting?: boolean;
    disable?: boolean;
    runtimeCaching?: Array<{
      urlPattern: RegExp;
      handler: string;
      options?: {
        cacheName?: string;
        expiration?: {
          maxEntries?: number;
          maxAgeSeconds?: number;
        };
        networkTimeoutSeconds?: number;
      };
    }>;
    buildExcludes?: string[];
    fallbacks?: {
      document?: string;
      font?: string;
      audio?: string;
      video?: string;
    };
    cacheStartUrl?: boolean;
    dynamicStartUrl?: boolean;
    scope?: string;
    sw?: string;
    swcMinify?: boolean;
    manifest?: {
      name?: string;
      short_name?: string;
      description?: string;
      start_url?: string;
      display?: string;
      background_color?: string;
      theme_color?: string;
      orientation?: string;
      icons?: Array<{
        src: string;
        sizes?: string;
        type?: string;
        purpose?: string;
      }>;
    };
  }

  function withPWA(pwaConfig: PWAConfig): (nextConfig: NextConfig) => NextConfig;

  export default withPWA;
}