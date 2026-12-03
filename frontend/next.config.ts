import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  // O selo de desenvolvimento ficava sobre o botão de tema da barra lateral.
  devIndicators: { position: 'top-right' },
  outputFileTracingRoot: `${__dirname}/..`,
};

export default nextConfig;
